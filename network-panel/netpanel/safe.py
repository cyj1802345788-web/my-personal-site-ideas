"""脱敏：任何要显示到界面或命令行的文字，先经过 redact()。

会被换掉的内容：
- IPv4 / IPv6 地址
- 网址（http://、https://、ssh:// 等），防止订阅链接、面板地址露出
- 运行时登记过的敏感字符串（控制接口 secret、VPS 地址、预期出口 IP）
"""
import ipaddress
import re
import threading

_IPV4 = re.compile(r'(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])')
# IPv6：至少含 "::"，或至少 3 个冒号分隔的十六进制组；避免误伤 12:30:45 这样的时间
_IPV6 = re.compile(
    r'(?<![0-9A-Fa-f:])(?:'
    r'(?:[0-9A-Fa-f]{1,4}:){3,7}[0-9A-Fa-f]{1,4}'
    r'|(?:[0-9A-Fa-f]{1,4}:){0,6}[0-9A-Fa-f]{0,4}::(?:[0-9A-Fa-f]{1,4}:){0,6}[0-9A-Fa-f]{0,4}'
    r')(?![0-9A-Fa-f:])')
_URL = re.compile(r'\b[a-zA-Z][a-zA-Z0-9+.-]{1,15}://[^\s\'"<>]+')

_lock = threading.Lock()
_secrets = set()


def register_secret(value):
    """登记一个必须隐藏的字符串（太短的不登记，避免误伤正常文字）。"""
    if value and isinstance(value, str) and len(value) >= 4:
        with _lock:
            _secrets.add(value)


def redact(text):
    """返回脱敏后的文字。"""
    if text is None:
        return ''
    s = str(text)
    with _lock:
        items = sorted(_secrets, key=len, reverse=True)
    for v in items:
        if v in s:
            s = s.replace(v, '<已隐藏>')
    s = _URL.sub('<网址已隐藏>', s)
    s = _IPV4.sub('<IP>', s)
    s = _IPV6.sub(_v6_sub, s)
    return s


def _v6_sub(m):
    t = m.group(0)
    if t == '::':
        return t
    try:
        ipaddress.IPv6Address(t)
        return '<IP>'
    except ValueError:
        return t


def is_ip(host):
    """host 是不是一个 IP 地址（是的话界面上不显示原文）。"""
    if not host:
        return False
    try:
        ipaddress.ip_address(host.strip('[]'))
        return True
    except ValueError:
        return False


def show_host(host):
    """界面上显示的网站名：IP 一律隐藏。"""
    if not host:
        return '（无主机名）'
    if is_ip(host):
        return '（IP 地址，已隐藏）'
    return redact(host)
