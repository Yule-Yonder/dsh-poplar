"""复测队列：今天该复测哪些题。

规则来自主文档「引擎规则」与口径 6：

- 进行中：上一次复测没做完的题，接着做，排最前。
- 必测：最近一次闭环之后还没有复测过的核心题（首次闭环与重学闭环都算）；顺延过来的题；
  通过之后被打回来的题。
- 旧题：闭环之后复测过、没通过、并且已经过了隔离期的题。最久没测的优先，最多带 2 道。
- 总数超过 4 道时顺延尾部旧题，并提示少开 1 道新题。进行中和必测的不顺延。
- 隔离期：一次复测未通过之后，跳过下一个学习日再测。按学习日算，不按自然日。
- 显式顺延的题当天不再列出，下一个学习日回到必测。

「闭环之后有没有复测过」按事件序号比较，不按日期：同一天先闭环再复测也分得清先后。

学习日来自状态里的 ``days``（事件日期与打卡日期的并集）。这个模块只读状态，不写。
"""

from __future__ import annotations

from typing import Any

from .state import retest_end_day as end_day
from .state import task_is_paused
from .vocab import QuestionStatus

__all__ = [
    "MAX_OLD",
    "MAX_TOTAL",
    "RETEST_GAP_DAYS",
    "build",
    "cooldown_blocker",
    "elapsed_learning_days",
    "last_learning_day",
]

#: 旧题最多带几道。
MAX_OLD = 2
#: 队列总数上限，超了就顺延尾部旧题。
MAX_TOTAL = 4
#: 复测未通过之后要跳过几个学习日。
RETEST_GAP_DAYS = 1


def last_learning_day(days: list[str], today: str) -> str | None:
    """今天之前的最后一个学习日。今天本身就是学习日也不算。"""
    earlier = [day for day in days if day < today]
    return max(earlier) if earlier else None


def elapsed_learning_days(days: list[str], since: str, today: str) -> int:
    """``since`` 之后到了第几个学习日，今天算在内。

    ``since`` 当天是 0；下一个学习日是 1；再下一个是 2。今天还没打卡、也没有事件时，
    今天即将成为学习日，所以也算进去。
    """
    if today <= since:
        return 0
    passed = sum(1 for day in days if since < day < today)
    return passed + 1


def _seq(value: Any) -> int:
    """事件序号。旧事件没记序号时当作 0。"""
    return value if isinstance(value, int) and not isinstance(value, bool) else 0


def _finished_retests(question: dict[str, Any]) -> list[dict[str, Any]]:
    """有结论的复测：做完了，并且判了通过或未通过。被顺延打断的那次没有结论，不算。"""
    return [retest for retest in question["retests"] if retest["done"] and retest["passed"] is not None]


def _closed_day(question: dict[str, Any]) -> str | None:
    closed = [attempt.get("closed_day") for attempt in question["attempts"] if attempt.get("closed")]
    return closed[-1] if closed else None


def _closed_seq(question: dict[str, Any]) -> int:
    closed = [_seq(attempt.get("closed_seq")) for attempt in question["attempts"] if attempt.get("closed")]
    return closed[-1] if closed else 0


def _retested_after_close(question: dict[str, Any]) -> tuple[bool, str | None]:
    """最近一次闭环之后复测过没有。返回（有没有，最近一次结束的日期）。"""
    finished = _finished_retests(question)
    if not finished:
        return False, None
    latest = finished[-1]
    return _seq(latest.get("end_seq")) > _closed_seq(question), end_day(latest)


def cooldown_blocker(state: dict[str, Any], question: dict[str, Any], today: str) -> str | None:
    """这道题今天能不能进队列。能就返回 ``None``；不能就返回原因。

    只有两种情况要等：复测未通过之后隔一个学习日；被打回来之后等到下一个学习日。
    上一次复测没做完的题不用等，接着做就行。
    """
    days = state["days"]
    finished = _finished_retests(question)
    if question["retests"] and not question["retests"][-1]["done"]:
        return None
    reverted = question["reverts"][-1] if question["reverts"] else None
    if reverted is not None and (not finished or end_day(finished[-1]) <= reverted["day"]):
        if elapsed_learning_days(days, reverted["day"], today) < 1:
            return f"{reverted['day']} 才被打回来，下一个学习日再测"
        return None
    # 只有最近一次闭环之后的未通过才触发隔离期。重学等于重新学了一遍，
    # 重学之前那几次失败的隔离期不再约束它：闭环之后，下一个学习日照常进必测。
    if finished and finished[-1]["passed"] is False and _seq(finished[-1].get("end_seq")) > _closed_seq(question):
        since = end_day(finished[-1])
        if elapsed_learning_days(days, since, today) <= RETEST_GAP_DAYS:
            return f"{since} 复测未通过，跳过下一个学习日再测"
    return None


def _points(question: dict[str, Any]) -> list[str]:
    """复测时可以照着问的题：最近一次闭环留的，和上一次复测留的。"""
    points: list[str] = []
    if question["attempts"]:
        point = question["attempts"][-1].get("next_point")
        if point:
            points.append(point)
    for retest in reversed(question["retests"]):
        if retest.get("next_point"):
            points.append(retest["next_point"])
            break
    return list(dict.fromkeys(points))


def _item(question: dict[str, Any], kind: str, why: str, last: str | None) -> dict[str, Any]:
    return {
        "question": question["id"],
        "tier": question["tier"],
        "domain": question["domain"],
        "kind": kind,
        "why": why,
        "last": last,
        "streak": question["fail_streak"],
        "points": _points(question),
    }


def _classify(state: dict[str, Any], question: dict[str, Any], today: str) -> tuple[str, str] | None:
    """给一道过了隔离期的待复测题定性。返回（类别，原因），或者 ``None`` 表示今天不列。"""
    deferral = question["deferrals"][-1]["day"] if question["deferrals"] else None
    reverted = question["reverts"][-1] if question["reverts"] else None

    if question["retests"] and not question["retests"][-1]["done"]:
        return "进行中", f"{question['retests'][-1]['start_day']} 的复测还没做完"
    retested, last_finished = _retested_after_close(question)
    if deferral is not None and not retested:
        if deferral >= today:
            return None  # 今天已经顺延过了。
        return "必测", f"{deferral} 顺延过来"
    if reverted is not None and (last_finished is None or last_finished <= reverted["day"]):
        return "必测", f"{reverted['day']} 因{reverted['reason']}被打回来"
    if not retested:
        return "必测", f"{_closed_day(question)} 闭环之后还没有复测过"
    return "旧题", f"{last_finished} 复测未通过"


def build(
    state: dict[str, Any],
    today: str,
    *,
    max_old: int = MAX_OLD,
    max_total: int = MAX_TOTAL,
) -> dict[str, Any]:
    """今天的复测队列。

    返回 ``queue``（进行中、必测、旧题，按这个顺序）、``deferred``（因总数超限被顺延的旧题）、
    ``capped``（因超出旧题上限没排上的旧题）、``fewer_new``（要少开几道新题）、
    ``blocked``（今天还不能测的题和原因）、``postponed``（已主动顺延、等待下个学习日的题）。
    """
    days = state["days"]
    ongoing: list[dict[str, Any]] = []
    required: list[dict[str, Any]] = []
    old: list[tuple[str, str, dict[str, Any]]] = []
    blocked: list[dict[str, Any]] = []
    postponed: list[dict[str, Any]] = []

    for question in state["questions"].values():
        if question["status"] != QuestionStatus.PENDING or task_is_paused(question):
            continue
        blocker = cooldown_blocker(state, question, today)
        if blocker is not None:
            blocked.append({
                "question": question["id"],
                "tier": question["tier"],
                "domain": question["domain"],
                "why": blocker,
                "last": _closed_day(question),
            })
            continue
        verdict = _classify(state, question, today)
        if verdict is None:
            postponed.append(_item(question, "已顺延", "已顺延到下一个学习日", _closed_day(question)))
            continue
        kind, why = verdict
        retested, last_finished = _retested_after_close(question)
        last = last_finished if retested else _closed_day(question)
        item = _item(question, kind, why, last)
        if kind == "进行中":
            ongoing.append(item)
        elif kind == "必测":
            required.append(item)
        else:
            old.append((last or "", question["id"], item))

    old.sort(key=lambda entry: (entry[0], entry[1]))
    chosen = [entry[2] for entry in old[:max_old]]
    capped = [entry[2] for entry in old[max_old:]]
    overflow = max(0, len(ongoing) + len(required) + len(chosen) - max_total)
    keep = max(0, len(chosen) - overflow)
    trimmed = chosen[:keep]
    deferred = chosen[keep:]
    fewer_new = 1 if overflow else 0

    required.sort(key=lambda item: (item["last"] or "", item["question"]))
    queue = ongoing + required + trimmed
    return {
        "today": today,
        "last_day": last_learning_day(days, today),
        "queue": queue,
        "deferred": deferred,
        "capped": capped,
        "fewer_new": fewer_new,
        "blocked": blocked,
        "postponed": postponed,
        "total": len(queue),
    }
