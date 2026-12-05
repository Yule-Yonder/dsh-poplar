"""事件日志：只追加，不改写。

状态由事件重放得出（见 state.py）。每条事件的公共字段：

- ``seq``：序号，从 1 起全局连续递增。
- ``at``：发生时间，ISO 8601，带时区偏移，精确到秒。
- ``day``：学习日，``at`` 所在的本地日期。迁移历史数据时 ``at`` 和 ``day`` 都可以指定。
- ``type``：事件类型，见 vocab.EventType。
- ``data``：这一类事件自己的内容。

读取时逐条校验：序号断了或重了、类型不认识、时间格式不对，都说明日志被动过。
这时直接报错，不猜着往下算。
"""

from __future__ import annotations

import json
import os
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any

from . import jsonio
from .vocab import EventType, VocabError

__all__ = ["Event", "Journal", "JournalError", "day_of", "validate_records"]

Clock = Callable[[], datetime]


class JournalError(RuntimeError):
    """事件日志被动过或写坏了：``details`` 里有出问题的那一行和原因。"""

    def __init__(self, message: str, **details: Any) -> None:
        super().__init__(message)
        self.details = details


@dataclass(frozen=True)
class Event:
    """一条事件。``as_record`` 给出落盘与返回给调用方的字典。"""

    seq: int
    at: str
    day: str
    type: str
    data: dict[str, Any]

    def as_record(self) -> dict[str, Any]:
        return {"seq": self.seq, "at": self.at, "day": self.day, "type": self.type, "data": self.data}


def now_local() -> datetime:
    """当前时间，带本地时区。"""
    return datetime.now().astimezone()


def day_of(moment: datetime) -> str:
    """一个时刻所在的本地日期。"""
    return moment.date().isoformat()


def _format_at(moment: datetime) -> str:
    return moment.isoformat(timespec="seconds")


def _parse_record(line_number: int, record: Any, expected_seq: int) -> Event:
    """校验一条记录。任何一处不对都抛 JournalError。"""
    where = f"第 {line_number} 行"
    if not isinstance(record, dict):
        raise JournalError(f"事件日志{where}不是一个对象", line=line_number, record=record)
    missing = [field for field in ("seq", "at", "day", "type", "data") if field not in record]
    if missing:
        raise JournalError(f"事件日志{where}缺字段：{', '.join(missing)}", line=line_number)
    seq = record["seq"]
    if isinstance(seq, bool) or not isinstance(seq, int):
        raise JournalError(f"事件日志{where}的序号不是整数", line=line_number, seq=seq)
    if seq != expected_seq:
        raise JournalError(
            f"事件日志{where}的序号是 {seq}，应为 {expected_seq}：序号断了或重了",
            line=line_number, seq=seq, expected=expected_seq,
        )
    at = record["at"]
    if not isinstance(at, str):
        raise JournalError(f"事件日志{where}的时间不是字符串", line=line_number)
    try:
        parsed = datetime.fromisoformat(at)
    except ValueError as error:
        raise JournalError(f"事件日志{where}的时间格式不对：{at}", line=line_number) from error
    if parsed.utcoffset() is None:
        raise JournalError(f"事件日志{where}的时间没有时区：{at}", line=line_number)
    day = record["day"]
    if not isinstance(day, str):
        raise JournalError(f"事件日志{where}的学习日不是字符串", line=line_number)
    try:
        date.fromisoformat(day)
    except ValueError as error:
        raise JournalError(f"事件日志{where}的学习日格式不对：{day}", line=line_number) from error
    try:
        EventType(record["type"])
    except ValueError as error:
        raise JournalError(
            f"事件日志{where}的事件类型不认识：{record['type']!r}", line=line_number,
        ) from error
    if not isinstance(record["data"], dict):
        raise JournalError(f"事件日志{where}的 data 不是一个对象", line=line_number)
    return Event(seq=seq, at=at, day=day, type=record["type"], data=record["data"])


def _scan(path: Path) -> tuple[list[str], int]:
    """读出事件日志里完整的行，以及可以安全截断到的字节数。

    追加写总以换行结尾，所以最后一行没有换行、又不是合法的 JSON，只能是写到一半中断留下的残行：
    读的时候不认它，下次追加之前把它截掉。中间的坏行不在此列，照常报错。
    """
    if not path.is_file():
        return [], 0
    with path.open("rb") as handle:
        data = handle.read()
    cut = data.rfind(b"\n") + 1
    tail = data[cut:]
    if tail.strip() == b"":
        cut = len(data)
    else:
        try:
            json.loads(tail.decode("utf-8"))
            cut = len(data)  # 最后一行是完整的，只是没有结尾换行
        except (ValueError, UnicodeDecodeError):
            pass  # 残行：截到上一个换行处
    lines = [line.rstrip("\r") for line in data[:cut].decode("utf-8").split("\n") if line.strip() != ""]
    return lines, cut


def validate_records(records: Iterable[Any]) -> list[Event]:
    """把读出来的原始记录逐条校验成事件。"""
    events: list[Event] = []
    for line_number, record in enumerate(records, start=1):
        events.append(_parse_record(line_number, record, expected_seq=len(events) + 1))
    return events


def _last_line(path: Path) -> str | None:
    """最后一行完整的事件记录。残行不算。"""
    lines, _cut = _scan(path)
    return lines[-1] if lines else None


class Journal:
    """一个学习库的事件日志。"""

    def __init__(self, path: Path, clock: Clock = now_local) -> None:
        self.path = Path(path)
        self._clock = clock

    def now(self) -> datetime:
        """这个日志用的时钟的当前时间。"""
        return self._clock()

    def read(self) -> list[Event]:
        """读出全部事件并逐条校验。文件不存在返回空列表。

        末尾的残行（写到一半中断留下的）不读。除此之外有一行不是 JSON，就报错并指出是第几行。
        """
        lines, _cut = _scan(self.path)
        records: list[Any] = []
        for line_number, line in enumerate(lines, start=1):
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError as error:
                raise JournalError(
                    f"事件日志第 {line_number} 行不是 JSON：{self.path}", path=str(self.path), line=line_number,
                ) from error
        return validate_records(records)

    def last_seq(self) -> int:
        """最后一条事件的序号，没有事件是 0。只认最后一行完整的记录，残行不算。"""
        line = _last_line(self.path)
        if line is None:
            return 0
        try:
            record = json.loads(line)
        except json.JSONDecodeError as error:
            raise JournalError(f"事件日志最后一行不是 JSON：{self.path}", path=str(self.path)) from error
        if not isinstance(record, dict) or isinstance(record.get("seq"), bool) or not isinstance(record.get("seq"), int):
            raise JournalError(f"事件日志最后一行没有合法的序号：{self.path}", path=str(self.path))
        return record["seq"]

    def _one(
        self,
        seq: int,
        event_type: str,
        data: dict[str, Any],
        at: datetime | None,
        day: str | None,
    ) -> Event:
        try:
            EventType(event_type)
        except ValueError as error:
            raise VocabError("EventType", event_type, EventType.values()) from error
        if not isinstance(data, dict):
            raise TypeError("事件的 data 必须是一个对象")
        moment = at if at is not None else self._clock()
        if moment.utcoffset() is None:
            raise ValueError("事件时间必须带时区")
        return Event(
            seq=seq,
            at=_format_at(moment),
            day=day if day is not None else day_of(moment),
            type=event_type,
            data=data,
        )

    def make(
        self,
        event_type: str,
        data: dict[str, Any],
        *,
        at: datetime | None = None,
        day: str | None = None,
    ) -> Event:
        """造一条还没写入的事件，序号先记 0。引擎先拿它在状态上试应用，通过了再 ``append_all``。"""
        return self._one(0, event_type, data, at, day)

    def append_all(self, staged: list[Event]) -> list[Event]:
        """把造好的事件按顺序写入，序号接在日志末尾后面连续编。时间和学习日沿用各自的。"""
        if not staged:
            return []
        with jsonio.file_lock(self.path):
            _lines, cut = _scan(self.path)
            if self.path.is_file() and cut < self.path.stat().st_size:
                # 上次追加写到一半中断，末尾留着残行：它本来就不算数，截掉之后再接着写。
                os.truncate(self.path, cut)
            seq = self.last_seq()
            events = [Event(seq=seq + offset, at=item.at, day=item.day, type=item.type, data=item.data) for offset, item in enumerate(staged, start=1)]
            jsonio.append_jsonl(self.path, [event.as_record() for event in events])
        return events

    def append_batch(
        self,
        items: Iterable[tuple[str, dict[str, Any]] | tuple[str, dict[str, Any], datetime | None] | tuple[str, dict[str, Any], datetime | None, str | None]],
    ) -> list[Event]:
        """一次追加多条事件，序号连续。拿一次锁，中间不会被别的进程插队。"""
        with jsonio.file_lock(self.path):
            return self.append_all(
                [
                    self.make(item[0], item[1], at=item[2] if len(item) > 2 else None, day=item[3] if len(item) > 3 else None)
                    for item in items
                ]
            )

    def append(
        self,
        event_type: str,
        data: dict[str, Any],
        *,
        at: datetime | None = None,
        day: str | None = None,
    ) -> Event:
        """追加一条事件，返回它。``at``、``day`` 留空取当前时间。"""
        return self.append_batch([(event_type, data, at, day)])[0]
