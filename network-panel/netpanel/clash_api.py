"""Clash（mihomo 内核）控制接口客户端，走命名管道。

命名管道是 Windows 上进程间通信的本机通道。Clash Verge Rev 默认只开启命名管道，
不开启 TCP 控制端口，这里直接读写管道并交由 http.client 解析 HTTP 响应。

只允许 GET（含延迟测试）、DELETE 单条连接，以及两种 PUT：
重载配置 /configs?force=true、切换分组 /proxies/<组名>。
管道名和 secret 只在内存里使用，从不打印。
"""
import http.client
import json
import pathlib
import re
import time
import urllib.parse

import yaml

from . import config, safe

PUT_PROXY = re.compile(r'^/proxies/[^/?]+$')
DEL_CONN = re.compile(r'^/connections/[0-9A-Za-z-]+$')    # 只许断开单条连接，不许全部断开


def clash_dir():
    return config.current().clash_dir


class ClashError(Exception):
    """控制接口出错（文字已脱敏）。"""


class _PipeSock:
    """让 http.client 把管道文件当成 socket 用。"""

    def __init__(self, f):
        self._f = f

    def makefile(self, *args, **kwargs):
        return self._f


def build_request(method, path, secret, body=b''):
    head = (f'{method} {path} HTTP/1.1\r\n'
            'Host: localhost\r\n'
            f'Authorization: Bearer {secret}\r\n'
            'Content-Type: application/json\r\n'
            f'Content-Length: {len(body)}\r\n'
            'Connection: close\r\n\r\n')
    return head.encode('utf-8') + body


def parse_response(fileobj):
    """从类文件对象里读一个 HTTP 回复，返回 (状态码, 解析后的 JSON 或 None)。"""
    resp = http.client.HTTPResponse(_PipeSock(fileobj))
    resp.begin()
    raw = resp.read()
    if not raw:
        return resp.status, None
    try:
        return resp.status, json.loads(raw)
    except ValueError:
        return resp.status, {'message': raw.decode('utf-8', 'replace')[:200]}


class ClashAPI:
    def __init__(self, cdir=None):
        self.clash_dir = pathlib.Path(cdir) if cdir is not None else clash_dir()
        self._pipe = None
        self._secret = None

    def _load(self):
        rt = yaml.safe_load((self.clash_dir / 'clash-verge.yaml').read_text(encoding='utf-8')) or {}
        pipe = rt.get('external-controller-pipe')
        if not pipe:
            raise ClashError('运行配置里没有命名管道设置')
        self._pipe = pipe
        self._secret = rt.get('secret') or ''
        safe.register_secret(self._secret)

    def get(self, path, params=None):
        """GET 请求。path 以 / 开头；params 会做网址编码。"""
        if params:
            path = path + '?' + urllib.parse.urlencode(params)
        return self._request('GET', path)

    def put(self, path, data):
        """PUT 请求，只放行两种：重载配置、切换分组选择。"""
        if not (path == '/configs?force=true' or PUT_PROXY.match(path)):
            raise ClashError('不允许的写操作：' + safe.redact(path))
        return self._request('PUT', path, json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def select(self, group, name):
        return self.put('/proxies/' + urllib.parse.quote(group, safe=''), {'name': name})

    def close_connection(self, cid):
        """断开一条连接（“更新节点”断开卡在坏节点上的旧连接用）。"""
        return self._request('DELETE', '/connections/' + urllib.parse.quote(str(cid), safe=''))

    def _request(self, method, path, body=b''):
        if method not in ('GET', 'PUT', 'DELETE'):
            raise ClashError('不允许 ' + method)
        if method == 'DELETE' and not DEL_CONN.match(path):
            raise ClashError('不允许的断开操作')
        if method == 'PUT' and not (path == '/configs?force=true' or PUT_PROXY.match(path)):
            raise ClashError('不允许的写操作')
        if self._pipe is None:
            self._load()
        last = None
        for attempt in range(30):
            try:
                f = open(self._pipe, 'r+b', buffering=0)
            except OSError as e:
                last = e
                if attempt == 10:
                    try:
                        self._load()
                    except Exception:
                        pass
                time.sleep(0.05)
                continue
            try:
                f.write(build_request(method, path, self._secret, body))
                status, data = parse_response(f)
            except Exception as e:
                raise ClashError('控制接口读写失败：' + safe.redact(type(e).__name__ + ' ' + str(e)))
            finally:
                f.close()
            if status == 401:
                self._pipe = None
                raise ClashError('控制接口拒绝访问（secret 不对）')
            return status, data
        raise ClashError('打不开命名管道：' + safe.redact(type(last).__name__ if last else '未知'))

    # 常用的只读查询
    def proxies(self):
        return (self.get('/proxies')[1] or {}).get('proxies', {})

    def providers(self):
        return (self.get('/providers/proxies')[1] or {}).get('providers', {})

    def rules(self):
        return (self.get('/rules')[1] or {}).get('rules', [])

    def connections(self):
        return self.get('/connections')[1] or {}

    def delay(self, name, url='https://www.gstatic.com/generate_204', timeout_ms=5000, provider=None):
        """测一个节点的延迟，返回毫秒数；不通返回 None。

        订阅节点（provider 不为空）不在 /proxies 里，要走 /providers/proxies/<提供者>/<节点>/healthcheck。
        """
        q = urllib.parse.quote(name, safe='')
        if provider:
            path = '/providers/proxies/' + urllib.parse.quote(provider, safe='') + '/' + q + '/healthcheck'
        else:
            path = '/proxies/' + q + '/delay'
        st, d = self.get(path, {'url': url, 'timeout': str(timeout_ms)})
        if st == 200 and d and isinstance(d.get('delay'), int) and d['delay'] > 0:
            return d['delay']
        return None
