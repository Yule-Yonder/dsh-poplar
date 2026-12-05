"""卡片登记与预算。只管数据，不写笔记；把卡写进笔记是适配层的事。

预算来自主文档「引擎规则」与口径 4：

- 核心题 8—12 张、普通题 1—2 张、自查题 0 张。加卡时只查上限；闭环时上下限都查。
- 全天新卡不超过 20 张。
- 到期卡超过 60 张，当天停发新卡。到期数由调用方传入：引擎不读复习插件的调度数据。
- 改写已有的卡不算新卡。
"""

from __future__ import annotations

from typing import Any

from .errors import Code, EngineError
from .state import new_card_id
from .vocab import CardSource, Tier, VocabError

__all__ = ["BUDGET", "DAILY_NEW_LIMIT", "DUE_PILEUP", "budget_report", "card_data", "cards_of", "check_add", "close_budget_gap", "new_cards_on"]

#: 每种层级一道题的卡片数区间。
BUDGET: dict[str, tuple[int, int]] = {
    Tier.CORE: (8, 12),
    Tier.NORMAL: (1, 2),
    Tier.SELF_CHECK: (0, 0),
}

#: 全天新卡上限。
DAILY_NEW_LIMIT = 20
#: 到期卡超过这个数，当天停发新卡。
DUE_PILEUP = 60


def cards_of(state: dict[str, Any], question_id: str) -> list[dict[str, Any]]:
    return [card for card in state["cards"].values() if card["question"] == question_id]


def new_cards_on(state: dict[str, Any], day: str) -> int:
    return sum(1 for card in state["cards"].values() if card["created_day"] == day)


def budget_report(state: dict[str, Any], question: dict[str, Any]) -> dict[str, Any]:
    """一道题的卡片数与它的预算区间。"""
    low, high = BUDGET[Tier.normalize(question["tier"])]
    count = len(cards_of(state, question["id"]))
    return {"question": question["id"], "tier": question["tier"], "count": count, "min": low, "max": high, "ok": low <= count <= high}


def close_budget_gap(state: dict[str, Any], question: dict[str, Any]) -> dict[str, Any] | None:
    """闭环门槛用：题目卡片数不在预算内时返回缺口，在预算内返回 ``None``。"""
    report = budget_report(state, question)
    if report["ok"]:
        return None
    direction = "还差" if report["count"] < report["min"] else "已超"
    target = report["min"] if report["count"] < report["min"] else report["max"]
    return {
        "item": "卡片数",
        "missing": [f"{question['id']} 现有 {report['count']} 张，预算 {report['min']}—{report['max']} 张，{direction} {abs(target - report['count'])} 张"],
    }


def check_add(
    state: dict[str, Any],
    *,
    node_id: str,
    tier: object | None,
    today: str,
    due_count: int | None,
    question_id: str | None = None,
) -> str:
    """加一张卡之前的把关。通过就返回新卡的标识，不通过抛 ``CARD_BUDGET``。

    ``tier`` 是这道题的层级；``None`` 表示这张卡不挂在哪道题上，只受全天上限约束。
    ``due_count`` 是今天到期的卡数；传 ``None`` 表示调用方不知道（复习模块没开），
    这时不查停发阈值。
    """
    if due_count is not None and (isinstance(due_count, bool) or not isinstance(due_count, int) or due_count < 0):
        raise EngineError(Code.BAD_EVENT, "到期卡数必须是非负整数，不知道就传 null", due_count=due_count)
    if tier is None:
        level, low, high, count = None, 0, 0, 0
    else:
        level = Tier.normalize(tier)
        low, high = BUDGET[level]
        count = len(cards_of(state, question_id)) if question_id else 0
        if high == 0:
            raise EngineError(
                Code.CARD_BUDGET,
                f"{level}题不出卡",
                question=question_id, tier=level, budget=[low, high],
            )
        if count >= high:
            raise EngineError(
                Code.CARD_BUDGET,
                f"{question_id} 已有 {count} 张卡，到预算上限 {high} 张了",
                question=question_id, tier=level, budget=[low, high], count=count,
            )
    fresh = new_cards_on(state, today)
    if fresh >= DAILY_NEW_LIMIT:
        raise EngineError(
            Code.CARD_BUDGET,
            f"{today} 已新增 {fresh} 张卡，到全天上限 {DAILY_NEW_LIMIT} 张了",
            day=today, limit=DAILY_NEW_LIMIT,
        )
    if due_count is not None and due_count > DUE_PILEUP:
        raise EngineError(
            Code.CARD_BUDGET,
            f"今天到期 {due_count} 张卡，超过 {DUE_PILEUP} 张，当天停发新卡，先复习",
            due=due_count, threshold=DUE_PILEUP,
        )
    return new_card_id(state, node_id)


def card_data(state: dict[str, Any], card: dict[str, Any]) -> dict[str, Any]:
    """校验一张卡的登记内容，返回事件里的 ``card`` 字段。"""
    try:
        source = CardSource.normalize(card.get("source"))
    except VocabError as error:
        raise EngineError(Code.VOCAB, str(error), vocab=error.vocab, allowed=error.allowed) from error
    for field, label in (("front", "卡片正面"), ("back", "卡片背面")):
        value = card.get(field)
        if not isinstance(value, str) or value.strip() == "":
            raise EngineError(Code.BAD_EVENT, f"{label}不能为空", field=field)
    return {"source": source, "front": card["front"].strip(), "back": card["back"].strip()}
