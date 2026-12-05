"""结构化数据的读写：带锁、原子替换。

学习库的 ``study/`` 目录会被多方写：薄壳每次调用都起一个 Python 进程，以后还有界面路由。
所以约定三条：

- 读不加锁。写永远是「写临时文件、刷盘、原子替换」，任何时刻读到的都是完整文件。
- 写之前拿这个文件自己的锁（旁边一个 ``.lock`` 文件）。锁在同一个进程里可以重入，
  所以「拿锁的事务」里面再调写入函数不会把自己锁死。
- 换行固定用 LF，中文不转义，同样的数据写出来字节完全一样。这些文件要进 git。

这一份与学习库 ``tutor.checkin`` 里的那份做法相同但互不相干，两边都不要去 import 对方。
"""

from __future__ import annotations

import copy
import json
import os
import sys
import tempfile
import time
from contextlib import contextmanager
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

__all__ = [
    "append_jsonl",
    "dumps",
    "file_lock",
    "lines_of",
    "read_json",
    "read_jsonl",
    "write_json",
]

# Windows 上 os.replace 在目标文件被别的进程占着时会抛 PermissionError（杀毒软件索引、
# 编辑器读取都会短暂占用）。重试几次，间隔逐次加长。
_REPLACE_ATTEMPTS = 6
_REPLACE_DELAY_SECONDS = 0.05

# 本进程当前持有的锁，按规范化后的路径记。引擎是单线程的命令行程序，这样够用。
_held_locks: set[str] = set()


def dumps(data: Any) -> str:
    """统一的落盘格式：缩进两格、中文原样、末尾带换行。"""
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def lock_path_of(path: Path) -> Path:
    """某个文件的锁文件：旁边同名加 ``.lock``。"""
    path = Path(path)
    return path.with_name(path.name + ".lock")


@contextmanager
def file_lock(path: Path) -> Iterator[None]:
    """拿某个文件的锁。同一路径在本进程里可以嵌套拿，不会把自己锁死。

    Windows 上被别的进程占着时，系统最多等 10 秒，之后抛 ``OSError``。
    """
    path = Path(path)
    key = os.path.normcase(os.path.abspath(path))
    if key in _held_locks:
        yield
        return

    path.parent.mkdir(parents=True, exist_ok=True)
    lock_path = lock_path_of(path)
    with lock_path.open("a+b") as lock_file:
        if sys.platform == "win32":
            import msvcrt

            # msvcrt 锁的是「从当前位置起的一段字节」，文件不能是空的。
            if lock_file.seek(0, os.SEEK_END) == 0:
                lock_file.write(b"\0")
                lock_file.flush()
            lock_file.seek(0)
            msvcrt.locking(lock_file.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl

            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        _held_locks.add(key)
        try:
            yield
        finally:
            _held_locks.discard(key)
            if sys.platform == "win32":
                import msvcrt

                lock_file.seek(0)
                msvcrt.locking(lock_file.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def read_json(path: Path, default: Any = None) -> Any:
    """读一个 JSON 文件。文件不存在时返回 ``default`` 的拷贝。

    文件存在但内容坏了会直接抛 ``JSONDecodeError``：原子替换保证了不会出现半截文件，
    读到坏文件说明有人手改过，这时不该悄悄当成空的。
    """
    path = Path(path)
    if not path.is_file():
        return copy.deepcopy(default)
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _replace(source: Path, target: Path) -> None:
    for attempt in range(1, _REPLACE_ATTEMPTS + 1):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            if attempt == _REPLACE_ATTEMPTS:
                raise
            time.sleep(_REPLACE_DELAY_SECONDS * attempt)


def write_json(path: Path, data: Any) -> None:
    """原子写一个 JSON 文件：拿锁，写临时文件，刷盘，再替换掉原文件。

    任何一步失败，原文件都保持原样，临时文件会被删掉。
    """
    path = Path(path)
    body = dumps(data)
    with file_lock(path):
        path.parent.mkdir(parents=True, exist_ok=True)
        descriptor, temporary_name = tempfile.mkstemp(
            dir=path.parent, prefix=f".{path.name}.", suffix=".tmp"
        )
        temporary_path = Path(temporary_name)
        try:
            with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as temporary_file:
                temporary_file.write(body)
                temporary_file.flush()
                os.fsync(temporary_file.fileno())
            _replace(temporary_path, path)
        except BaseException:
            temporary_path.unlink(missing_ok=True)
            raise


def append_jsonl(path: Path, records: Iterable[dict[str, Any]]) -> None:
    """往 JSON Lines 文件末尾追加若干条记录，一条一行。

    事件日志只追加、不改写。拿锁是为了让并发的两次追加不交错成半行。
    """
    path = Path(path)
    body = "".join(
        json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n"
        for record in records
    )
    if body == "":
        return
    with file_lock(path):
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8", newline="\n") as handle:
            handle.write(body)
            handle.flush()
            os.fsync(handle.fileno())


def lines_of(path: Path) -> list[str]:
    """逐行读一个文本文件，去掉行尾换行。文件不存在返回空列表。空行跳过。"""
    path = Path(path)
    if not path.is_file():
        return []
    with path.open("r", encoding="utf-8") as handle:
        return [line.rstrip("\r\n") for line in handle if line.strip() != ""]


def read_jsonl(path: Path) -> list[Any]:
    """读一个 JSON Lines 文件的全部记录。有一行坏了就抛 ``JSONDecodeError``。"""
    return [json.loads(line) for line in lines_of(path)]
