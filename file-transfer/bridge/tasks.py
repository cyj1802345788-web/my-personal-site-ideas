"""任务队列、文件与文字配对、连续对话管理。"""
import logging
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

import feishu_api
from agy_runner import AgyRunner

log = logging.getLogger("bridge")

END_MARK = "（对话已结束）\n--------------"
MAX_REPLY = 4000  # 回复文字过长时截断，避免手机上刷屏
GRACE_SEC = 3  # 收到文字后等几秒，看有没有同时发的文件跟着到


@dataclass
class Task:
    open_id: str
    text: str
    files: list[Path] = field(default_factory=list)
    created: float = field(default_factory=time.time)
    started: float | None = None
    plan: list[str] = field(default_factory=list)  # agy 报的步骤名
    total: int = 0          # 总步数
    done: int = 0           # 已完成步数
    step_started: float | None = None
    step_names: dict = field(default_factory=dict)  # k → 完成时报的名字


def fmt_sec(sec: float) -> str:
    sec = int(round(sec))
    return f"{sec} 秒" if sec < 60 else f"{sec // 60} 分 {sec % 60} 秒"


@dataclass
class Session:
    open_id: str
    conversation_id: str
    turns: int
    last_time: float


class TaskManager:
    def __init__(self, runner: AgyRunner, outbox: Path, cfg: dict):
        self.runner = runner
        self.outbox = outbox
        self.idle_sec = int(cfg.get("session_idle_minutes") or 30) * 60
        self.pair_sec = int(cfg.get("file_pair_minutes") or 10) * 60
        self._lock = threading.Lock()
        self._cv = threading.Condition(self._lock)
        self._queue: deque[Task] = deque()
        self._current: Task | None = None
        self._pending_files: list[tuple[Path, float]] = []
        self._downloading = 0
        self._session: Session | None = None
        threading.Thread(target=self._worker, daemon=True, name="agy-worker").start()
        threading.Thread(target=self._idle_watcher, daemon=True, name="idle-watcher").start()

    # ---------- 对外接口（在消息处理线程里调用） ----------
    def begin_download(self) -> None:
        with self._cv:
            self._downloading += 1
            self._cv.notify_all()

    def end_download(self, path: Path | None) -> None:
        with self._cv:
            self._downloading -= 1
            if path:
                self._pending_files.append((path, time.time()))
            self._cv.notify_all()

    def submit(self, open_id: str, text: str) -> tuple[int, list[Path]]:
        """登记任务，返回（前面还有几个任务, 配上的文件）。前者为 0 表示马上开始。
        手机上文件和文字几乎同时发时，文字可能先到：若手上还没有待配对的文件，先等 GRACE_SEC 秒看有没有文件跟来；
        有文件在下载就等下载完，最多 2 分钟。"""
        with self._cv:
            if not self._pending_files and self._downloading == 0:
                self._cv.wait_for(lambda: self._downloading > 0, timeout=GRACE_SEC)
            self._cv.wait_for(lambda: self._downloading == 0, timeout=120)
            now = time.time()
            files = [p for p, t in self._pending_files if now - t <= self.pair_sec]
            self._pending_files.clear()
            ahead = len(self._queue) + (1 if self._current else 0)
            self._queue.append(Task(open_id, text, files))
            self._cv.notify_all()
        return ahead, files

    def status(self) -> str:
        now = time.time()
        with self._lock:
            lines = []
            if self._current:
                c = self._current
                lines.append(f"正在处理：{c.text[:40]}（已运行 {fmt_sec(now - (c.started or now))}）")
                if c.total:
                    step = self._step_name(c)
                    lines.append(f"进度：已完成 {c.done}/{c.total} 步" + (f"，正在进行：{step}（{c.done + 1}/{c.total}）" if step else ""))
            else:
                lines.append("当前没有正在处理的任务。")
            if self._queue:
                lines.append(f"排队中：{len(self._queue)} 个")
                lines += [f"  {i}. {t.text[:30]}" for i, t in enumerate(self._queue, 1)]
            pend = [p.name for p, t in self._pending_files if now - t <= self.pair_sec]
            if pend:
                lines.append("已收到、等你发要求的文件：" + "、".join(pend))
            if self._session:
                left = max(0, int((self.idle_sec - (now - self._session.last_time)) / 60))
                lines.append(f"连续对话：第 {self._session.turns} 轮，约 {left} 分钟后无操作自动结束。")
            else:
                lines.append("连续对话：无（下一条要求会开始新对话）。")
        return "\n".join(lines)

    def brief(self) -> dict:
        """给桌面界面的简要状态。"""
        now = time.time()
        with self._lock:
            c = self._current
            return {
                "current": c.text[:60] if c else None,
                "running_sec": int(now - (c.started or now)) if c else 0,
                "queued": len(self._queue),
                "total": c.total if c else 0,
                "done": c.done if c else 0,
                "step": self._step_name(c) if c and c.total else None,
                "step_sec": int(now - (c.step_started or c.started or now)) if c else 0,
            }

    @staticmethod
    def _step_name(c: Task) -> str | None:
        """正在做的那一步的名字（第 done+1 步）；全部做完返回“整理结果”。"""
        if c.done >= c.total:
            return "整理结果"
        return c.plan[c.done] if c.done < len(c.plan) else f"第 {c.done + 1} 步"

    def stop(self) -> str:
        with self._lock:
            dropped = len(self._queue)
            self._queue.clear()
        stopped = self.runner.stop()
        if stopped:
            return "已停止正在运行的任务。" + (f"排队的 {dropped} 个任务也已取消。" if dropped else "")
        return f"已取消排队的 {dropped} 个任务。" if dropped else "当前没有正在运行的任务。"

    def end_session(self, open_id: str) -> None:
        """用户主动结束本轮对话。"""
        with self._lock:
            busy = self._current is not None or bool(self._queue)
            had = self._session is not None
            if not busy:
                self._session = None
        if busy:
            feishu_api.send_text(open_id, "还有任务在运行或排队，等它完成后再结束对话；也可以先发“停止”。")
            return
        if not had:
            feishu_api.send_text(open_id, "当前没有进行中的对话。")
        feishu_api.send_text(open_id, END_MARK)

    # ---------- 后台线程 ----------
    def _worker(self) -> None:
        while True:
            with self._cv:
                while not self._queue:
                    self._cv.wait()
                task = self._queue.popleft()
                task.started = time.time()
                self._current = task
            try:
                self._run_task(task)
            except Exception as e:
                log.exception("任务出错")
                feishu_api.send_text(task.open_id, f"处理出错：{e}")
            finally:
                with self._lock:
                    self._current = None

    def _run_task(self, task: Task) -> None:
        with self._lock:
            s = self._session if self._session and self._session.open_id == task.open_id else None
            conv_id = s.conversation_id if s else None
            turn = s.turns + 1 if s else 1

        prompt = self.runner.build_prompt(task.text, task.files, new_conversation=conv_id is None)
        before = self._snapshot()
        task.step_started = time.time()
        res = self.runner.run(prompt, conv_id, on_marker=lambda kind, data: self._on_marker(task, kind, data))
        new_files = self._new_files(before)

        if res.stopped:
            return  # “停止”指令那边已经回复过了

        if res.conversation_id and (res.ok or conv_id):
            with self._lock:
                self._session = Session(task.open_id, res.conversation_id, turn, time.time())

        text = res.response or ""
        if res.error:
            text = (text + "\n\n" if text else "") + f"[出错] {res.error}"
        if len(text) > MAX_REPLY:
            text = text[:MAX_REPLY] + "\n……（回答太长，已截断）"
        footer = "（新对话）" if conv_id is None else f"（接着上次对话，第 {turn} 轮）"
        if task.total:
            steps = f"共 {task.total} 步" + ("" if task.done >= task.total else f"（报告完成 {task.done} 步）")
            footer += f" {steps}，总用时 {fmt_sec(res.seconds)}"
        else:
            footer += f" 用时 {fmt_sec(res.seconds)}"
        feishu_api.send_text(task.open_id, f"{text}\n\n{footer}")

        for p in new_files:
            try:
                feishu_api.send_local_file(task.open_id, p, self.outbox, announce=False)
            except Exception as e:
                log.exception("发送产出文件失败 %s", p)
                feishu_api.send_text(task.open_id, f"文件 {p.name} 发送失败：{e}\n电脑上的位置：{p}")

        with self._lock:
            if self._session:
                self._session.last_time = time.time()

    def _on_marker(self, task: Task, kind: str, data) -> None:
        """agy 报了计划或完成一步：更新任务状态，并发一条飞书消息。"""
        now = time.time()
        if kind == "plan":
            with self._lock:
                if task.plan:  # 只认第一次的计划
                    return
                task.plan = data
                task.total = task.total or len(data)
            msg = f"计划共 {len(data)} 步：" + " ".join(f"{i}.{n}" for i, n in enumerate(data, 1))
        else:
            k, n, name = data
            with self._lock:
                if k <= task.done or k in task.step_names:  # 重复报的不再发
                    return
                task.total = max(task.total, n, k)
                name = name or (task.plan[k - 1] if k <= len(task.plan) else f"第 {k} 步")
                task.step_names[k] = name
                step_sec = now - (task.step_started or task.started or now)
                task.done, task.step_started = k, now
                total_sec = now - (task.started or now)
            msg = f"（{k}/{task.total}）{name} 完成，本步 {fmt_sec(step_sec)}，累计 {fmt_sec(total_sec)}"
        log.info("进度：%s", msg)
        feishu_api.send_text(task.open_id, msg)

    def _idle_watcher(self) -> None:
        while True:
            time.sleep(30)
            with self._lock:
                s = self._session
                busy = self._current is not None or bool(self._queue)
                if not s or busy or time.time() - s.last_time < self.idle_sec:
                    continue
                self._session = None
            log.info("连续对话超时结束 conversation=%s", s.conversation_id)
            feishu_api.send_text(s.open_id, END_MARK)

    # ---------- outbox 新文件检测 ----------
    def _snapshot(self) -> dict[Path, tuple[float, int]]:
        if not self.outbox.exists():
            return {}
        return {p: (p.stat().st_mtime, p.stat().st_size) for p in self.outbox.rglob("*") if p.is_file()}

    def _new_files(self, before: dict) -> list[Path]:
        after = self._snapshot()
        return sorted(p for p, sig in after.items() if before.get(p) != sig and sig[1] > 0)
