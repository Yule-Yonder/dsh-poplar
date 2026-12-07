"""状态：事件重放出的快照，以及状态机的每一条转移。

规则：

- 状态不单独存。``replay`` 从空状态开始，把事件逐条应用上去；``state.json`` 只是这个结果的快照。
- 每条转移都是「先校验前置条件，再应用」。引擎写新事件之前，先在内存里的状态上试一次；
  重放时同样会校验，所以日志里出现不合法的转移会直接报错，不猜着往下算。
- 题目的层级和领域在事件里存快照，重放不依赖题库索引。
- 这里只管「事件之间的一致性」。门禁、隔次、卡片预算这些依赖外部信息的规则，
  在写入新事件的时候由引擎把关（见 gates.py、queue.py、cards.py），重放时不重复。

学习日：题目组的事件和收尾事件所在的日期，加上调用方传入的打卡日期。
只整理图谱、地图、卡片的日子不算学习日。

状态和事件里的键用英文，取值用受控词表的中文。
"""

from __future__ import annotations

import copy
from collections import Counter
from collections.abc import Iterable
from typing import Any

from . import curriculum
from .errors import Code, EngineError
from .events import Event
from .ids import MAX_CARD_ID_LENGTH, flag as _flag, identifier as _identifier, text as _text
from .vocab import (
    RELATION_QUAD,
    AttemptResult,
    AskKind,
    CardSource,
    EdgeType,
    EventType,
    HintLevel,
    NodeKind,
    NodeStatus,
    QuestionStatus,
    ReviewDecision,
    RevertReason,
    SectionStatus,
    Tier,
    VocabError,
    Verdict,
    event_label,
)

# 在新一轮复测的首条事件里标记。历史事件和已开始的旧轮次沿用原判据。
RETEST_CHAIN_CRITERIA = 2

__all__ = [
    "LEARNING_EVENTS",
    "RELEARN_AFTER",
    "STATE_SCHEMA",
    "attempt_result",
    "checkpoint_position",
    "current_task",
    "edge_key",
    "empty_state",
    "failing_history",
    "is_askable",
    "learned_node_ids",
    "new_card_id",
    "node_status",
    "replay",
    "repeated_points",
    "retest_end_day",
    "retest_passed",
    "require_no_other_tasks",
    "require_not_paused",
    "require_task",
    "step",
    "task_is_paused",
]

STATE_SCHEMA = 2

#: 连续这么多次复测未通过，题目转为「需重学」。
RELEARN_AFTER = 3

#: 算学习日的事件。暂存和恢复只挪动续接位置，直到记录新学习内容才增加学习日。
#: 补录原话不算：它只是给已有的判定补上当时的话，那一天早就算过学习日。
LEARNING_EVENTS = frozenset(
    {
        EventType.QUESTION_BEGIN,
        EventType.QUESTION_VERDICT,
        EventType.QUESTION_HINT,
        EventType.QUESTION_CLOSE,
        EventType.QUESTION_RETEST,
        EventType.QUESTION_RECITE,
        EventType.QUESTION_REVERT,
        EventType.QUESTION_ATTRIBUTION,
        EventType.QUESTION_PASS_NONCORE,
        EventType.SESSION_WRAP_UP,
    }
)

# 「能问出口」的最小判据：够长，并且以问号结尾，或者带着疑问词。
# 协议的原话是「不写『重点：溢出细节』这种模糊话，写可直接问出口的题」。
# 只收真正的疑问词。「还是」「如果」「举例」在陈述句里也常见，不算；「区别」「关系」是省略问号的问句，算。
_ASK_WORDS = (
    "什么", "怎么", "怎样", "为什么", "为何", "如何", "哪些", "哪个", "哪里", "哪种", "哪一",
    "何时", "何为", "何以", "何处", "谁",
    "是否", "是不是", "有没有", "能否", "会不会", "可不可以",
    "区别", "关系",
    "多少", "多大", "多久", "几层", "几种",
)


def is_askable(text: object) -> bool:
    """一段文字是不是「能直接问出口的题」：够长，并且以问号结尾或带着疑问词。"""
    if not isinstance(text, str):
        return False
    body = text.strip()
    if len(body) < 6:
        return False
    return body.endswith(("？", "?")) or any(word in body for word in _ASK_WORDS)


def empty_state() -> dict[str, Any]:
    return {
        "schema": STATE_SCHEMA,
        "seq": 0,
        "days": [],
        "questions": {},
        "nodes": {},
        "edges": [],
        "cards": {},
        "noncore": {},
        "sections": {},
        "map_domains": [],
        "proposals": [],
        "map_revision": 0,
        "wrap_ups": [],
    }


# ── 派生规则 ───────────────────────────────────────────────────────────────


def retest_passed(main_verdict: object, followup_verdicts: Iterable[object]) -> bool:
    """作答判据：主问正确，追问没有「错误」，且「部分正确」不超过一处。"""
    followups = [Verdict.normalize(verdict) for verdict in followup_verdicts]
    return (
        Verdict.normalize(main_verdict) == Verdict.CORRECT
        and Verdict.WRONG not in followups
        and followups.count(Verdict.PARTIAL) <= 1
    )


def attempt_result(attempt: dict[str, Any], skeleton_ok: bool) -> str:
    """试答结果的三档：骨架没过是未掌握；用过提示（含直讲）是提示后回答；否则独立回答。"""
    if not skeleton_ok:
        return AttemptResult.FAILED
    return AttemptResult.WITH_HINTS if attempt["hints"] else AttemptResult.INDEPENDENT


def _has_closed_attempt(question: dict[str, Any]) -> bool:
    return any(attempt.get("closed") for attempt in question["attempts"])


def node_status(state: dict[str, Any], node_id: str) -> str:
    """节点状态由绑定的题目派生：全部通过是已通过；有需重学是需重学；
    否则有题闭环过是已学；其余待学。

    「闭环过」看的是有没有已经闭环的学习记录，不看题目现在的状态：重学进行中的题
    之前闭环过，节点仍然是已学，照样要过四项校验。
    """
    bound = [
        state["questions"][question_id]
        for question_id in state["nodes"][node_id]["questions"]
        if question_id in state["questions"]
    ]
    if not bound:
        return NodeStatus.TODO
    if all(question["status"] == QuestionStatus.PASSED for question in bound):
        return NodeStatus.PASSED
    if any(question["status"] == QuestionStatus.RELEARN for question in bound):
        return NodeStatus.RELEARN
    if any(_has_closed_attempt(question) for question in bound):
        return NodeStatus.LEARNED
    return NodeStatus.TODO


def learned_node_ids(state: dict[str, Any]) -> list[str]:
    """已学节点：状态是已学、需重学或已通过的。四项校验只针对它们。"""
    return [
        node_id
        for node_id in state["nodes"]
        if node_status(state, node_id) != NodeStatus.TODO
    ]


def edge_key(source: str, target: str, edge_type: str) -> tuple[frozenset[str], str]:
    """边的身份：同一对节点（不分方向）加类型。"""
    return frozenset((source, target)), edge_type


def failing_history(question: dict[str, Any], limit: int = RELEARN_AFTER) -> list[dict[str, Any]]:
    """最近 ``limit`` 次未通过的复测，每次的主问与追问判定，供归因时回看。"""
    failures = [retest for retest in question["retests"] if retest["done"] and retest["passed"] is False]
    history: list[dict[str, Any]] = []
    for retest in failures[-limit:]:
        records = ([retest["main"]] if retest["main"] else []) + list(retest["followups"])
        history.append({
            "day": retest_end_day(retest),
            "verdicts": [
                {"kind": record["kind"], "point": record["point"], "verdict": record["verdict"], "reason": record["reason"]}
                for record in records
            ],
        })
    return history


def retest_end_day(retest: dict[str, Any]) -> str:
    """一次复测结束的日期：结束那条事件所在的日期。"""
    records = ([retest["main"]] if retest["main"] else []) + list(retest["followups"])
    return retest.get("end_day") or (records[-1]["day"] if records else retest["start_day"])


def repeated_points(question: dict[str, Any], limit: int = RELEARN_AFTER) -> list[dict[str, Any]]:
    """最近几次未通过的复测里反复出错的追问点：出现至少两次，或被判过「错误」。"""
    history = failing_history(question, limit)
    seen: dict[str, dict[str, Any]] = {}
    for entry in history:
        for record in entry["verdicts"]:
            point = seen.setdefault(record["point"], {"point": record["point"], "count": 0, "wrong": 0, "verdicts": []})
            point["count"] += 1
            point["verdicts"].append(record["verdict"])
            if record["verdict"] == Verdict.WRONG:
                point["wrong"] += 1
    return sorted(
        (point for point in seen.values() if point["count"] >= 2 or point["wrong"] >= 1),
        key=lambda point: (-point["count"], -point["wrong"], point["point"]),
    )


def new_card_id(state: dict[str, Any], node_id: str) -> str:
    """新卡片的标识：「节点-序号」，序号跳过已用的。只认正好属于这个节点的卡。"""
    prefix = node_id + "-"
    used = {
        int(card_id[len(prefix):])
        for card_id in state["cards"]
        if card_id.startswith(prefix) and card_id[len(prefix):].isdigit()
    }
    number = 1
    while number in used:
        number += 1
    return f"{prefix}{number}"


# ── 重放 ──────────────────────────────────────────────────────────────────


def replay(events: Iterable[Event], *, checkin_days: Iterable[str] = ()) -> dict[str, Any]:
    """把事件逐条应用到空状态上。``checkin_days`` 是打卡日期，并入学习日。

    哪一条事件重放不了，报错里带上它的序号和类型：迁移脚本直接写事件时，靠它定位是哪一条写错了。
    """
    state = empty_state()
    state["days"] = sorted({day for day in checkin_days if isinstance(day, str) and day != ""})
    for event in events:
        try:
            step(state, event)
        except EngineError as error:
            raise EngineError(
                error.code,
                f"第 {event.seq} 条事件（{event_label(event.type)}）不合法：{error.message}",
                **error.details,
                seq=event.seq,
                event=event.type,
            ) from error
        except (KeyError, TypeError, AttributeError, ValueError, IndexError) as error:
            raise EngineError(
                Code.JOURNAL,
                f"第 {event.seq} 条事件（{event_label(event.type)}）的内容不合法，无法重放：{error!r}",
                seq=event.seq,
                event=event.type,
            ) from error
        state["seq"] = event.seq
        if event.type in LEARNING_EVENTS and event.data.get("backfill") is not True:
            _add_day(state, event.day)
    return state


def _add_day(state: dict[str, Any], day: str) -> None:
    days = state["days"]
    if day not in days:
        days.append(day)
        days.sort()


def step(state: dict[str, Any], event: Event) -> None:
    """把一条事件应用到状态上。先校验前置条件，不满足抛 ``EngineError``，状态不变。"""
    handler = _HANDLERS.get(event.type)
    if handler is None:
        return  # 界面校验、复习评分、补录原话：各自的模块管。
    try:
        handler(state, event)
    except VocabError as error:
        raise EngineError(Code.VOCAB, str(error), vocab=error.vocab, allowed=error.allowed) from error
    # 补录的收尾复述是对以前那次学习的追记，不算「收尾之后又继续学」，不改当天收尾记录的接续标记。
    if event.type in LEARNING_EVENTS and event.type != EventType.SESSION_WRAP_UP and event.data.get("backfill") is not True:
        _reopen(state, event)


def _reopen(state: dict[str, Any], event: Event) -> None:
    """收尾之后又继续学：当天的收尾记录标记为已被接续，今日视图不再显示「已收尾」。"""
    wrap_ups = state["wrap_ups"]
    if wrap_ups and wrap_ups[-1]["day"] == event.day:
        wrap_ups[-1]["reopened"] = True


# ── 题目 ──────────────────────────────────────────────────────────────────


def _seq(value: Any) -> int:
    """事件序号。没记过序号的旧数据当作 0。"""
    return value if isinstance(value, int) and not isinstance(value, bool) else 0


def _question(state: dict[str, Any], value: object) -> dict[str, Any]:
    """题目组事件里的题。沿途过留痕的非核心题也算：它们可以挂卡。"""
    question_id = _text(value, "题号")
    question = state["questions"].get(question_id)
    if question is None:
        raise EngineError(Code.NOT_FOUND, f"题目 {question_id} 还没有开始过", question=question_id)
    return question


def _any_question(state: dict[str, Any], value: object) -> tuple[str, str]:
    """可以挂卡的题：走过的核心题，或留过痕的非核心题。返回（题号，层级）。"""
    question_id = _text(value, "题号")
    question = state["questions"].get(question_id)
    if question is not None:
        return question_id, question["tier"]
    traced = state["noncore"].get(question_id)
    if traced is not None:
        return question_id, traced["tier"]
    raise EngineError(Code.NOT_FOUND, f"题目 {question_id} 还没有开始过，也没有留痕", question=question_id)


def _question_in(state: dict[str, Any], value: object, *statuses: str) -> dict[str, Any]:
    question = _question(state, value)
    if question["status"] not in statuses:
        raise EngineError(
            Code.INVALID_STATE,
            f"{question['id']} 现在是「{question['status']}」，只有「{'」「'.join(statuses)}」时才能这么做",
            question=question["id"],
            status=question["status"],
            expected=list(statuses),
        )
    return question


def current_task(question: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    """当前未完成的学习或复测记录。暂存只改变该记录的续接位置。"""
    if question["status"] == QuestionStatus.ACTIVE:
        return "learn", question["attempts"][-1]
    if question["status"] == QuestionStatus.PENDING and question["retests"] and not question["retests"][-1]["done"]:
        return "retest", question["retests"][-1]
    return None


def task_is_paused(question: dict[str, Any]) -> bool:
    task = current_task(question)
    return task is not None and task[1].get("checkpoint", {}).get("paused") is True


def require_task(state: dict[str, Any], question_id: object, mode: object) -> dict[str, Any]:
    if mode not in ("learn", "retest"):
        raise EngineError(Code.BAD_EVENT, "任务类型须为 learn 或 retest。", mode=mode)
    question = _question(state, question_id)
    task = current_task(question)
    if task is None or task[0] != mode:
        label = "学习" if mode == "learn" else "复测"
        raise EngineError(Code.INVALID_STATE, f"{question['id']} 没有已开始且未结束的{label}任务。", question=question['id'], mode=mode)
    return task[1]


def checkpoint_position(value: object) -> str:
    position = _text(value, "下次继续的位置", code=Code.BAD_CHECKPOINT)
    if len(position) > 300 or not position.isprintable():
        raise EngineError(Code.BAD_CHECKPOINT, "下次继续的位置需为一行可读文字，最多 300 字。", field="next_point")
    return position


def require_not_paused(question: dict[str, Any]) -> None:
    if task_is_paused(question):
        raise EngineError(Code.TASK_PAUSED, f"{question['id']} 已暂存，请先明确恢复任务。", question=question["id"])


def require_no_other_tasks(state: dict[str, Any], question_id: str) -> None:
    blockers = [
        question["id"] for question in state["questions"].values()
        if question["id"] != question_id and current_task(question) is not None and not task_is_paused(question)
    ]
    if blockers:
        raise EngineError(
            Code.TASK_IN_PROGRESS, f"请先完成或暂存正在进行的任务：{'、'.join(blockers)}。", question=question_id, blockers=blockers,
        )


def _on_pause(state: dict[str, Any], event: Event) -> None:
    question_id = event.data.get("question")
    task = require_task(state, question_id, event.data.get("mode"))
    next_point = checkpoint_position(event.data.get("next_point"))
    if task.get("checkpoint", {}).get("paused") is True:
        raise EngineError(Code.TASK_PAUSED, "这道题已暂存。请先恢复，再记录新的续接位置。", question=question_id)
    task["checkpoint"] = {"next_point": next_point, "paused": True, "day": event.day}


def _on_resume(state: dict[str, Any], event: Event) -> None:
    question_id = _text(event.data.get("question"), "题号")
    task = require_task(state, question_id, event.data.get("mode"))
    checkpoint = task.get("checkpoint")
    if checkpoint is None or checkpoint["paused"] is not True:
        raise EngineError(Code.INVALID_STATE, f"{question_id} 没有可恢复的暂存任务。", question=question_id)
    require_no_other_tasks(state, question_id)
    checkpoint["paused"] = False


def _relearning_blocker(state: dict[str, Any], domain: str, exclude: str) -> str | None:
    """同领域里正在重学、还没闭环的题。"""
    for question in state["questions"].values():
        if question["id"] != exclude and question["domain"] == domain and question["relearning"] and question["status"] == QuestionStatus.ACTIVE:
            return question["id"]
    return None


def _on_begin(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question_id = _text(data.get("question"), "题号")
    tier = Tier.normalize(data.get("tier"))
    domain = _text(data.get("domain"), "领域")
    question = state["questions"].get(question_id)
    previous = QuestionStatus.UNLEARNED if question is None else QuestionStatus(question["status"])
    if previous not in (QuestionStatus.UNLEARNED, QuestionStatus.RELEARN):
        raise EngineError(
            Code.INVALID_STATE,
            f"{question_id} 现在是「{previous}」，不能开始",
            question=question_id,
            status=previous,
            expected=["未学", "需重学"],
        )
    if previous == QuestionStatus.RELEARN and question.get("attribution") is None:
        raise EngineError(
            Code.RELEARN_NEEDS_ATTRIBUTION,
            f"{question_id} 要重学，重新开始前必须先有归因",
            question=question_id,
            repeated_points=repeated_points(question),
        )
    blocker = _relearning_blocker(state, domain, exclude=question_id)
    if blocker is not None:
        raise EngineError(
            Code.RELEARN_BLOCKS_DOMAIN,
            f"{blocker} 正在重学，闭环之前「{domain}」不能开始别的题",
            question=question_id,
            blocker=blocker,
            domain=domain,
        )
    if question is None:
        state["questions"][question_id] = question = {
            "id": question_id,
            "status": QuestionStatus.UNLEARNED,
            "tier": tier,
            "domain": domain,
            "nodes": [],
            "attempts": [],
            "retests": [],
            "reverts": [],
            "fail_streak": 0,
            "relearning": False,
            "relearn_day": None,
            "relearn_seq": None,
            "attribution": None,
            "deferrals": [],
            "passed_day": None,
        }
    question["status"] = QuestionStatus.ACTIVE
    question["tier"] = tier
    question["domain"] = domain
    question["relearning"] = previous == QuestionStatus.RELEARN
    question["attempts"].append({"start_day": event.day, "verdicts": [], "hints": [], "recitals": [], "closed": False})


def _verdict_record(item: object, day: str) -> dict[str, Any]:
    if not isinstance(item, dict):
        raise EngineError(Code.BAD_EVENT, "判定必须是一个对象")
    kind = AskKind.normalize(item.get("kind"))
    point = item.get("point")
    point = point.strip() if isinstance(point, str) else ""
    if kind == AskKind.MAIN and point == "":
        point = "主问"  # 主问不标追问点，归因列表里也要有个名字
    return {
        "day": day,
        "kind": kind,
        "point": point,
        "verdict": Verdict.normalize(item.get("verdict")),
        "reason": item.get("reason").strip() if isinstance(item.get("reason"), str) else "",
    }


def _on_verdict(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.ACTIVE)
    require_not_paused(question)
    question["attempts"][-1]["verdicts"].append(_verdict_record(data, event.day))


def _on_hint(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.ACTIVE)
    require_not_paused(question)
    note = data.get("note")
    question["attempts"][-1]["hints"].append({
        "day": event.day,
        "level": HintLevel.normalize(data.get("level")),
        "note": note.strip() if isinstance(note, str) else "",
    })


def correction_records(raw: object, question_id: str) -> list[dict[str, Any]]:
    """逐句批改：每条是学员的一句原话、它的判定、批改。至少一条，否则口述对过没有对过无从回看。"""
    if not isinstance(raw, list) or raw == []:
        raise EngineError(Code.BAD_EVENT, "收尾复述至少要带一条逐句批改", question=question_id)
    records: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            raise EngineError(Code.BAD_EVENT, "每条逐句批改必须是一个对象", question=question_id)
        quote = item.get("quote")
        note = item.get("note")
        if not isinstance(quote, str) or quote.strip() == "" or not isinstance(note, str) or note.strip() == "":
            raise EngineError(
                Code.BAD_EVENT, "每条逐句批改要带 quote（学员的原句）和 note（批改）", question=question_id,
            )
        records.append({"quote": quote.strip(), "verdict": Verdict.normalize(item.get("verdict")), "note": note.strip()})
    return records


def _on_recite(state: dict[str, Any], event: Event) -> None:
    """收尾复述。口述原话和逐句批改留在事件里，状态只记每次的轮次与结论。

    ``backfill`` 是给已经闭环的学习追记复述（历史回填）：要指明补到第几次学习，
    不改那次学习的结果。不带它就是闭环之前的正常复述，只能记在正在进行的那次学习上。
    """
    data = event.data
    backfill = data.get("backfill") is True
    question = _question(state, data.get("question"))
    question_id = question["id"]
    answer = data.get("answer")
    if not isinstance(answer, str) or answer.strip() == "":
        raise EngineError(Code.BAD_EVENT, "收尾复述要带 answer（学员口述的原话）", question=question_id)
    verdict = Verdict.normalize(data.get("verdict"))
    passed = _flag(data.get("passed"), "复述是否通过")
    if passed and verdict == Verdict.WRONG:
        raise EngineError(Code.BAD_EVENT, "判成「错误」的复述不能算通过", question=question_id)
    correction_records(data.get("corrections"), question_id)
    if backfill:
        index = data.get("attempt")
        if isinstance(index, bool) or not isinstance(index, int) or not 1 <= index <= len(question["attempts"]):
            raise EngineError(
                Code.BAD_EVENT, "补录收尾复述要带 attempt：补到第几次学习（从 1 起）", question=question_id,
            )
        attempt = question["attempts"][index - 1]
    else:
        require_not_paused(_question_in(state, question_id, QuestionStatus.ACTIVE))
        attempt = question["attempts"][-1]
    recitals = attempt.setdefault("recitals", [])
    recitals.append({
        "day": event.day,
        "seq": event.seq,
        "round": len(recitals) + 1,
        "verdict": verdict,
        "passed": passed,
        "backfill": backfill,
    })


def _on_close(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.ACTIVE)
    require_not_paused(question)
    question_id = question["id"]
    raw_nodes = data.get("nodes")
    if isinstance(raw_nodes, (str, bytes)) or not isinstance(raw_nodes, list) or raw_nodes == []:
        raise EngineError(
            Code.CLOSE_GATE,
            "闭环时至少要绑定一个节点：写成列表，每项是节点标识，或者带标识的对象",
            question=question_id, missing=["节点"],
        )
    nodes: list[Any] = raw_nodes
    for snapshot in nodes:
        if not isinstance(snapshot, dict) or not isinstance(snapshot.get("id"), str):
            raise EngineError(Code.BAD_EVENT, "绑定的节点必须带标识", question=question_id)
    if not is_askable(data.get("next_point")):
        raise EngineError(
            Code.BAD_RETEST_POINT,
            "下一复测点要写成能直接问出口的题：够长，并以问号结尾或带着疑问词",
            question=question_id,
            next_point=data.get("next_point"),
        )
    skeleton_ok = _flag(data.get("skeleton_ok"), "骨架是否通过")
    minutes = data.get("minutes")
    if minutes is not None and (isinstance(minutes, bool) or not isinstance(minutes, int) or minutes < 0):
        raise EngineError(Code.BAD_EVENT, "耗时必须是非负整数（分钟）", question=question_id)
    archive = data.get("archive")
    if archive is not None and not isinstance(archive, str):
        raise EngineError(Code.BAD_EVENT, "归档目录必须是一段文字", question=question_id)
    # 校验都过了才动状态。先把每个节点都准备好：任何一个不合法，题目和图谱都保持原样。
    prepared = [_prepare_bind(state, snapshot, event) for snapshot in nodes]

    attempt = question["attempts"][-1]
    attempt["closed"] = True
    attempt["result"] = attempt_result(attempt, skeleton_ok)
    attempt["skeleton_ok"] = skeleton_ok
    attempt["closed_day"] = event.day
    attempt["closed_seq"] = event.seq
    attempt["minutes"] = minutes
    attempt["archive"] = archive if archive and archive.strip() != "" else None
    attempt["next_point"] = data["next_point"].strip()
    for node_id, node in prepared:
        _apply_bind(state, question, node_id, node)
    question["status"] = QuestionStatus.PENDING
    if question["relearning"]:
        # 重学闭环：阻断解除，连续未通过清零。
        question["relearning"] = False
        question["fail_streak"] = 0


def _on_retest(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.PENDING)
    require_not_paused(question)
    verdicts = data.get("verdicts")
    if verdicts is None:
        verdicts = []
    if not isinstance(verdicts, list):
        raise EngineError(Code.BAD_EVENT, "判定必须是一个列表", question=question["id"])
    done = data.get("done") is True
    defer = data.get("defer") is True
    if defer and (verdicts or done):
        raise EngineError(Code.BAD_EVENT, "顺延不能同时带判定或结束", question=question["id"])

    # 先把判定全部解析、校验完，再动状态：任何一处不合法，题目都保持原样。
    records = [_verdict_record(item, event.day) for item in verdicts]
    mains = [record for record in records if record["kind"] == AskKind.MAIN]
    current = question["retests"][-1] if question["retests"] and not question["retests"][-1]["done"] else None
    if len(mains) > 1 or (mains and current is not None and current["main"] is not None):
        raise EngineError(Code.DUPLICATE, "一次复测只能有一个主问判定", question=question["id"])
    variation = data.get("variation")
    has_variation = isinstance(variation, str) and variation.strip() != ""
    criteria = current.get("criteria_version") if current is not None else data.get("criteria_version")
    new_followups = [record for record in records if record["kind"] == AskKind.FOLLOW_UP]
    followups = (current["followups"] if current is not None else []) + new_followups
    if criteria == RETEST_CHAIN_CRITERIA and not defer:
        if any(not record["point"] for record in new_followups):
            raise EngineError(Code.BAD_EVENT, "新复测的追问必须填写追问点", question=question["id"])
        count = len({record["point"].casefold() for record in followups})
        if count > 3:
            raise EngineError(Code.RETEST_GATE, "一次复测最多登记三个不同的追问点", question=question["id"], followups=count)
    if done:
        main_so_far = mains[0] if mains else (current["main"] if current is not None else None)
        if main_so_far is None:
            raise EngineError(Code.BAD_EVENT, "复测结束前必须有主问判定", question=question["id"])
        will_pass = retest_passed(main_so_far["verdict"], [record["verdict"] for record in followups])
        if will_pass and criteria == RETEST_CHAIN_CRITERIA:
            gaps = []
            if count < 2:
                gaps.append("还需达到两个不同追问点")
            if not has_variation and not (current is not None and current["variation"]):
                gaps.append("还需登记一层追问使用的新场景或变化条件")
            if gaps:
                raise EngineError(
                    Code.RETEST_GATE, "补齐追问链后再结束本轮复测",
                    question=question["id"], gaps=gaps, followups=count,
                )
        # 给了下一复测点就必须合格。通过了就不再复测，可以不给；没通过必须留一个，下次照着问。
        given = data.get("next_point")
        if given is not None and not is_askable(given):
            raise EngineError(
                Code.BAD_RETEST_POINT,
                "下一复测点要写成能直接问出口的题：够长，并以问号结尾或带着疑问词",
                question=question["id"],
                next_point=given,
            )
        if not will_pass and given is None:
            raise EngineError(
                Code.BAD_RETEST_POINT,
                "复测没通过，必须留一个能直接问出口的下一复测点",
                question=question["id"],
            )
    if not defer and not records and not done and not (has_variation and current is not None):
        # 什么都没记的复测事件只会留下一条空壳，下次还会被队列当成「进行中」。
        raise EngineError(
            Code.BAD_EVENT,
            "复测事件至少要带判定、结束或顺延之一",
            question=question["id"],
        )

    if defer:
        if current is not None:
            # 顺延把没做完的复测一并结束。它没有结论：不算未通过，不触发隔离期，
            # 也不算「闭环之后复测过」，所以下一个学习日这道题回到必测。
            current.update(done=True, passed=None, end_day=event.day, end_seq=event.seq)
        note = data.get("note")
        question["deferrals"].append({"day": event.day, "note": note.strip() if isinstance(note, str) else ""})
        return

    if current is None:
        current = {
            "start_day": event.day, "main": None, "followups": [], "done": False, "passed": None,
            "next_point": None, "variation": None, "end_day": None, "end_seq": None,
        }
        if criteria == RETEST_CHAIN_CRITERIA:
            current["criteria_version"] = criteria
        question["retests"].append(current)
    retest = current
    if has_variation:
        retest["variation"] = variation.strip()
    if mains:
        retest["main"] = mains[0]
    retest["followups"].extend(new_followups)
    if not done:
        return
    retest["done"] = True
    retest["passed"] = will_pass
    retest["next_point"] = data["next_point"].strip() if isinstance(data.get("next_point"), str) and is_askable(data["next_point"]) else None
    # 结束的日期和序号：隔离期从这里起算，跨日做完的复测按做完那天算。
    retest["end_day"] = event.day
    retest["end_seq"] = event.seq
    if retest["passed"]:
        question["status"] = QuestionStatus.PASSED
        question["fail_streak"] = 0
        question["passed_day"] = event.day
        return
    question["fail_streak"] += 1
    if question["fail_streak"] >= RELEARN_AFTER:
        question["status"] = QuestionStatus.RELEARN
        question["relearn_day"] = event.day
        question["relearn_seq"] = event.seq
        question["attribution"] = None


def _on_revert(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.PASSED)
    reason = RevertReason.normalize(data.get("reason"))
    note = data.get("note")
    question["status"] = QuestionStatus.PENDING
    question["fail_streak"] = 0
    question["passed_day"] = None
    question["reverts"].append({
        "day": event.day,
        "reason": reason,
        "note": note.strip() if isinstance(note, str) else "",
    })


# replaces: _is_fresh_card
def _fresh_cards(state: dict[str, Any], question: dict[str, Any], card_ids: list[str]) -> list[str]:
    """这些卡里，算得上「本次为重学新建或改写」的。

    两个条件都要满足：
    - 时间：在转需重学那之后才建的，或者那之后动过正面、背面的。只改来源标签不算改写。
    - 归属：挂在这道题上，或者挂在它绑定的节点上。别的题的卡不算这道题的对策。
    """
    since = _seq(question.get("relearn_seq"))
    fresh: list[str] = []
    for card_id in card_ids:
        card = state["cards"].get(card_id)
        if card is None:
            continue
        built = _seq(card.get("created_seq"))
        revised = _seq(card.get("content_revised_seq"))
        attached = card.get("question") == question["id"] or card["node"] in question["nodes"]
        if attached and (built > since or (revised and revised > since)):
            fresh.append(card_id)
    return fresh


def _on_attribution(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question_in(state, data.get("question"), QuestionStatus.RELEARN)
    if question.get("attribution") is not None:
        raise EngineError(
            Code.DUPLICATE,
            f"{question['id']} 在 {question['attribution']['day']} 已经有归因了，不能覆盖",
            question=question["id"],
            day=question["attribution"]["day"],
        )
    analysis = _text(data.get("analysis"), "归因")
    cards = data.get("cards")
    if not isinstance(cards, list) or cards == []:
        raise EngineError(
            Code.ATTRIBUTION_NEEDS_NEW_CARD,
            f"{question['id']} 的归因至少要引用一张本次新建或改写的卡片",
            question=question["id"],
            since=question.get("relearn_day"),
        )
    card_ids = [_text(card_id, "卡片标识") for card_id in cards]
    if not _fresh_cards(state, question, card_ids):
        raise EngineError(
            Code.ATTRIBUTION_NEEDS_NEW_CARD,
            f"{question['id']} 的归因引用的卡片里，没有一张是转需重学之后新建或改写、"
            "并且挂在这道题或它的节点上的",
            question=question["id"],
            cards=card_ids,
            since=question.get("relearn_day"),
            unknown=sorted(set(card_ids) - set(state["cards"])),
        )
    question["attribution"] = {
        "day": event.day,
        "analysis": analysis,
        "cards": card_ids,
        "points": repeated_points(question),
    }


def _on_pass_noncore(state: dict[str, Any], event: Event) -> None:
    data = event.data
    tier = Tier.normalize(data.get("tier"))
    if tier == Tier.CORE:
        raise EngineError(Code.BAD_EVENT, "核心题要走完整闭环，不能按沿途过留痕", question=data.get("question"))
    note = data.get("note")
    question_id = _text(data.get("question"), "题号")
    # 同一道题再次沿途过就覆盖：留痕记的是最近一次。留过痕的题之后可以挂卡。
    state["noncore"][question_id] = {
        "question": question_id,
        "tier": tier,
        "day": event.day,
        "note": note.strip() if isinstance(note, str) else "",
    }


# ── 图谱 ──────────────────────────────────────────────────────────────────


def _node(state: dict[str, Any], value: object) -> dict[str, Any]:
    node_id = _text(value, "节点")
    node = state["nodes"].get(node_id)
    if node is None:
        raise EngineError(Code.NOT_FOUND, f"节点 {node_id} 不存在", node=node_id)
    return node


def _new_node(spec: dict[str, Any], event: Event, origin: str) -> dict[str, Any]:
    sources = spec.get("sources") or []
    if not isinstance(sources, list):
        raise EngineError(Code.BAD_EVENT, "依据来源必须是一个列表", node=spec.get("id"))
    note = spec.get("note")
    section = spec.get("section")
    return {
        "id": _identifier(spec.get("id"), "节点标识"),
        "name": _text(spec.get("name"), "节点名称"),
        "kind": NodeKind.normalize(spec.get("kind", NodeKind.MECHANISM)),
        "domain": _text(spec.get("domain"), "领域"),
        "summary": spec.get("summary").strip() if isinstance(spec.get("summary"), str) else "",
        "sources": [source.strip() for source in sources if isinstance(source, str) and source.strip() != ""],
        "outside_bank": spec.get("outside_bank") is True,
        "note": note.strip() if isinstance(note, str) else None,
        "section": section.strip() if isinstance(section, str) and section.strip() != "" else None,
        "origin": origin,
        "created_day": event.day,
        "questions": [],
        "content": {"evidence": False, "tradeoff": False, "skeleton": False},
        "breakpoints": {},
        "exemptions": [],
        "exemption_reasons": {},
    }


def _on_node_create(state: dict[str, Any], event: Event) -> None:
    spec = event.data.get("node")
    if not isinstance(spec, dict):
        raise EngineError(Code.BAD_EVENT, "节点必须是一个对象")
    node = _new_node(spec, event, origin="graph")
    if node["id"] in state["nodes"]:
        raise EngineError(Code.DUPLICATE, f"节点 {node['id']} 已经存在", node=node["id"])
    state["nodes"][node["id"]] = node


def _prepare_bind(state: dict[str, Any], snapshot: dict[str, Any], event: Event) -> tuple[str, dict[str, Any] | None]:
    """校验一个要绑定的节点。已存在就只返回标识；不存在则把它造好（先不写入状态）。"""
    node_id = _identifier(snapshot.get("id"), "节点标识")
    if node_id in state["nodes"]:
        return node_id, None
    if snapshot.get("name") is None:
        raise EngineError(Code.NOT_FOUND, f"节点 {node_id} 不存在；新节点要带上名称和领域", node=node_id)
    # 带子领域的是从学科地图里来的；其余是闭环时临时建的。
    return node_id, _new_node(snapshot, event, origin="map" if snapshot.get("section") else "adhoc")


def _apply_bind(state: dict[str, Any], question: dict[str, Any], node_id: str, node: dict[str, Any] | None) -> None:
    if node is not None:
        state["nodes"][node_id] = node
    if question["id"] not in state["nodes"][node_id]["questions"]:
        state["nodes"][node_id]["questions"].append(question["id"])
    if node_id not in question["nodes"]:
        question["nodes"].append(node_id)


def _bind(state: dict[str, Any], question: dict[str, Any], snapshot: dict[str, Any], event: Event) -> None:
    node_id, node = _prepare_bind(state, snapshot, event)
    _apply_bind(state, question, node_id, node)


def _on_bind(state: dict[str, Any], event: Event) -> None:
    data = event.data
    question = _question(state, data.get("question"))
    snapshot = data.get("node")
    if not isinstance(snapshot, dict):
        raise EngineError(Code.BAD_EVENT, "节点必须是一个对象", question=question["id"])
    _bind(state, question, snapshot, event)


def _on_node_remove(state: dict[str, Any], event: Event) -> None:
    node = _node(state, event.data.get("node"))
    node_id = node["id"]
    if any(node_id in q.get("nodes", []) for q in state["questions"].values()) or any(
        card.get("node") == node_id for card in state["cards"].values()
    ):
        raise EngineError(Code.BAD_EVENT, "节点仍被题目或卡片引用，不能移除", node=node_id)
    state["edges"] = [e for e in state["edges"] if node_id not in (e["from"], e["to"])]
    del state["nodes"][node_id]


def _on_node_update(state: dict[str, Any], event: Event) -> None:
    data = event.data
    node = _node(state, data.get("node"))
    unknown = sorted(set(data) - {"node", "name", "domain", "summary", "sources", "note", "outside_bank", "content"})
    if unknown:
        # 标识和类型建好之后不能改：改了，边、卡片、题目映射都会跟着断。
        raise EngineError(
            Code.BAD_EVENT,
            f"节点补全不认识这些字段：{', '.join(unknown)}（标识和类型建好后不能改）",
            node=node["id"],
            unknown=unknown,
        )
    # 全部先解析、校验，最后才写入：任何一处不合法，节点都保持原样。
    updates: dict[str, Any] = {}
    for field, label in (("name", "节点名称"), ("domain", "领域")):
        if data.get(field) is not None:
            updates[field] = _text(data.get(field), label)
    for field in ("summary", "note"):
        if field in data:
            value = data.get(field)
            updates[field] = value.strip() if isinstance(value, str) and value.strip() != "" else None
    if data.get("sources") is not None:
        sources = data["sources"]
        if not isinstance(sources, list):
            raise EngineError(Code.BAD_EVENT, "依据来源必须是一个列表", node=node["id"])
        updates["sources"] = [source.strip() for source in sources if isinstance(source, str) and source.strip() != ""]
    if "outside_bank" in data:
        updates["outside_bank"] = _flag(data.get("outside_bank"), "是否题库外补充")
    content = data.get("content")
    content_updates: dict[str, bool] = {}
    if content is not None:
        if not isinstance(content, dict):
            raise EngineError(Code.BAD_EVENT, "内容必须是一个对象", node=node["id"])
        for key, label in (("evidence", "依据"), ("tradeoff", "代价与反面"), ("skeleton", "作答骨架")):
            if key in content:
                content_updates[key] = _flag(content.get(key), label)
    node.update(updates)
    node["content"].update(content_updates)


def _find_edge(state: dict[str, Any], source: str, target: str, edge_type: str) -> dict[str, Any] | None:
    wanted = edge_key(source, target, edge_type)
    return next((edge for edge in state["edges"] if edge_key(edge["from"], edge["to"], edge["type"]) == wanted), None)


def _on_edge_add(state: dict[str, Any], event: Event) -> None:
    data = event.data
    source = _node(state, data.get("from"))
    target = _node(state, data.get("to"))
    edge_type = EdgeType.normalize(data.get("type"))
    if source["id"] == target["id"]:
        raise EngineError(Code.BAD_EDGE, "一条边的两端不能是同一个节点", node=source["id"])
    if edge_type == EdgeType.SAME_IDEA and target["kind"] != NodeKind.IDEA:
        raise EngineError(Code.BAD_EDGE, "「同一思想」必须指向思想节点", target=target["id"])
    if _find_edge(state, source["id"], target["id"], edge_type) is not None:
        raise EngineError(
            Code.DUPLICATE,
            f"{source['id']} 与 {target['id']} 之间已经有一条「{edge_type}」",
            **{"from": source["id"], "to": target["id"], "type": edge_type},
        )
    note = data.get("note")
    state["edges"].append({
        "from": source["id"],
        "to": target["id"],
        "type": edge_type,
        "note": note.strip() if isinstance(note, str) else "",
        "day": event.day,
    })


def _on_edge_remove(state: dict[str, Any], event: Event) -> None:
    data = event.data
    edge_type = EdgeType.normalize(data.get("type"))
    edge = _find_edge(state, _text(data.get("from"), "起点"), _text(data.get("to"), "终点"), edge_type)
    if edge is None:
        raise EngineError(Code.NOT_FOUND, "要删的边不存在", **{"from": data.get("from"), "to": data.get("to"), "type": edge_type})
    state["edges"].remove(edge)


def _on_breakpoint_add(state: dict[str, Any], event: Event) -> None:
    data = event.data
    node = _node(state, data.get("node"))
    breakpoint_id = _identifier(data.get("id"), "断点标识")
    if breakpoint_id in node["breakpoints"]:
        raise EngineError(Code.DUPLICATE, f"节点 {node['id']} 上已经有这个断点", node=node["id"], id=breakpoint_id)
    note = data.get("note")
    node["breakpoints"][breakpoint_id] = {"note": note.strip() if isinstance(note, str) else "", "day": event.day}


def _on_breakpoint_clear(state: dict[str, Any], event: Event) -> None:
    data = event.data
    node = _node(state, data.get("node"))
    breakpoint_id = _identifier(data.get("id"), "断点标识")
    if breakpoint_id not in node["breakpoints"]:
        raise EngineError(Code.NOT_FOUND, f"节点 {node['id']} 上没有这个断点", node=node["id"], id=breakpoint_id)
    del node["breakpoints"][breakpoint_id]


def _on_exempt(state: dict[str, Any], event: Event) -> None:
    data = event.data
    node = _node(state, data.get("node"))
    edge_type = EdgeType.normalize(data.get("type"))
    if edge_type not in RELATION_QUAD:
        raise EngineError(Code.BAD_EVENT, "只有四类关系可以豁免", node=node["id"], type=edge_type)
    reason = _text(data.get("reason"), "豁免理由")
    if edge_type not in node["exemptions"]:
        node["exemptions"].append(edge_type)
    # 理由和日期记下来：四项校验放行时要说得清是学员为什么确认这类关系不适用。
    node["exemption_reasons"][edge_type] = {"reason": reason, "day": event.day}


# ── 卡片 ──────────────────────────────────────────────────────────────────


def _on_card_add(state: dict[str, Any], event: Event) -> None:
    data = event.data
    spec = data.get("card")
    if not isinstance(spec, dict):
        raise EngineError(Code.BAD_EVENT, "卡片必须是一个对象")
    card_id = _identifier(spec.get("id"), "卡片标识", limit=MAX_CARD_ID_LENGTH)
    if card_id in state["cards"]:
        raise EngineError(Code.DUPLICATE, f"卡片 {card_id} 已经存在", card=card_id)
    node = _node(state, spec.get("node"))
    source = CardSource.normalize(spec.get("source"))
    question_id = data.get("question")
    if isinstance(question_id, str) and question_id.strip() == "":
        question_id = None
    if question_id is not None:
        question_id = _any_question(state, question_id)[0]
    state["cards"][card_id] = {
        "id": card_id,
        "node": node["id"],
        "source": source,
        "front": _text(spec.get("front"), "卡片正面"),
        "back": _text(spec.get("back"), "卡片背面"),
        "question": question_id,
        "created_day": event.day,
        "created_seq": event.seq,
        "revised_day": None,
        "revisions": 0,
        "content_revised_day": None,
        "content_revised_seq": None,
    }


def _on_card_revise(state: dict[str, Any], event: Event) -> None:
    data = event.data
    card_id = _text(data.get("id"), "卡片标识")
    card = state["cards"].get(card_id)
    if card is None:
        raise EngineError(Code.NOT_FOUND, f"卡片 {card_id} 不存在", card=card_id)
    # 全部先解析、校验，最后才写入：任何一处不合法，卡片都保持原样。
    updates: dict[str, Any] = {}
    for field, label in (("front", "卡片正面"), ("back", "卡片背面")):
        if field in data:
            updates[field] = _text(data.get(field), label)
    source = CardSource.normalize(data["source"]) if data.get("source") is not None else None
    if not updates and source is None:
        raise EngineError(Code.BAD_EVENT, "改卡至少要改正面、背面或来源之一", card=card_id)
    card.update(updates)
    if source is not None:
        card["source"] = source
    card["revised_day"] = event.day
    card["revisions"] += 1
    if updates:
        # 动了正面或背面才算内容上的改写。只改来源标签不算：归因里「本次改写的卡」看的是这个。
        card["content_revised_day"] = event.day
        card["content_revised_seq"] = event.seq


def _on_wrap_up(state: dict[str, Any], event: Event) -> None:
    """收尾：只记一笔，没有门槛。"""
    note = event.data.get("note")
    state["wrap_ups"].append({"day": event.day, "note": note.strip() if isinstance(note, str) else ""})


# ── 学科地图 ──────────────────────────────────────────────────────────────
# 地图的内容和审定状态都随事件走：初始化带领域，提交草稿带内容，提案的加与撤各是一条事件，
# 确认变更引用已登记的提案。重放完，状态里就有完整的地图；map.json 只是它的一份导出。
# 变更提案待确认期间不动已确认的内容，所以不阻断学习；学员确认变更，就是对受影响子领域的重新确认。


def _section_in(state: dict[str, Any], value: object, *statuses: str) -> dict[str, Any]:
    section_id = _identifier(value, "子领域标识", code=Code.MAP_FLOW)
    section = state["sections"].get(section_id)
    if section is None:
        raise EngineError(Code.NOT_FOUND, f"子领域 {section_id} 还没有提交过草稿", section=section_id)
    if section["status"] not in statuses:
        raise EngineError(
            Code.MAP_FLOW,
            f"子领域 {section_id} 现在是「{section['status']}」，只有「{'」「'.join(statuses)}」时才能这么做",
            section=section_id,
            status=section["status"],
            expected=list(statuses),
        )
    return section


def _require_map(state: dict[str, Any]) -> None:
    if not state["map_domains"]:
        raise EngineError(Code.MAP_FLOW, "学科地图还没有初始化，先从题库的领域生成骨架")


def _on_map_initialize(state: dict[str, Any], event: Event) -> None:
    """用题库的领域建地图的骨架。重复初始化只补上新出现的领域，已有的不动。"""
    domains = event.data.get("domains")
    if not isinstance(domains, list) or domains == []:
        raise EngineError(Code.BAD_EVENT, "地图初始化要带上题库的领域列表")
    seen: dict[str, str] = {}
    for domain in domains:
        if not isinstance(domain, dict):
            raise EngineError(Code.BAD_EVENT, "领域必须是一个对象")
        seen[_identifier(domain.get("id"), "领域标识", code=Code.MAP_INVALID)] = _text(domain.get("name"), "领域名称")
    merged = {domain["id"]: dict(domain) for domain in state["map_domains"]}
    for domain_id, name in seen.items():
        merged.setdefault(domain_id, {"id": domain_id, "name": name})
    if len(merged) != len(state["map_domains"]):
        state["map_domains"] = list(merged.values())
        state["map_revision"] += 1


def _new_section(section_id: str, day: str) -> dict[str, Any]:
    return {
        "id": section_id,
        "name": "",
        "domain": None,
        "status": SectionStatus.DRAFT,
        "since_day": day,
        "report": None,
        "reviews": [],
        "confirmed_day": None,
        "reopenings": 0,
        "changes": 0,
        "change_log": [],
        "core_questions": [],
        "nodes": [],
        "question_map": {},
        "dependencies": [],
    }


def _sync_map(state: dict[str, Any], new_map: dict[str, Any], *, sections: bool = True) -> None:
    """把 curriculum 的纯函数算出的新地图写回状态。只在这些函数成功返回之后调用。"""
    if sections:
        for section_id, content in new_map["sections"].items():
            state["sections"].setdefault(section_id, _new_section(section_id, state["wrap_ups"][-1]["day"] if state["wrap_ups"] else "")).update(copy.deepcopy(content))
    state["proposals"] = copy.deepcopy(new_map["proposals"])
    state["map_revision"] = new_map["revision"]


def _on_map_submit(state: dict[str, Any], event: Event) -> None:
    """提交一个子领域的草稿。第一次提交创建它；之后重新提交，回到「草稿」重走审定。

    草稿的结构不合规就整条拒绝（``MAP_INVALID``）；内容不完整不拦，缺口留给机器校验去报。
    """
    data = event.data
    _require_map(state)
    section_id = _identifier(data.get("section"), "子领域标识", code=Code.MAP_INVALID)
    section = state["sections"].get(section_id)
    if section is not None and section["status"] == SectionStatus.CONFIRMED:
        raise EngineError(
            Code.MAP_FLOW,
            f"子领域 {section_id} 已确认，要改内容请走变更提案",
            section=section_id,
            status=section["status"],
        )
    draft = data.get("draft")
    domain = draft.get("domain") if isinstance(draft, dict) else None
    if section is not None and domain != section["domain"]:
        raise EngineError(Code.BAD_EVENT, "子领域不能换领域", section=section_id)
    new_map = curriculum.put_section(curriculum.map_of(state), section_id, draft)
    # 结构校验和归属校验都过了，才动状态。
    if section is None:
        state["sections"][section_id] = section = _new_section(section_id, event.day)
    else:
        section.update(status=SectionStatus.DRAFT, since_day=event.day, report=None, reviews=[])
        section["reopenings"] += 1
    _sync_map(state, new_map)


def _on_map_discussed(state: dict[str, Any], event: Event) -> None:
    section = _section_in(state, event.data.get("section"), SectionStatus.DRAFT)
    section["status"] = SectionStatus.DISCUSSED
    section["since_day"] = event.day


def _on_map_reviewed(state: dict[str, Any], event: Event) -> None:
    data = event.data
    section = _section_in(state, data.get("section"), SectionStatus.DISCUSSED)
    items = data.get("items") or []
    if not isinstance(items, list):
        raise EngineError(Code.BAD_EVENT, "复核项必须是一个列表", section=section["id"])
    report = _text(data.get("report"), "复核报告")
    reviews: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, dict):
            raise EngineError(Code.BAD_EVENT, "复核项必须是一个对象", section=section["id"])
        item_id = _identifier(item.get("id"), "复核项标识")
        if item_id in seen:
            raise EngineError(Code.DUPLICATE, f"复核项 {item_id} 重复", section=section["id"], id=item_id)
        seen.add(item_id)
        reviews.append({"id": item_id, "text": _text(item.get("text"), "复核项内容"), "decision": None, "decided_day": None})
    section.update(status=SectionStatus.REVIEWED, since_day=event.day, report=report, reviews=reviews)


def _on_map_confirmed(state: dict[str, Any], event: Event) -> None:
    data = event.data
    section = _section_in(state, data.get("section"), SectionStatus.REVIEWED)
    decisions = data.get("decisions") or {}
    if not isinstance(decisions, dict):
        raise EngineError(Code.BAD_EVENT, "决定必须是一个对象", section=section["id"])
    normalized = {_identifier(key, "复核项标识"): ReviewDecision.normalize(value) for key, value in decisions.items()}
    known = {review["id"] for review in section["reviews"]}
    unknown = sorted(set(normalized) - known)
    if unknown:
        raise EngineError(Code.BAD_EVENT, f"决定里有不存在的复核项：{', '.join(unknown)}", section=section["id"], unknown=unknown)
    missing = [review["id"] for review in section["reviews"] if review["id"] not in normalized]
    if missing:
        raise EngineError(
            Code.MAP_FLOW,
            f"复核提出的每一项都要处理，还差：{', '.join(missing)}",
            section=section["id"],
            missing=missing,
        )
    for review in section["reviews"]:
        review["decision"] = normalized[review["id"]]
        review["decided_day"] = event.day
    section.update(status=SectionStatus.CONFIRMED, since_day=event.day, confirmed_day=event.day)


def _on_map_propose(state: dict[str, Any], event: Event) -> None:
    """登记一条待确认的变更提案。只针对已确认的子领域：还没确认的，直接重新提交草稿就行。"""
    _require_map(state)
    proposal = event.data.get("proposal")
    section_id = proposal.get("section") if isinstance(proposal, dict) else None
    section_id = section_id.strip() if isinstance(section_id, str) else ""
    section = state["sections"].get(section_id)
    if section is None:
        raise EngineError(Code.NOT_FOUND, f"子领域 {section_id or '?'} 还没有提交过草稿", section=section_id)
    if section["status"] != SectionStatus.CONFIRMED:
        raise EngineError(
            Code.MAP_FLOW,
            f"子领域 {section_id} 还没确认，要改内容直接重新提交草稿，不用变更提案",
            section=section_id,
            status=section["status"],
        )
    _sync_map(state, curriculum.add_proposal(curriculum.map_of(state), proposal), sections=False)


def _on_map_change_confirmed(state: dict[str, Any], event: Event) -> None:
    """学员确认了一条变更提案：改动并入地图，提案移除。子领域保持「已确认」：确认变更就是重新确认。

    改动的内容来自之前登记的提案事件，这条事件只引用它的标识。并入后结构不合规就整条拒绝。
    """
    data = event.data
    _require_map(state)
    section = _section_in(state, data.get("section"), SectionStatus.CONFIRMED)
    proposal_id = _identifier(data.get("proposal"), "变更提案标识", code=Code.MAP_INVALID)
    summary = _text(data.get("summary"), "变更摘要")
    new_map, proposal = curriculum.apply_proposal(curriculum.map_of(state), proposal_id)
    if proposal["section"] != section["id"] or proposal["summary"] != summary:
        raise EngineError(
            Code.BAD_EVENT,
            f"变更提案 {proposal_id} 的子领域或摘要与登记的不一致",
            section=section["id"],
            proposal=proposal_id,
        )
    section["changes"] += 1
    section["change_log"].append({"id": proposal_id, "summary": summary, "day": event.day})
    _sync_map(state, new_map)


def _on_map_drop_proposal(state: dict[str, Any], event: Event) -> None:
    _require_map(state)
    proposal_id = _identifier(event.data.get("proposal"), "变更提案标识", code=Code.MAP_INVALID)
    _sync_map(state, curriculum.drop_proposal(curriculum.map_of(state), proposal_id), sections=False)


_HANDLERS = {
    EventType.QUESTION_BEGIN: _on_begin,
    EventType.QUESTION_VERDICT: _on_verdict,
    EventType.QUESTION_HINT: _on_hint,
    EventType.QUESTION_CLOSE: _on_close,
    EventType.QUESTION_RETEST: _on_retest,
    EventType.QUESTION_RECITE: _on_recite,
    EventType.QUESTION_PAUSE: _on_pause,
    EventType.QUESTION_RESUME: _on_resume,
    EventType.QUESTION_REVERT: _on_revert,
    EventType.QUESTION_ATTRIBUTION: _on_attribution,
    EventType.QUESTION_PASS_NONCORE: _on_pass_noncore,
    EventType.GRAPH_NODE_CREATE: _on_node_create,
    EventType.GRAPH_NODE_REMOVE: _on_node_remove,
    EventType.GRAPH_BIND: _on_bind,
    EventType.GRAPH_NODE_UPDATE: _on_node_update,
    EventType.GRAPH_EDGE_ADD: _on_edge_add,
    EventType.GRAPH_EDGE_REMOVE: _on_edge_remove,
    EventType.GRAPH_BREAKPOINT_ADD: _on_breakpoint_add,
    EventType.GRAPH_BREAKPOINT_CLEAR: _on_breakpoint_clear,
    EventType.GRAPH_EXEMPT: _on_exempt,
    EventType.CARD_ADD: _on_card_add,
    EventType.CARD_REVISE: _on_card_revise,
    EventType.MAP_INITIALIZE: _on_map_initialize,
    EventType.MAP_SUBMIT: _on_map_submit,
    EventType.MAP_DISCUSSED: _on_map_discussed,
    EventType.MAP_REVIEWED: _on_map_reviewed,
    EventType.MAP_CONFIRMED: _on_map_confirmed,
    EventType.MAP_CHANGE_CONFIRMED: _on_map_change_confirmed,
    EventType.MAP_PROPOSE: _on_map_propose,
    EventType.MAP_DROP_PROPOSAL: _on_map_drop_proposal,
    EventType.SESSION_WRAP_UP: _on_wrap_up,
}
