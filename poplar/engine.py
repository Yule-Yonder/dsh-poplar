"""引擎的公共接口：每条命令的校验、追加事件、重算、返回。

适配层以 Python 库的形式调用这里，再跑本库专属的检查和视图；命令行协议在适配层。
这里只读写 ``study/`` 目录下的结构化数据：``events.jsonl``、``state.json``、``map.json``、``bank.json``，
不认识学习库的其他文件。

- ``bank.json`` 由适配层从题库生成，引擎只读。约定的结构：
    ``{"domains": [{"id", "name"}], "questions": {"<题号>": {"title", "tier", "domain", "domain_id", ...}}}``
  其中 ``domain`` 是领域名，``domain_id`` 对应 ``domains`` 里的 ``id``；``questions`` 的键序就是题库顺序。
- ``events.jsonl`` 是唯一的真相。``state.json`` 和 ``map.json`` 都是事件重放出的快照：
  写到一半中断，下一次读取会自动追平，丢了也能从事件重建。
- 每条写命令是一个事务，整体在事件日志的锁内做：重放 → 试应用 → 把关 → 追加事件 → 写快照。
  试应用或把关失败时，什么都不会写。

成功时返回给调用方的数据；拒绝时抛 ``EngineError``，``details`` 里是缺口清单。
"""

from __future__ import annotations

import copy
import json
import re
from collections.abc import Callable, Iterable
from datetime import date, datetime
from pathlib import Path
from typing import Any

from . import cards, curriculum, gates, graph, jsonio, queue
from .errors import Code, EngineError
from .events import Event, Journal, day_of, now_local  # noqa: F401  now_local 是默认时钟
from .ids import MAX_CARD_ID_LENGTH, flag, identifier
from .state import (
    RETEST_CHAIN_CRITERIA,
    checkpoint_position,
    current_task,
    failing_history,
    learned_node_ids,
    new_card_id,
    node_status,
    repeated_points,
    replay,
    require_no_other_tasks,
    require_not_paused,
    require_task,
    step,
    task_is_paused,
)
from .vocab import EventType, NodeKind, QuestionStatus, SectionStatus, SrsRating, Tier, VocabError, event_label

__all__ = ["Engine", "domain_report"]

#: 领域汇总里各状态的键名。
_STATUS_KEYS = {
    QuestionStatus.UNLEARNED: "unlearned",
    QuestionStatus.ACTIVE: "active",
    QuestionStatus.PENDING: "pending",
    QuestionStatus.PASSED: "passed",
    QuestionStatus.RELEARN: "relearn",
}


def _text(value: object) -> str:
    """可有可无的一段文字：空白或不是字符串都算没有。"""
    return value.strip() if isinstance(value, str) else ""


_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _schedule_date(value: object, field: str) -> str:
    """调度注释里的日期：YYYY-MM-DD，还得是真实存在的日子（不接受 2026-2-5 这种写法）。"""
    if isinstance(value, str) and _DATE.fullmatch(value):
        try:
            date.fromisoformat(value)
            return value
        except ValueError:
            pass
    raise EngineError(Code.BAD_EVENT, f"{field} 要写成真实存在的日期（YYYY-MM-DD）", field=field, got=value)


def _moment(value: object) -> datetime:
    """带时区的时刻（ISO 8601）。补录历史复述时用它写下当时的时刻。"""
    if not isinstance(value, str):
        raise EngineError(Code.BAD_EVENT, "at 要写成带时区的时间（ISO 8601）", field="at", got=value)
    try:
        moment = datetime.fromisoformat(value)
    except ValueError as error:
        raise EngineError(Code.BAD_EVENT, "at 要写成带时区的时间（ISO 8601）", field="at", got=value) from error
    if moment.utcoffset() is None:
        raise EngineError(Code.BAD_EVENT, "at 要带时区", field="at", got=value)
    return moment


def _comment_number(value: object, field: str, *, integer: bool = False, minimum: int = 0) -> int | float:
    """调度注释里的一个数：间隔和难度是数字，行号是正整数。布尔不算（isinstance(True, int) 是真）。"""
    valid = isinstance(value, (int, float)) and not isinstance(value, bool)
    if integer:
        valid = valid and isinstance(value, int)
    if not valid or value < minimum:
        raise EngineError(
            Code.BAD_EVENT,
            f"{field} 要是{'整数' if integer else '数字'}且不小于 {minimum}",
            field=field, got=value,
        )
    return value


def _blank_domain(domain_id: object, name: object) -> dict[str, Any]:
    return {"id": domain_id, "name": name, "core": 0, "unlearned": 0, "active": 0, "pending": 0, "passed": 0, "relearn": 0}


def domain_report(state: dict[str, Any], bank: dict[str, Any]) -> list[dict[str, Any]]:
    """各领域核心题的状态分布。分母取题库里核心题的实际数量。"""
    rows: dict[Any, dict[str, Any]] = {
        domain["id"]: _blank_domain(domain["id"], domain.get("name")) for domain in bank.get("domains", [])
    }
    for question_id, entry in bank.get("questions", {}).items():
        if entry.get("tier") != Tier.CORE:
            continue
        domain_id = entry.get("domain_id")
        if domain_id not in rows:
            rows[domain_id] = _blank_domain(domain_id, entry.get("domain"))
        row = rows[domain_id]
        row["core"] += 1
        status = state["questions"].get(question_id, {}).get("status", QuestionStatus.UNLEARNED)
        row[_STATUS_KEYS[QuestionStatus(status)]] += 1
    return list(rows.values())


def _vocab_error(error: VocabError) -> EngineError:
    return EngineError(Code.VOCAB, str(error), vocab=error.vocab, allowed=error.allowed)


#: 笔记本标注能指到的记录，和这一类记录上能改的文字。整道题不用事件指（命令里不带 ``target``），
#: 所以这里没有「开始」。收尾复述的逐句批改另算：``corrections.3.note`` 是第 3 条的批注。
_NOTEBOOK_TARGETS: dict[str, tuple[str, ...]] = {
    EventType.QUESTION_VERDICT: ("ask", "answer", "reason"),
    EventType.QUESTION_HINT: ("note",),
    EventType.QUESTION_RECITE: ("ask", "answer", "note"),
    EventType.QUESTION_RETEST: ("ask", "answer", "reason"),
    EventType.SESSION_WRAP_UP: ("note",),
}
#: 一个标记最多几个字、一条记录最多几个标记、改写的一段文字最多几个字。
NOTEBOOK_MARK_LENGTH = 12
NOTEBOOK_MARK_LIMIT = 6
NOTEBOOK_TEXT_LIMIT = 20000
_CORRECTION_FIELD = re.compile(r"^corrections\.(\d+)\.note$")


def _marks(value: object) -> list[str]:
    """标记清单：每个去掉首尾空白，空项略过，重复的只留一个，先来后到。"""
    if isinstance(value, (str, bytes)) or not isinstance(value, Iterable):
        raise EngineError(Code.BAD_EVENT, "marks 要是标记的列表", field="marks", got=value)
    marks: list[str] = []
    for item in value:
        mark = item.strip() if isinstance(item, str) else None
        if mark is None:
            raise EngineError(Code.BAD_EVENT, "每个标记都要是一段文字", field="marks", got=item)
        if not mark:
            continue
        if len(mark) > NOTEBOOK_MARK_LENGTH or any(ord(char) < 32 for char in mark):
            raise EngineError(
                Code.BAD_EVENT, f"一个标记最多 {NOTEBOOK_MARK_LENGTH} 个字，中间不能换行", field="marks", got=mark,
            )
        if mark not in marks:
            marks.append(mark)
    if len(marks) > NOTEBOOK_MARK_LIMIT:
        raise EngineError(Code.BAD_EVENT, f"一条记录最多打 {NOTEBOOK_MARK_LIMIT} 个标记", field="marks", got=marks)
    return marks


class Engine:
    """一个学习库的引擎。"""

    def __init__(
        self,
        study_dir: str | Path,
        *,
        today: str | None = None,
        clock: Callable[[], Any] = now_local,
        checkin_days: Iterable[str] = (),
    ) -> None:
        self.dir = Path(study_dir)
        self.journal = Journal(self.dir / "events.jsonl", clock)
        self._today = today
        self._checkin_days = tuple(checkin_days)

    @property
    def today(self) -> str:
        """今天的学习日。没指定就取时钟的当前日期。"""
        return self._today if self._today is not None else day_of(self.journal.now())

    # ── 基础读写 ───────────────────────────────────────────────────────────

    def bank(self) -> dict[str, Any]:
        return jsonio.read_json(self.dir / "bank.json", {"schema": 1, "domains": [], "questions": {}})

    def state(self) -> dict[str, Any]:
        """重放事件日志得到的当前状态。地图的内容和审定状态也在里面。"""
        return replay(self.journal.read(), checkin_days=self._checkin_days)

    def curriculum_map(self) -> dict[str, Any]:
        """学科地图：从状态里取出来的一份，调用方改了不影响引擎。"""
        return curriculum.map_of(self.state())

    def _core_ids(self, bank: dict[str, Any]) -> list[str]:
        return sorted(
            question_id for question_id, entry in bank.get("questions", {}).items()
            if entry.get("tier") == Tier.CORE
        )

    def _entry(self, question_id: str) -> dict[str, Any]:
        entry = self.bank().get("questions", {}).get(question_id)
        if not isinstance(entry, dict):
            raise EngineError(Code.NOT_FOUND, f"题号 {question_id} 不在题库里", question=question_id)
        return entry

    @staticmethod
    def _tier_of(question_id: str, entry: dict[str, Any]) -> str:
        try:
            return Tier.normalize(entry.get("tier"))
        except VocabError as error:
            raise EngineError(
                Code.VOCAB,
                f"题库里 {question_id} 的层级不在词表里，先重新生成 bank.json",
                question=question_id,
                allowed=error.allowed,
            ) from error

    def map_summary(self, state: dict[str, Any] | None = None) -> dict[str, Any]:
        """地图摘要与完整性。地图还没初始化时也算不完整。"""
        state = self.state() if state is None else state
        bank = self.bank()
        core_ids = self._core_ids(bank)
        if not state["map_domains"]:
            return {
                "revision": 0,
                "complete": False,
                "gaps": [{
                    "rule": 4,
                    "missing": ["学科地图还没有初始化"],
                    "how_to_fix": "先用题库的领域生成地图骨架，再逐个子领域走完提交、讨论、复核、确认。",
                }],
                "domains": [
                    {"id": domain["id"], "name": domain.get("name"), "sections": [], "confirmed": False}
                    for domain in bank.get("domains", [])
                ],
                "counts": {"sections": 0, "confirmed": 0, "nodes": 0, "core_questions": len(core_ids), "mapped": 0},
                "pending_changes": [],
            }
        return curriculum.summary(curriculum.map_of(state), state["sections"], core_ids, bank.get("questions", {}))

    # ── 事务与快照 ─────────────────────────────────────────────────────────

    def _commit(
        self,
        staged: list[Event] | Callable[[dict[str, Any]], list[Event]],
        *,
        check: Callable[[dict[str, Any]], None] | None = None,
    ) -> dict[str, Any]:
        """一个事务，整体在事件日志的锁内做。

        顺序是：重放 → 在副本上试应用 → ``check`` 把关 → 追加事件 → 重放 → 写快照。
        ``check(state)`` 负责依赖外部信息的规则（门禁、隔次、卡片预算、机器校验），
        拿到的是写入之前的状态；它抛 ``EngineError`` 就什么都不写。放在锁内，
        是为了并发的两次调用不能同时通过同一道关。
        幂等操作可以在锁内按当前状态生成待写事件；空列表直接返回原状态。
        """
        with jsonio.file_lock(self.journal.path):
            state = self.state()
            pending = staged(state) if callable(staged) else staged
            if not pending:
                return state
            draft = copy.deepcopy(state)
            for event in pending:
                step(draft, event)
            if check is not None:
                check(state)
            self.journal.append_all(pending)
            return self._write_snapshots(self.state())

    def _source(self, seq: int) -> dict[str, Any]:
        """快照的来历：事件序号、题库文件的指纹、打卡日期。三者都没变，快照才跟得上。"""
        try:
            info = (self.dir / "bank.json").stat()
            fingerprint: Any = [info.st_mtime_ns, info.st_size]
        except OSError:
            fingerprint = None
        return {"seq": seq, "bank": fingerprint, "checkins": list(self._checkin_days)}

    def _write_snapshots(self, state: dict[str, Any]) -> dict[str, Any]:
        """把重放出的状态写成快照：``state.json`` 给界面，``map.json`` 是地图的一份导出。"""
        snapshot = {
            **state,
            "map": self.map_summary(state),
            "domains": domain_report(state, self.bank()),
            "source": self._source(state["seq"]),
        }
        jsonio.write_json(self.dir / "state.json", snapshot)
        jsonio.write_json(self.dir / "map.json", curriculum.map_of(state))
        return snapshot

    def snapshot(self) -> dict[str, Any]:
        """界面读的快照。

        ``state.json`` 跟得上事件日志、题库和打卡日期都没变，就直接用；落后了（上次写到一半中断、
        题库重新生成过、今天刚打了卡）就在锁内重放一遍，顺手把快照补上。
        """
        with jsonio.file_lock(self.journal.path):
            try:
                stored = jsonio.read_json(self.dir / "state.json")
            except json.JSONDecodeError:
                stored = None
            if isinstance(stored, dict) and stored.get("source") == self._source(self.journal.last_seq()):
                return stored
            return self._write_snapshots(self.state())

    # ── 视图 ───────────────────────────────────────────────────────────────

    def _title_of(self, question_id: str) -> str:
        return str(self.bank().get("questions", {}).get(question_id, {}).get("title", ""))

    def _node_view(self, state: dict[str, Any], node_id: str) -> dict[str, Any]:
        node = state["nodes"][node_id]
        return {
            "id": node_id,
            "name": node["name"],
            "kind": node["kind"],
            "domain": node["domain"],
            "summary": node["summary"],
            "status": node_status(state, node_id),
            "content": node["content"],
            "breakpoints": sorted(node["breakpoints"]),
            "exemptions": list(node["exemptions"]),
            "questions": list(node["questions"]),
        }

    @staticmethod
    def _map_node(curriculum_map: dict[str, Any], node_id: object) -> tuple[str, str, dict[str, Any]] | None:
        """地图里的一个机制节点：所在的子领域、所在的领域、节点内容的副本。"""
        for section_id, section in curriculum_map["sections"].items():
            for node in section["nodes"]:
                if node["id"] == node_id:
                    return section_id, section["domain"], dict(node)
        return None

    @staticmethod
    def _mechanisms(state: dict[str, Any], curriculum_map: dict[str, Any], question_id: str) -> list[dict[str, Any]]:
        """一道题映射到的机制节点，和它们现在的状态。没进学习图谱的是待学。"""
        found = []
        for node_id in curriculum.mechanisms_of(curriculum_map, question_id):
            hit = Engine._map_node(curriculum_map, node_id)
            found.append({
                "id": node_id,
                "name": hit[2]["name"] if hit else state["nodes"].get(node_id, {}).get("name", node_id),
                "section": hit[0] if hit else None,
                "status": node_status(state, node_id) if node_id in state["nodes"] else "待学",
            })
        return found

    def _question_view(self, state: dict[str, Any], question_id: str) -> dict[str, Any] | None:
        curriculum_map = curriculum.map_of(state)
        question = state["questions"].get(question_id)
        if question is None:
            entry = self.bank().get("questions", {}).get(question_id)
            if entry is None:
                return None
            return {
                "question": question_id,
                "title": entry.get("title", ""),
                "tier": entry.get("tier"),
                "domain": entry.get("domain"),
                "status": QuestionStatus.UNLEARNED,
                "mechanisms": self._mechanisms(state, curriculum_map, question_id),
            }
        task = current_task(question)
        return {
            "question": question_id,
            "title": self._title_of(question_id),
            "tier": question["tier"],
            "domain": question["domain"],
            "status": question["status"],
            "nodes": [self._node_view(state, node_id) for node_id in question["nodes"]],
            "attempt": question["attempts"][-1] if question["attempts"] else None,
            "retest": question["retests"][-1] if question["retests"] else None,
            "checkpoint": task[1].get("checkpoint") if task is not None else None,
            "fail_streak": question["fail_streak"],
            "relearning": question["relearning"],
            "relearn_day": question["relearn_day"],
            "attribution": question["attribution"],
            "deferrals": question["deferrals"],
            "reverts": question["reverts"],
            "cards": cards.budget_report(state, question),
            "mechanisms": self._mechanisms(state, curriculum_map, question_id),
        }

    def _section_view(self, state: dict[str, Any], section_id: str) -> dict[str, Any]:
        curriculum_map = curriculum.map_of(state)
        section = curriculum_map["sections"].get(section_id)
        bank = self.bank()
        return {
            "section": section_id,
            "content": section,
            "review": state["sections"].get(section_id),
            "gaps": curriculum.section_gaps(curriculum_map, section_id, self._core_ids(bank), bank.get("questions", {})) if section else [],
        }

    def _completion(self, state: dict[str, Any], bank: dict[str, Any]) -> dict[str, Any]:
        core = self._core_ids(bank)
        passed = sum(
            1 for question_id in core
            if state["questions"].get(question_id, {}).get("status") == QuestionStatus.PASSED
        )
        return {"passed": passed, "core": len(core), "ratio": round(passed / len(core), 4) if core else 0.0}

    def status(self) -> dict[str, Any]:
        """今日视图：地图、门禁、复测队列、进行中和已暂存的任务、领域汇总。"""
        state = self.state()
        bank = self.bank()
        map_summary = self.map_summary(state)
        graph_check = graph.check_all(state)
        begin_gaps = gates.begin_gaps(map_summary=map_summary, graph_check=graph_check)
        wrapped = [item["day"] for item in state["wrap_ups"] if not item.get("reopened")]
        paused = []
        for question_id, question in state["questions"].items():
            task = current_task(question)
            if task is None or task[1].get("checkpoint", {}).get("paused") is not True:
                continue
            mode, record = task
            paused.append({
                "question": question_id,
                "title": bank.get("questions", {}).get(question_id, {}).get("title", ""),
                "domain": question["domain"],
                "relearning": question["relearning"],
                "mode": mode,
                "checkpoint": record["checkpoint"],
            })
        return {
            "today": self.today,
            "days": state["days"],
            "wrapped_up": bool(wrapped) and wrapped[-1] == self.today,
            "map": map_summary,
            "gates": {"ok": not begin_gaps, "gaps": begin_gaps},
            "queue": queue.build(state, self.today),
            "active": [
                self._question_view(state, question_id)
                for question_id, question in state["questions"].items()
                if question["status"] == QuestionStatus.ACTIVE and not task_is_paused(question)
            ],
            "paused": paused,
            "relearn": [
                self._question_view(state, question_id)
                for question_id, question in state["questions"].items()
                if question["status"] == QuestionStatus.RELEARN
            ],
            "domains": domain_report(state, bank),
            "completion": self._completion(state, bank),
            "graph": {
                "nodes": len(state["nodes"]),
                "learned": len(learned_node_ids(state)),
                "edges": len(state["edges"]),
                "cards": len(state["cards"]),
                "gaps": len(graph_check["gaps"]),
            },
            "noncore": len(state["noncore"]),
            "pending_changes": len(state["proposals"]),
        }

    def pick(self, domain: str | None = None, section_id: str | None = None) -> dict[str, Any]:
        """下一道可出的核心题。只挑选，不把关：把关在开始的时候做。

        按题库的顺序取第一道还没学的核心题。同领域有题正在重学时，那个领域的题先跳过：
        挑出来也开不了，不如直接给别的领域。
        """
        state = self.state()
        bank = self.bank()
        curriculum_map = curriculum.map_of(state)
        section_questions = None
        if section_id is not None:
            section_id = identifier(section_id, "子领域标识", code=Code.MAP_INVALID)
            section = curriculum_map["sections"].get(section_id)
            if section is None:
                raise EngineError(Code.NOT_FOUND, f"子领域 {section_id} 不存在", section=section_id)
            section_questions = set(section.get("core_questions", []))
        blocked = sorted({
            question["domain"] for question in state["questions"].values()
            if question["relearning"] and question["status"] == QuestionStatus.ACTIVE
        })
        candidates: list[str] = []
        for question_id, entry in bank.get("questions", {}).items():
            if entry.get("tier") != Tier.CORE:
                continue
            if section_questions is not None and question_id not in section_questions:
                continue
            if state["questions"].get(question_id, {}).get("status", QuestionStatus.UNLEARNED) != QuestionStatus.UNLEARNED:
                continue
            if domain is not None and domain not in (entry.get("domain"), entry.get("domain_id")):
                continue
            if entry.get("domain") in blocked:
                continue
            candidates.append(question_id)
        if not candidates:
            # 阻断记录里存的是领域名；调用方可能按名字也可能按标识来筛，两种都认。
            blocked_ids = {entry.get("domain_id") for entry in bank.get("questions", {}).values() if entry.get("domain") in blocked}
            section_blocked = section_questions is None or any(
                entry.get("domain") in blocked and question_id in section_questions
                for question_id, entry in bank.get("questions", {}).items()
            )
            if blocked and section_blocked and (domain is None or domain in blocked or domain in blocked_ids):
                return {"question": None, "reason": f"「{'、'.join(blocked)}」有题正在重学，闭环之前不能开新题", "blocked_domains": blocked}
            reason = "这个专题没有可出的核心题了" if section_id else ("这个领域没有可出的核心题了" if domain else "没有可出的核心题了")
            return {"question": None, "reason": reason, "blocked_domains": blocked}
        question_id = candidates[0]
        entry = bank["questions"][question_id]
        return {
            "question": question_id,
            "title": entry.get("title", ""),
            "tier": entry.get("tier"),
            "domain": entry.get("domain"),
            "type": entry.get("type"),
            # 题库索引里这两个字段是什么类型，原样带出去：追问方向是字符串原文，星标叫 starred。
            "starred": entry.get("starred") is True,
            "followups": entry.get("followups"),
            "interview_followups": entry.get("interview_followups"),
            "mechanisms": self._mechanisms(state, curriculum_map, question_id),
            "gates": gates.begin_gaps(map_summary=self.map_summary(state), graph_check=graph.check_all(state)),
            "candidates": len(candidates),
            "blocked_domains": blocked,
        }

    def question(self, question_id: str) -> dict[str, Any]:
        """一道题的详情：状态、当前这次学习、复测、归因、卡片预算。"""
        state = self.state()
        view = self._question_view(state, identifier(question_id, "题号"))
        if view is None:
            raise EngineError(Code.NOT_FOUND, f"题号 {question_id} 不在题库里", question=question_id)
        question = state["questions"].get(view["question"])
        if question is not None:
            view["history"] = {"attempts": question["attempts"], "retests": question["retests"]}
            if question["status"] == QuestionStatus.RELEARN:
                view["failing_history"] = failing_history(question)
                view["repeated_points"] = repeated_points(question)
        return view

    def graph_check(self) -> dict[str, Any]:
        """已学节点的四项校验，连同节点清单。"""
        state = self.state()
        check = graph.check_all(state)
        return {
            **check,
            "nodes": [self._node_view(state, node_id) for node_id in sorted(state["nodes"])],
            "edges": state["edges"],
        }

    def map_check(self) -> dict[str, Any]:
        """学科地图的机器校验，四条全查。"""
        return self.map_summary()

    def map_section(self, section_id: str) -> dict[str, Any]:
        section_id = identifier(section_id, "子领域标识", code=Code.MAP_INVALID)
        state = self.state()
        if section_id not in state["sections"]:
            raise EngineError(Code.NOT_FOUND, f"子领域 {section_id} 不存在", section=section_id)
        return self._section_view(state, section_id)

    # ── 题目命令 ───────────────────────────────────────────────────────────

    def begin(self, question_id: str) -> dict[str, Any]:
        """开始一道核心题。只有开新题才过两道门禁：重学是同一道题的继续，不再过。"""
        question_id = identifier(question_id, "题号")
        entry = self._entry(question_id)
        tier = self._tier_of(question_id, entry)
        if tier != Tier.CORE:
            raise EngineError(
                Code.BAD_EVENT,
                f"{question_id} 是{tier}题，不走完整闭环；沿途过的用 study_pass_noncore 留痕",
                question=question_id, tier=tier,
            )
        domain = _text(entry.get("domain"))
        if domain == "":
            raise EngineError(Code.BAD_EVENT, f"题库里 {question_id} 没有领域", question=question_id)
        event = self.journal.make(EventType.QUESTION_BEGIN, {"question": question_id, "tier": tier, "domain": domain})

        def check(state: dict[str, Any]) -> None:
            require_no_other_tasks(state, question_id)
            current = state["questions"].get(question_id)
            if current is not None and current["status"] == QuestionStatus.RELEARN:
                return
            gaps = gates.begin_gaps(map_summary=self.map_summary(state), graph_check=graph.check_all(state))
            if gaps:
                code = Code.GATE_MAP if any(gap["gate"] == "学科地图" for gap in gaps) else Code.GATE_GRAPH
                raise EngineError(code, "开新题之前要先补齐体系", question=question_id, gaps=gaps)

        # 试应用在前：这道题自身的状态问题（比如需重学还没归因）比门禁更具体，先报。
        state = self._commit([event], check=check)
        return {
            "question": self._question_view(state, question_id),
            "next": "先挡住画布，只念题干的第一个问句；学员每答一次，用 study_verdict 记判定。",
        }

    def verdict(
        self,
        question_id: str,
        kind: object,
        verdict: object,
        *,
        point: str = "",
        reason: str = "",
        ask: str = "",
        answer: str = "",
    ) -> dict[str, Any]:
        """记一次判定。``ask`` 是这次问了什么，``answer`` 是学员的原话，逐字照录，回看时用。"""
        question_id = identifier(question_id, "题号")
        event = self.journal.make(EventType.QUESTION_VERDICT, {
            "question": question_id, "kind": kind, "verdict": verdict, "point": _text(point), "reason": _text(reason),
            "ask": _text(ask), "answer": _text(answer),
        })
        state = self._commit([event])
        return {"question": self._question_view(state, question_id)}

    def hint(self, question_id: str, level: object, *, note: str = "") -> dict[str, Any]:
        """记一次提示。"""
        question_id = identifier(question_id, "题号")
        event = self.journal.make(EventType.QUESTION_HINT, {"question": question_id, "level": level, "note": _text(note)})
        state = self._commit([event])
        return {"question": self._question_view(state, question_id)}

    def recite(
        self,
        question_id: str,
        *,
        answer: str,
        verdict: object,
        passed: bool,
        corrections: Iterable[dict[str, Any]],
        ask: str = "",
        note: str = "",
        backfill: bool = False,
        attempt: int | None = None,
        day: str | None = None,
        at: str | None = None,
    ) -> dict[str, Any]:
        """记一次收尾复述：学员口述的原话、整段的判定与结论、逐句批改。

        逐句批改必带，至少一条：口述对过没对过，全靠它回看。一次学习可以复述几次：没通过就按批改补讲缺口，再让学员口述，每次各记一条。
        ``backfill`` 给已经闭环的学习追记复述（历史回填）：``attempt`` 是补到第几次学习，
        ``day`` 是那次复述所在的学习日，``at`` 是当时的时刻。补录只给迁移和回填脚本用，薄壳不把它做成工具。
        """
        question_id = identifier(question_id, "题号")
        data: dict[str, Any] = {
            "question": question_id, "ask": _text(ask), "answer": _text(answer), "verdict": verdict, "passed": passed,
            "corrections": [dict(item) if isinstance(item, dict) else item for item in corrections], "note": _text(note),
        }
        moment: datetime | None = None
        if not backfill and (day is not None or at is not None):
            raise EngineError(Code.BAD_EVENT, "只有补录（backfill）才能指定 day 和 at", question=question_id)
        if backfill:
            data["backfill"] = True
            if attempt is None:
                raise EngineError(Code.BAD_EVENT, "补录收尾复述要带 attempt：补到第几次学习（从 1 起）", question=question_id)
            data["attempt"] = attempt
            moment = _moment(at) if at is not None else None
            if day is None and moment is not None:
                day = day_of(moment)
        if day is not None:
            day = _schedule_date(day, "day")
        state = self._commit([self.journal.make(EventType.QUESTION_RECITE, data, at=moment, day=day)])
        recital = next(
            (
                {"attempt": number, **recital}
                for number, item in enumerate(state["questions"][question_id]["attempts"], start=1)
                for recital in item.get("recitals", [])
                if recital["seq"] == state["seq"]
            ),
            None,
        )
        if recital["passed"]:
            follow_up = f"第 {recital['round']} 次收尾复述通过。下一步做闭环检查（study_close action=check），缺什么补什么。"
        else:
            follow_up = f"第 {recital['round']} 次收尾复述没通过：按逐句批改里的缺口补讲，再让学员重新口述，用 study_recite 记下一次。"
        return {"question": self._question_view(state, question_id), "recital": recital, "next": follow_up}

    def annotate(self, question_id: str, *, target: int, ask: str = "", answer: str = "", index: int | None = None) -> dict[str, Any]:
        """给一条已有的判定补上当时问了什么、学员怎么答的。不改状态，不算学习活动。

        ``target`` 是那条事件在日志里的序号。补的是复测事件里的判定时，一条事件带好几条，
        要用 ``index`` 指明是第几条（从 0 起）。同一条判定可以再补，后补的盖先补的。
        """
        question_id = identifier(question_id, "题号")
        if not _text(ask) and not _text(answer):
            raise EngineError(Code.BAD_EVENT, "补录原话至少要带 ask（问了什么）或 answer（学员原话）之一", question=question_id)
        kind, event_day = self._annotation_target(question_id, target, index)
        data: dict[str, Any] = {"question": question_id, "target": target, "ask": _text(ask), "answer": _text(answer)}
        if kind == EventType.QUESTION_RETEST:
            data["index"] = index

        def verify(_state: dict[str, Any]) -> None:
            self._annotation_target(question_id, target, index)

        self._commit([self.journal.make(EventType.QUESTION_ANNOTATE, data, day=event_day)], check=verify)
        return {
            "question": self._question_view(self.state(), question_id),
            "annotated": {"seq": target, "type": kind, "day": event_day},
            "next": "已给这条判定补上原话。",
        }

    def _annotation_target(self, question_id: str, target: object, index: object) -> tuple[str, str]:
        """要补录的那条事件：类型和学习日。不是这道题的判定事件、或者指不清是哪一条，都拒绝。"""
        if isinstance(target, bool) or not isinstance(target, int):
            raise EngineError(Code.BAD_EVENT, "target 要是那条判定事件的序号", question=question_id, target=target)
        event = next((item for item in self.journal.read() if item.seq == target), None)
        if event is None or event.type not in (EventType.QUESTION_VERDICT, EventType.QUESTION_RETEST):
            raise EngineError(Code.NOT_FOUND, f"第 {target} 条事件不是判定事件", question=question_id, target=target)
        if event.data.get("question") != question_id:
            raise EngineError(
                Code.BAD_EVENT, f"第 {target} 条事件不是 {question_id} 的判定", question=question_id, target=target,
                owner=event.data.get("question"),
            )
        if event.type == EventType.QUESTION_VERDICT and index is not None:
            raise EngineError(Code.BAD_EVENT, "这条事件只有一条判定，不需要 index", question=question_id, target=target)
        if event.type == EventType.QUESTION_RETEST:
            verdicts = event.data.get("verdicts")
            verdicts = verdicts if isinstance(verdicts, list) else []
            if isinstance(index, bool) or not isinstance(index, int) or not 0 <= index < len(verdicts):
                raise EngineError(
                    Code.BAD_EVENT, "这条复测事件带好几条判定，要用 index 指明补的是第几条（从 0 起）",
                    question=question_id, target=target, count=len(verdicts),
                )
        return event.type, event.day

    # ── 笔记本标注 ─────────────────────────────────────────────────────────

    def notebook_mark(
        self, target: int | None = None, *, question_id: str = "", index: int | None = None, marks: Iterable[object] = (),
    ) -> dict[str, Any]:
        """给整道题或一条学习记录打标记：学员在笔记本里自己起的标签，用来筛、用来找。

        一次给全，后写的盖先写的；空列表是清掉。不改状态，不算学习活动。
        ``target`` 是那条事件在日志里的序号，不带就是整道题（这时要带 ``question_id``）。
        """
        marks = _marks(marks)
        record = self._notebook_write(EventType.NOTEBOOK_MARK, target, question_id, index, {"marks": marks})
        return {"record": record, "marks": marks, "next": f"已打上标记：{'、'.join(marks)}。" if marks else "已清掉标记。"}

    def notebook_hide(
        self, target: int | None = None, *, question_id: str = "", index: int | None = None, hidden: bool = True,
    ) -> dict[str, Any]:
        """在笔记本里隐藏整道题或一条记录——学员眼里的「删除」。再写一次 ``hidden=False`` 就恢复。

        隐藏的只是显示：笔记本和日历当天总结里不再出现，学习状态、进度、复测队列都不变。
        """
        hidden = flag(hidden, "hidden")
        record = self._notebook_write(EventType.NOTEBOOK_HIDE, target, question_id, index, {"hidden": hidden})
        return {"record": record, "hidden": hidden, "next": "已隐藏：笔记本和日历里不再显示。" if hidden else "已恢复显示。"}

    def notebook_revise(
        self, target: int | None = None, *, question_id: str = "", index: int | None = None, field: str = "", text: str = "",
    ) -> dict[str, Any]:
        """改一条记录上的文字（问、我的回答、批改、备注、逐句批改的批注）：显示用新文字，原文留在日志里。

        ``field`` 是改哪一段，``text`` 留空是恢复原文。判定的档位（正确 / 部分正确 / 错误）和过没过是引擎的状态，不在这里改。
        """
        if target is None:
            raise EngineError(Code.BAD_EVENT, "改文字要带 target：改的是哪条记录", question=question_id)
        field = _text(field)
        text = _text(text)
        if not field:
            raise EngineError(Code.BAD_EVENT, "改文字要带 field：改的是哪一段", target=target)
        if len(text) > NOTEBOOK_TEXT_LIMIT:
            raise EngineError(Code.BAD_EVENT, f"一段文字最多 {NOTEBOOK_TEXT_LIMIT} 个字", field="text", length=len(text))
        restore = not text
        change = {"field": field, "restore": True} if restore else {"field": field, "text": text}
        record = self._notebook_write(EventType.NOTEBOOK_REVISE, target, question_id, index, change)
        return {"record": record, "field": field, "restored": restore, "next": "已恢复原文。" if restore else "已保存修改，原文留着，随时能恢复。"}

    def _notebook_write(
        self, event_type: str, target: object, question_id: str, index: object, change: dict[str, Any],
    ) -> dict[str, Any]:
        """笔记本标注公共的部分：认出标注的对象，锁内再核一遍，追加一条事件。

        这三类事件不注册状态处理器：只进日志，读的时候由适配层并进它指的那条记录。
        """
        question_id = identifier(question_id, "题号") if question_id else ""
        record, event_day = self._notebook_target(target, question_id, index, change.get("field"))
        data: dict[str, Any] = {"question": question_id, **change}
        if target is not None:
            data["target"] = target
            if index is not None:
                data["index"] = index

        def verify(state: dict[str, Any]) -> None:
            self._notebook_target(target, question_id, index, change.get("field"), state=state)

        self._commit([self.journal.make(event_type, data, day=event_day)], check=verify)
        return record

    def _notebook_target(
        self, target: object, question_id: str, index: object, field: str | None = None, *, state: dict[str, Any] | None = None,
    ) -> tuple[dict[str, Any], str | None]:
        """笔记本标注的对象和它所在的学习日：不带 ``target`` 是整道题，带就是那条事件。

        指不清是哪一条、不是这道题的记录、要改的文字在这类记录上没有，都拒绝。
        """
        if target is None:
            if not question_id:
                raise EngineError(Code.BAD_EVENT, "标注整道题要带 question_id；标注一条记录要带 target（那条事件的序号）")
            current = self.state() if state is None else state
            if question_id not in current["questions"]:
                raise EngineError(Code.NOT_FOUND, f"{question_id} 还没有学习记录，没有可标注的内容", question=question_id)
            return {"question": question_id}, None
        if isinstance(target, bool) or not isinstance(target, int):
            raise EngineError(Code.BAD_EVENT, "target 要是那条事件的序号", target=target)
        event = next((item for item in self.journal.read() if item.seq == target), None)
        if event is None or event.type not in _NOTEBOOK_TARGETS:
            raise EngineError(Code.NOT_FOUND, f"第 {target} 条事件不是能标注的学习记录", target=target)
        if event.type == EventType.SESSION_WRAP_UP:
            if question_id:
                raise EngineError(Code.BAD_EVENT, "当天收尾备注不属于某一道题，不要带 question_id", target=target)
        elif not question_id:
            raise EngineError(Code.BAD_EVENT, "标注一条记录要带 question_id：它是哪道题的", target=target)
        elif event.data.get("question") != question_id:
            raise EngineError(
                Code.BAD_EVENT, f"第 {target} 条事件不是 {question_id} 的记录",
                question=question_id, target=target, owner=event.data.get("question"),
            )
        if event.type == EventType.QUESTION_RETEST:
            verdicts = event.data.get("verdicts")
            verdicts = verdicts if isinstance(verdicts, list) else []
            if isinstance(index, bool) or not isinstance(index, int) or not 0 <= index < len(verdicts):
                raise EngineError(
                    Code.BAD_EVENT, "这条复测事件带好几条判定，要用 index 指明是第几条（从 0 起）",
                    target=target, count=len(verdicts),
                )
        elif index is not None:
            raise EngineError(Code.BAD_EVENT, "这条事件只有一条记录，不需要 index", target=target)
        if field is not None:
            self._notebook_field(event, field)
        record: dict[str, Any] = {"seq": target, "type": event.type}
        if index is not None:
            record["index"] = index
        return record, event.day

    @staticmethod
    def _notebook_field(event: Event, field: str) -> None:
        """要改的是这类记录上的哪段文字。判定、过没过是引擎的状态，不在这里改。"""
        correction = _CORRECTION_FIELD.fullmatch(field)
        if correction is not None:
            corrections = event.data.get("corrections") if event.type == EventType.QUESTION_RECITE else None
            corrections = corrections if isinstance(corrections, list) else []
            number = int(correction.group(1))
            if number >= len(corrections):
                raise EngineError(
                    Code.NOT_FOUND, f"这次收尾复述只有 {len(corrections)} 条逐句批改，改不了第 {number} 条（从 0 起）",
                    target=event.seq, count=len(corrections),
                )
            return
        if field not in _NOTEBOOK_TARGETS[event.type]:
            names = [*_NOTEBOOK_TARGETS[event.type], *(["corrections.N.note"] if event.type == EventType.QUESTION_RECITE else [])]
            raise EngineError(Code.BAD_EVENT, f"{event_label(event.type)}上没有「{field}」这段文字", target=event.seq, allowed=names)

    def question_pause(self, question_id: str, *, mode: str, next_point: str) -> dict[str, Any]:
        """暂存一项已经开始的任务，留下已提交判定与续接位置。"""
        return self._change_checkpoint(question_id, mode, checkpoint_position(next_point))

    def question_resume(self, question_id: str, *, mode: str) -> dict[str, Any]:
        """恢复原来的任务，在事件锁内检查是否还有其它未暂存的任务。"""
        return self._change_checkpoint(question_id, mode, None)

    def _change_checkpoint(self, question_id: str, mode: str, next_point: str | None) -> dict[str, Any]:
        question_id = identifier(question_id, "题号")
        paused = next_point is not None

        def stage(state: dict[str, Any]) -> list[Event]:
            record = require_task(state, question_id, mode)
            checkpoint = record.get("checkpoint")
            if checkpoint and checkpoint["paused"] == paused and (not paused or checkpoint["next_point"] == next_point):
                return []
            data = {"question": question_id, "mode": mode}
            if next_point is not None:
                data["next_point"] = next_point
            kind = EventType.QUESTION_PAUSE if paused else EventType.QUESTION_RESUME
            return [self.journal.make(kind, data)]

        state = self._commit(stage)
        return {"question": self._question_view(state, question_id)}

    def _node_snapshot(self, state: dict[str, Any], spec: object) -> dict[str, Any]:
        """把调用方给的节点解析成事件里的快照。

        已经在学习图谱里的只带标识。不在的，要么调用方给了名称和领域，要么地图里有它。
        """
        if isinstance(spec, str):
            spec = {"id": spec}
        if not isinstance(spec, dict):
            raise EngineError(Code.BAD_EVENT, "节点要写成标识，或者带标识的对象")
        node_id = identifier(spec.get("id"), "节点标识")
        if node_id in state["nodes"]:
            return {"id": node_id}
        if spec.get("name") is None:
            hit = self._map_node(curriculum.map_of(state), node_id)
            if hit is None:
                raise EngineError(
                    Code.NOT_FOUND,
                    f"节点 {node_id} 不存在；新节点要带上名称和领域",
                    node=node_id,
                )
            section_id, domain_id, node = hit
            domain_name = next(
                (domain.get("name") for domain in state["map_domains"] if domain["id"] == domain_id),
                domain_id,
            )
            return {
                "id": node_id,
                "name": node["name"],
                "domain": domain_name,
                "summary": node.get("summary", ""),
                "sources": list(node.get("sources") or []),
                "outside_bank": node.get("outside_bank") is True,
                "section": section_id,
            }
        return {**spec, "id": node_id}

    def close(
        self,
        question_id: str,
        *,
        skeleton_ok: bool,
        next_point: object,
        nodes: Iterable[object],
        minutes: int | None = None,
        archive: str | None = None,
        checks: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """闭环。门槛的缺项一次列全，不满足就一条事件都不写。

        ``checks`` 是适配层跑完本库检查后的结果，见 gates.close_gaps。
        """
        question_id = identifier(question_id, "题号")
        if isinstance(nodes, (str, bytes)):
            raise EngineError(
                Code.CLOSE_GATE,
                "闭环时要绑定的节点写成列表，每项是节点标识，或者带标识的对象",
                question=question_id, missing=["节点"],
            )
        if checks is not None and not isinstance(checks, dict):
            raise EngineError(Code.BAD_EVENT, "检查结果必须是一个对象", question=question_id)
        state = self.state()
        question = state["questions"].get(question_id)
        if question is None or question["status"] != QuestionStatus.ACTIVE:
            status = "未学" if question is None else question["status"]
            raise EngineError(Code.INVALID_STATE, f"{question_id} 现在是「{status}」，不能闭环", question=question_id, status=status)
        require_not_paused(question)
        snapshots = [self._node_snapshot(state, spec) for spec in nodes]
        data: dict[str, Any] = {"question": question_id, "skeleton_ok": skeleton_ok, "next_point": next_point, "nodes": snapshots}
        if minutes is not None:
            data["minutes"] = minutes
        if archive is not None:
            data["archive"] = archive

        def refuse_if_incomplete(current: dict[str, Any]) -> None:
            """闭环门槛的缺项一次列全。锁外先查一遍，为的是给出完整清单；锁内再查一遍，防并发。"""
            gaps = gates.close_gaps(
                state=current, question=current["questions"][question_id], nodes=snapshots,
                next_point=next_point, checks=checks or {}, skeleton_ok=skeleton_ok,
            )
            if gaps:
                raise EngineError(
                    Code.CLOSE_GATE, f"{question_id} 的闭环条件不满足，先补齐缺项", question=question_id, gaps=gaps,
                )

        refuse_if_incomplete(state)
        state = self._commit([self.journal.make(EventType.QUESTION_CLOSE, data)], check=refuse_if_incomplete)
        attempt = state["questions"][question_id]["attempts"][-1]
        return {
            "question": self._question_view(state, question_id),
            "result": attempt["result"],
            "next": f"已闭环，试答结果记为「{attempt['result']}」。下次开场复测。",
        }

    def retest(
        self,
        question_id: str,
        *,
        verdicts: Iterable[dict[str, Any]] = (),
        done: bool = False,
        next_point: object = None,
        variation: str | None = None,
        defer: bool = False,
        note: str = "",
    ) -> dict[str, Any]:
        """复测：可以分几次记判定，``done`` 表示这一次复测结束。``defer`` 是显式顺延。"""
        question_id = identifier(question_id, "题号")
        records: list[dict[str, Any]] = []
        for item in verdicts:
            if not isinstance(item, dict):
                raise EngineError(Code.BAD_EVENT, "每条判定必须是一个对象", question=question_id)
            records.append({
                "kind": item.get("kind"), "verdict": item.get("verdict"),
                "point": _text(item.get("point")), "reason": _text(item.get("reason")),
                "ask": _text(item.get("ask")), "answer": _text(item.get("answer")),
            })
        data: dict[str, Any] = {"question": question_id, "verdicts": records, "done": bool(done)}
        if next_point is not None:
            data["next_point"] = next_point
        if variation:
            data["variation"] = variation
        if defer:
            data["defer"] = True
            data["note"] = _text(note)

        def stage(current: dict[str, Any]) -> list[Event]:
            question = current["questions"].get(question_id)
            if question is None or question["status"] != QuestionStatus.PENDING:
                status = "未学" if question is None else question["status"]
                raise EngineError(Code.INVALID_STATE, f"{question_id} 现在是「{status}」，不能复测", question=question_id, status=status)
            event_data = data.copy()
            if not defer:
                active_retest = question["retests"] and not question["retests"][-1]["done"]
                if not active_retest:
                    require_no_other_tasks(current, question_id)
                    event_data["criteria_version"] = RETEST_CHAIN_CRITERIA
                blocker = queue.cooldown_blocker(current, question, self.today)
                if blocker is not None:
                    raise EngineError(Code.RETEST_TOO_EARLY, blocker, question=question_id)
            return [self.journal.make(EventType.QUESTION_RETEST, event_data)]

        state = self._commit(stage)
        result: dict[str, Any] = {"question": self._question_view(state, question_id)}
        latest = state["questions"][question_id]["retests"][-1] if state["questions"][question_id]["retests"] else None
        if defer:
            result["next"] = f"已顺延。{self.today} 不测 {question_id}，下一个学习日它回到必测。"
        elif latest is not None and latest["done"] and latest["passed"] is not None:
            result["outcome"] = "通过" if latest["passed"] else "未通过"
            if latest["passed"]:
                result["next"] = "复测通过。"
            elif state["questions"][question_id]["status"] == QuestionStatus.RELEARN:
                result["next"] = "连续三次未通过，转为需重学。先归因（study_attribution），归因要引用本次新建或改写的卡。"
                result["repeated_points"] = repeated_points(state["questions"][question_id])
            else:
                result["next"] = "当场针对卡点补 1 张卡，或改写已有的卡。下一次复测要隔一个学习日。"
        return result

    def revert(self, question_id: str, reason: object, *, note: str = "") -> dict[str, Any]:
        """已通过的题在模拟面试或费曼检验里答不出，打回待复测。"""
        question_id = identifier(question_id, "题号")
        event = self.journal.make(EventType.QUESTION_REVERT, {"question": question_id, "reason": reason, "note": _text(note)})
        state = self._commit([event])
        return {"question": self._question_view(state, question_id), "next": "已打回待复测，下一个学习日进队列。"}

    def attribution(self, question_id: str, analysis: object, card_ids: Iterable[str]) -> dict[str, Any]:
        """需重学的题做归因。要引用至少一张本次新建或改写的卡，而且这张卡要挂在这道题或它的节点上。"""
        question_id = identifier(question_id, "题号")
        if isinstance(card_ids, (str, bytes)):
            raise EngineError(Code.BAD_EVENT, "归因引用的卡片写成列表", question=question_id)
        wanted = [identifier(card_id, "卡片标识", limit=MAX_CARD_ID_LENGTH) for card_id in card_ids]
        state = self.state()
        question = state["questions"].get(question_id)
        if question is not None and question["status"] == QuestionStatus.RELEARN and question["attribution"] is None:
            history = failing_history(question)
            points = repeated_points(question)
        else:
            history, points = [], []
        event = self.journal.make(EventType.QUESTION_ATTRIBUTION, {"question": question_id, "analysis": analysis, "cards": wanted})
        state = self._commit([event])
        return {
            "question": self._question_view(state, question_id),
            "failing_history": history,
            "repeated_points": points,
            "next": "归因已记录。补卡或改卡之后，用 study_begin 重新开始这道题。",
        }

    def pass_noncore(self, question_id: str, *, note: str = "") -> dict[str, Any]:
        """普通题、自查题沿途过，只留痕。层级以题库为准：核心题不能留痕。"""
        question_id = identifier(question_id, "题号")
        tier = self._tier_of(question_id, self._entry(question_id))
        if tier == Tier.CORE:
            raise EngineError(Code.BAD_EVENT, f"{question_id} 是核心题，要走完整闭环，不能按沿途过留痕", question=question_id)
        event = self.journal.make(EventType.QUESTION_PASS_NONCORE, {"question": question_id, "tier": tier, "note": _text(note)})
        self._commit([event])
        return {"question": question_id, "tier": tier, "day": self.today}

    # ── 图谱命令 ───────────────────────────────────────────────────────────

    def node_create(self, node: dict[str, Any]) -> dict[str, Any]:
        node_id = identifier(node.get("id") if isinstance(node, dict) else None, "节点标识")
        state = self._commit([self.journal.make(EventType.GRAPH_NODE_CREATE, {"node": dict(node)})])
        return {"node": self._node_view(state, node_id)}

    def node_remove(self, node_id: str) -> dict[str, Any]:
        """移除未被学习记录引用的节点及其关系，历史事件保持完整。"""
        node_id = identifier(node_id, "节点标识")
        state = self._commit([self.journal.make(EventType.GRAPH_NODE_REMOVE, {"node": node_id})])
        return {"removed": node_id, "nodes": len(state["nodes"])}

    def node_update(self, node_id: str, **fields: Any) -> dict[str, Any]:
        node_id = identifier(node_id, "节点标识")
        state = self._commit([self.journal.make(EventType.GRAPH_NODE_UPDATE, {"node": node_id, **fields})])
        return {"node": self._node_view(state, node_id)}

    def bind(self, question_id: str, node: object) -> dict[str, Any]:
        """把一道题绑到一个机制节点上。节点不在学习图谱里时，带上名称和领域，或者地图里有。"""
        question_id = identifier(question_id, "题号")
        state = self.state()
        snapshot = self._node_snapshot(state, node)
        state = self._commit([self.journal.make(EventType.GRAPH_BIND, {"question": question_id, "node": snapshot})])
        return {"question": self._question_view(state, question_id), "node": self._node_view(state, snapshot["id"])}

    def edge_add(self, source: str, target: str, edge_type: object, *, note: str = "") -> dict[str, Any]:
        source, target = identifier(source, "起点"), identifier(target, "终点")
        event = self.journal.make(EventType.GRAPH_EDGE_ADD, {"from": source, "to": target, "type": edge_type, "note": _text(note)})
        state = self._commit([event])
        return {"edge": state["edges"][-1], "check": graph.check_node(state, source)}

    def edge_remove(self, source: str, target: str, edge_type: object) -> dict[str, Any]:
        source, target = identifier(source, "起点"), identifier(target, "终点")
        state = self._commit([self.journal.make(EventType.GRAPH_EDGE_REMOVE, {"from": source, "to": target, "type": edge_type})])
        return {"removed": True, "edges": len(state["edges"])}

    def breakpoint_add(self, node_id: str, breakpoint_id: str, *, note: str = "") -> dict[str, Any]:
        node_id = identifier(node_id, "节点标识")
        data = {"node": node_id, "id": breakpoint_id, "note": _text(note)}
        state = self._commit([self.journal.make(EventType.GRAPH_BREAKPOINT_ADD, data)])
        return {"node": self._node_view(state, node_id)}

    def breakpoint_clear(self, node_id: str, breakpoint_id: str) -> dict[str, Any]:
        node_id = identifier(node_id, "节点标识")
        data = {"node": node_id, "id": breakpoint_id}
        state = self._commit([self.journal.make(EventType.GRAPH_BREAKPOINT_CLEAR, data)])
        return {"node": self._node_view(state, node_id)}

    def exempt(self, node_id: str, edge_type: object, reason: object) -> dict[str, Any]:
        """学员确认某类关系对这个节点不适用。"""
        node_id = identifier(node_id, "节点标识")
        data = {"node": node_id, "type": edge_type, "reason": reason}
        state = self._commit([self.journal.make(EventType.GRAPH_EXEMPT, data)])
        return {"node": self._node_view(state, node_id)}

    # ── 卡片命令 ───────────────────────────────────────────────────────────

    def card_add(
        self,
        node_id: str,
        *,
        source: object,
        front: object,
        back: object,
        question_id: str | None = None,
        due_count: int | None = None,
    ) -> dict[str, Any]:
        """登记一张新卡。预算在这里把关；把卡写进笔记是适配层的事。

        ``question_id`` 可以挂在一道走过的核心题上，也可以挂在一道留过痕的普通题、自查题上；
        不传表示不挂题。全天上限按这张卡将要落的日期算。
        """
        node_id = identifier(node_id, "节点标识")
        if question_id is not None:
            question_id = identifier(question_id, "题号")
        payload = cards.card_data({}, {"source": source, "front": front, "back": back})
        card_day = day_of(self.journal.now())

        def check(current: dict[str, Any]) -> None:
            question = current["questions"].get(question_id) if question_id else None
            tier = question["tier"] if question is not None else None
            if question_id and tier is None:
                traced = current["noncore"].get(question_id)
                if traced is None:
                    raise EngineError(Code.NOT_FOUND, f"题目 {question_id} 还没有开始过，也没有留痕", question=question_id)
                tier = traced["tier"]
            cards.check_add(
                current, node_id=node_id, tier=tier, today=card_day, due_count=due_count, question_id=question_id,
            )

        card_id = new_card_id(self.state(), node_id)
        event = self.journal.make(EventType.CARD_ADD, {"card": {"id": card_id, "node": node_id, **payload}, "question": question_id})
        state = self._commit([event], check=check)
        question = state["questions"].get(question_id) if question_id else None
        if question is None and question_id and question_id in state["noncore"]:
            question = {"id": question_id, "tier": state["noncore"][question_id]["tier"]}
        return {
            "card": state["cards"][card_id],
            "budget": cards.budget_report(state, question) if question is not None else None,
        }

    def card_revise(self, card_id: str, *, front: object = None, back: object = None, source: object = None) -> dict[str, Any]:
        """改写已有的卡。改写不算新卡，不占预算。"""
        card_id = identifier(card_id, "卡片标识", limit=MAX_CARD_ID_LENGTH)
        data: dict[str, Any] = {"id": card_id}
        if front is not None:
            data["front"] = front
        if back is not None:
            data["back"] = back
        if source is not None:
            data["source"] = source
        state = self._commit([self.journal.make(EventType.CARD_REVISE, data)])
        return {"card": state["cards"][card_id]}

    # ── 学科地图命令 ───────────────────────────────────────────────────────

    def map_initialize(self) -> dict[str, Any]:
        """用题库的领域建地图的骨架。重复调用只补上新出现的领域，已有的不动。"""
        domains: list[dict[str, str]] = []
        for domain in self.bank().get("domains", []):
            if not isinstance(domain, dict):
                raise EngineError(Code.MAP_INVALID, "题库索引里的领域必须是对象，先生成 bank.json")
            domains.append({
                "id": identifier(domain.get("id"), "领域标识", code=Code.MAP_INVALID),
                "name": str(domain.get("name") or domain.get("id")),
            })
        if not domains:
            raise EngineError(Code.BAD_EVENT, "题库索引里没有领域，先生成 bank.json")
        known = {domain["id"] for domain in self.state()["map_domains"]}
        if all(domain["id"] in known for domain in domains):
            return self.map_summary()  # 已经初始化过：不发事件，地图不变
        state = self._commit([self.journal.make(EventType.MAP_INITIALIZE, {"domains": domains})])
        return self.map_summary(state)

    def map_submit(self, section_id: str, draft: dict[str, Any]) -> dict[str, Any]:
        """提交一个子领域的草稿。结构不合规时整条拒绝；内容不完整不拦，缺口留给机器校验去报。"""
        section_id = identifier(section_id, "子领域标识", code=Code.MAP_INVALID)
        if not isinstance(draft, dict):
            raise EngineError(Code.MAP_INVALID, "子领域草稿必须是一个对象", section=section_id)
        event = self.journal.make(EventType.MAP_SUBMIT, {
            "section": section_id, "domain": draft.get("domain"), "name": draft.get("name"), "draft": copy.deepcopy(draft),
        })
        state = self._commit([event])
        return {"section": self._section_view(state, section_id)}

    def map_discuss(self, section_id: str) -> dict[str, Any]:
        section_id = identifier(section_id, "子领域标识", code=Code.MAP_FLOW)
        state = self._commit([self.journal.make(EventType.MAP_DISCUSSED, {"section": section_id})])
        return {"section": self._section_view(state, section_id), "next": "下一步：独立子代理上网复核。"}

    def map_review(self, section_id: str, items: Iterable[dict[str, Any]], report: object) -> dict[str, Any]:
        """登记独立子代理的复核结果：提出了哪些补充与优化，报告在哪。"""
        section_id = identifier(section_id, "子领域标识", code=Code.MAP_FLOW)
        if isinstance(items, (str, bytes)) or not isinstance(items, Iterable):
            raise EngineError(Code.BAD_EVENT, "复核项必须是一个列表", section=section_id)
        event = self.journal.make(EventType.MAP_REVIEWED, {"section": section_id, "items": list(items), "report": report})
        state = self._commit([event])
        return {"section": self._section_view(state, section_id)}

    def map_confirm(self, section_id: str, decisions: dict[str, object]) -> dict[str, Any]:
        """学员确认复核结果：每一项都给出采纳或否决。确认之前，这个子领域自己的机器校验要先过。"""
        section_id = identifier(section_id, "子领域标识", code=Code.MAP_FLOW)
        if not isinstance(decisions, dict):
            raise EngineError(Code.BAD_EVENT, "决定必须是一个对象", section=section_id)

        def check(state: dict[str, Any]) -> None:
            record = state["sections"].get(section_id)
            if record is None or record["status"] != SectionStatus.REVIEWED:
                raise EngineError(
                    Code.MAP_FLOW,
                    f"子领域 {section_id} 还没到「已复核」，不能确认",
                    section=section_id,
                    status=record["status"] if record else "未提交",
                )
            bank = self.bank()
            gaps = curriculum.section_gaps(curriculum.map_of(state), section_id, self._core_ids(bank), bank.get("questions", {}))
            if gaps:
                raise EngineError(Code.MAP_INVALID, f"子领域 {section_id} 的机器校验还没过", section=section_id, gaps=gaps)

        check(self.state())
        state = self._commit([self.journal.make(EventType.MAP_CONFIRMED, {"section": section_id, "decisions": dict(decisions)})], check=check)
        return {"section": self._section_view(state, section_id), "map": self.map_summary(state)}

    def map_propose(self, proposal: dict[str, Any]) -> dict[str, Any]:
        """登记一条待确认的变更提案。它不动已确认的内容，所以不阻断学习。"""
        event = self.journal.make(EventType.MAP_PROPOSE, {"proposal": copy.deepcopy(proposal)})
        state = self._commit([event])
        if not state["proposals"]:
            raise EngineError(Code.JOURNAL, "提案事件写入了，但状态里没有它")
        return {"proposal": state["proposals"][-1], "pending_changes": len(state["proposals"])}

    def _new_gaps_after(self, state: dict[str, Any], proposal_id: str) -> list[dict[str, Any]]:
        """假设并入这条变更提案，地图会多出哪些缺口。结构不合规时直接抛 ``MAP_INVALID``。"""
        before_map = curriculum.map_of(state)
        bank = self.bank()
        core_ids = self._core_ids(bank)
        before = {(gap["rule"], tuple(gap["missing"])) for gap in curriculum.all_gaps(before_map, state["sections"], core_ids, bank.get("questions", {}))}
        after_map, _proposal = curriculum.apply_proposal(before_map, proposal_id)
        after = curriculum.all_gaps(after_map, state["sections"], core_ids, bank.get("questions", {}))
        return [gap for gap in after if (gap["rule"], tuple(gap["missing"])) not in before]

    def map_change_confirm(self, proposal_id: str) -> dict[str, Any]:
        """学员确认一条变更提案：并入地图，记一条事件。

        并入之后不能给地图带来新的缺口（比如核心题没了映射、别的子领域的依赖悬空），
        有就整条拒绝。学员确认变更，就是对受影响子领域的重新确认，它保持「已确认」。
        """
        proposal_id = identifier(proposal_id, "变更提案标识", code=Code.MAP_INVALID)
        proposal = next((item for item in self.state()["proposals"] if item["id"] == proposal_id), None)
        if proposal is None:
            raise EngineError(Code.NOT_FOUND, f"变更提案 {proposal_id} 不存在", proposal=proposal_id)

        def check(current: dict[str, Any]) -> None:
            introduced = self._new_gaps_after(current, proposal_id)
            if introduced:
                raise EngineError(
                    Code.MAP_INVALID,
                    "这条变更会给学科地图带来新的缺口，先补齐再确认",
                    proposal=proposal_id,
                    gaps=introduced,
                )

        event = self.journal.make(EventType.MAP_CHANGE_CONFIRMED, {
            "section": proposal["section"], "proposal": proposal_id, "summary": proposal["summary"],
        })
        state = self._commit([event], check=check)
        return {"section": self._section_view(state, proposal["section"]), "map": self.map_summary(state)}

    def map_drop_proposal(self, proposal_id: str) -> dict[str, Any]:
        """撤回一条还没确认的变更提案。"""
        proposal_id = identifier(proposal_id, "变更提案标识", code=Code.MAP_INVALID)
        state = self._commit([self.journal.make(EventType.MAP_DROP_PROPOSAL, {"proposal": proposal_id})])
        return {"dropped": proposal_id, "pending_changes": len(state["proposals"])}

    def wrap_up(self, *, note: str = "") -> dict[str, Any]:
        """收尾：记一笔，没有门槛。"""
        state = self._commit([self.journal.make(EventType.SESSION_WRAP_UP, {"note": _text(note)})])
        return {"today": self.today, "days": state["days"]}

    # ── 复习评分 ───────────────────────────────────────────────────────────

    def srs_grade(
        self,
        *,
        card_id: str,
        file: str,
        line: object,
        rating: object,
        after_due: object,
        after_interval: object,
        after_ease: object,
        before_due: object = None,
        before_interval: object = None,
        before_ease: object = None,
        source: str = "engine",
        operation_id: str | None = None,
    ) -> dict[str, Any]:
        """复习评分留痕。调度注释由适配层按插件的算法写在笔记里，这里只把评分前后记进事件日志。

        ``before_*`` 三项要么全给（卡已有调度注释），要么全不给（新卡第一次评分）。
        状态不受影响：复习不改题目与卡片，将来对账、一致性检查靠这条事件。
        """
        card_id = identifier(card_id, "卡片标识")
        if not isinstance(file, str) or file.strip() == "":
            raise EngineError(Code.BAD_EVENT, "file 要是笔记相对 vault 的路径", field="file", got=file)
        line = _comment_number(line, "line", integer=True, minimum=1)
        try:
            normalized = SrsRating.normalize(rating)
        except VocabError as error:
            raise _vocab_error(error) from error
        after = {
            "due": _schedule_date(after_due, "after_due"),
            "interval": _comment_number(after_interval, "after_interval", minimum=0),
            "ease": _comment_number(after_ease, "after_ease", integer=True, minimum=0),
        }
        given = [value is not None for value in (before_due, before_interval, before_ease)]
        if any(given) and not all(given):
            raise EngineError(
                Code.BAD_EVENT,
                "before 三项（before_due、before_interval、before_ease）要么全给，要么全不给：新卡第一次评分没有旧注释",
                field="before",
                missing=[name for name, present in zip(("before_due", "before_interval", "before_ease"), given) if not present],
            )
        has_before = all(given)
        before = None
        if has_before:
            before = {
                "due": _schedule_date(before_due, "before_due"),
                "interval": _comment_number(before_interval, "before_interval", minimum=0),
                "ease": _comment_number(before_ease, "before_ease", integer=True, minimum=0),
            }
        if source not in ("engine", "vault") or (source == "vault" and not card_id.startswith("vault-")):
            raise EngineError(Code.BAD_EVENT, "无效的卡片来源", field="source")
        data = {"card_id": card_id, "file": file.strip(), "line": line, "rating": normalized, "before": before, "after": after}
        if source == "vault":
            data["source"] = source
        if operation_id is not None:
            operation_id = identifier(operation_id, "评分操作标识")
            data["operation_id"] = operation_id

        def check(state: dict[str, Any]) -> None:
            if source == "engine" and card_id not in state["cards"]:
                raise EngineError(
                    Code.NOT_FOUND,
                    f"卡片 {card_id} 不在引擎里：评分只认登记过的卡（先 card_add 登记，再评分）",
                    card_id=card_id,
                )

        def events(_state: dict[str, Any]) -> list[Event]:
            if operation_id is not None:
                for event in self.journal.read():
                    if event.type == EventType.SRS_GRADE and event.data.get("operation_id") == operation_id:
                        if event.data != data:
                            raise EngineError(Code.BAD_EVENT, "评分操作标识与已有事件的内容不一致", field="operation_id")
                        return []
            return [self.journal.make(EventType.SRS_GRADE, data)]

        self._commit(events, check=check)
        return {"recorded": True, "today": self.today, "card_id": card_id, "rating": normalized, "after": after}
