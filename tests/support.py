"""测试辅助：按顺序造事件，重放成状态。只在测试里用。"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date, timedelta
from typing import Any

from poplar.events import Event
from poplar.state import replay
from poplar.vocab import EventType

BASE = date(2026, 11, 20)

ASKABLE = "一行超过约 8KB 时，那列在行内还留什么？留多少字节？"

NODE = {"id": "InnoDB行格式", "name": "InnoDB 行格式", "domain": "存储与消息"}


def d(offset: int) -> str:
    """从 2026-11-20 起第 ``offset`` 天的日期。"""
    return (BASE + timedelta(days=offset)).isoformat()


class Script:
    """按调用顺序造事件，序号自动递增。不给日期就一天一条往下走。"""

    def __init__(self) -> None:
        self.events: list[Event] = []
        self.created_nodes: set[str] = set()
        self.card_numbers: dict[str, int] = {}

    def add(self, event_type: str | EventType, day: str | None = None, **data: Any) -> Event:
        day = day if day is not None else d(len(self.events))
        event = Event(seq=len(self.events) + 1, at=f"{day}T10:00:00+08:00", day=day, type=str(event_type), data=data)
        self.events.append(event)
        return event

    def begin(self, question: str = "DB-06", day: str | None = None, *, tier: str = "核心", domain: str = "存储与消息") -> Event:
        return self.add(EventType.QUESTION_BEGIN, day, question=question, tier=tier, domain=domain)

    def verdict(self, question: str = "DB-06", day: str | None = None, *, kind: str = "主问", point: str = "", verdict: str = "部分正确", reason: str = "漏了记录头") -> Event:
        return self.add(EventType.QUESTION_VERDICT, day, question=question, kind=kind, point=point, verdict=verdict, reason=reason)

    def hint(self, question: str = "DB-06", day: str | None = None, *, level: str = "策略性", note: str = "往左倒着读") -> Event:
        return self.add(EventType.QUESTION_HINT, day, question=question, level=level, note=note)

    def recite(
        self,
        question: str = "DB-06",
        day: str | None = None,
        *,
        passed: bool = True,
        answer: str = "一行记录分四段：变长长度列表、NULL 位图、记录头、真实数据。",
        backfill: bool = False,
        attempt: int | None = None,
    ) -> Event:
        """一次收尾复述。``backfill`` 是给已经闭环的学习追记，``attempt`` 指明补到第几次学习。"""
        data: dict[str, Any] = {
            "question": question, "answer": answer, "verdict": "正确" if passed else "部分正确", "passed": passed,
            "corrections": [{"quote": answer[:8], "verdict": "正确" if passed else "部分正确", "note": "顺序对" if passed else "漏了取舍"}],
        }
        if backfill:
            data["backfill"] = True
            data["attempt"] = attempt or 1
        return self.add(EventType.QUESTION_RECITE, day, **data)

    def close(
        self,
        question: str = "DB-06",
        day: str | None = None,
        *,
        skeleton_ok: bool = True,
        next_point: str = ASKABLE,
        nodes: Iterable[dict[str, Any]] = (NODE,),
        minutes: int = 110,
    ) -> Event:
        return self.add(
            EventType.QUESTION_CLOSE, day, question=question, skeleton_ok=skeleton_ok,
            minutes=minutes, archive=f"history/{question}", next_point=next_point, nodes=list(nodes),
        )

    def retest(
        self,
        question: str = "DB-06",
        day: str | None = None,
        *,
        main: str | None = None,
        followups: Iterable[tuple[str, str]] = (),
        done: bool = True,
        variation: str | None = "换场景：20000 行 utf8mb4",
    ) -> Event:
        verdicts: list[dict[str, str]] = []
        if main is not None:
            verdicts.append({"kind": "主问", "point": "", "verdict": main, "reason": ""})
        verdicts.extend({"kind": "追问", "point": point, "verdict": verdict, "reason": ""} for point, verdict in followups)
        data: dict[str, Any] = {"question": question, "verdicts": verdicts, "done": done, "next_point": ASKABLE}
        if variation is not None:
            data["variation"] = variation
        return self.add(EventType.QUESTION_RETEST, day, **data)

    def fail(self, question: str = "DB-06", day: str | None = None, *, followups: Iterable[tuple[str, str]] = (("65535 比较方向", "错误"),)) -> Event:
        """一次未通过的复测：主问部分正确。"""
        return self.retest(question, day, main="部分正确", followups=followups)

    def node(self, node_id: str = "聚簇索引与二级索引", day: str | None = None, *, kind: str = "机制", domain: str = "存储与消息") -> Event:
        self.created_nodes.add(node_id)
        return self.add(EventType.GRAPH_NODE_CREATE, day, node={"id": node_id, "name": node_id, "kind": kind, "domain": domain})

    def edge(self, source: str, target: str, edge_type: str = "对比", day: str | None = None, *, note: str = "学员口述") -> Event:
        return self.add(EventType.GRAPH_EDGE_ADD, day, **{"from": source, "to": target, "type": edge_type, "note": note})

    def card(self, node_id: str = "InnoDB行格式", card_id: str | None = None, day: str | None = None, *, question: str | None = "DB-06") -> Event:
        """加一张卡。``question`` 给 ``None`` 表示这张卡不挂在哪道题上。"""
        card: dict[str, Any] = {"id": card_id or f"{node_id}-1", "node": node_id, "source": "误区", "front": "记录头有几个字节？", "back": "5 字节"}
        data: dict[str, Any] = {"card": card}
        if question is not None:
            data["question"] = question
        return self.add(EventType.CARD_ADD, day, **data)

    def cards(self, node_ids: Iterable[str], day: str | None = None, *, question: str | None = "DB-06") -> list[Event]:
        """给一批节点各加一张卡；节点还没建过的就先建，卡号顺着往下编。"""
        events: list[Event] = []
        for node_id in node_ids:
            if node_id not in self.created_nodes:
                self.node(node_id, day)
            self.card_numbers[node_id] = self.card_numbers.get(node_id, 0) + 1
            events.append(self.card(node_id, f"{node_id}-{self.card_numbers[node_id]}", day, question=question))
        return events


def learned(question: str = "DB-06", *, hints: int = 1, day: str | None = None) -> list[Event]:
    """一道题从开始到闭环的事件序列。``hints`` 是提示次数。"""
    script = Script()
    script.begin(question, day)
    script.verdict(question, day)
    for _ in range(hints):
        script.hint(question, day)
    script.close(question, day)
    return script.events


def replayed(events: Iterable[Event], *, checkin_days: Iterable[str] = ()) -> dict[str, Any]:
    return replay(list(events), checkin_days=checkin_days)
