"""两道门禁与闭环门槛。本库的检查结果由调用方传入，引擎只认通过与否。

门禁只挡新题（主文档「体系校验与门禁」）：复测、刷卡、补体系照常进行。

- 全局门禁：学科地图完整。
- 每次开新题前：全部已学节点通过四项校验。

闭环门槛（主文档「引擎规则」），任一项不满足，闭环被拒绝并列出缺项：

- history 回顾七项必含小节齐全。
- 画板审计与闪卡检查零违规。
- 卡片数在预算内。
- 至少绑定一个节点。
- 下一复测点已写成能问出口的题。
- 这次学习至少做过一次收尾复述；骨架过没过与最后一次复述的结论一致。

「作答骨架非空」归在 history 的「90 秒答法」小节里，由适配层读回顾文件时一并检查。

收尾复述的门槛只在闭环的时候把关，重放时不查：门槛加上之前闭环的题，日志里没有复述也是合法的。
"""

from __future__ import annotations

from typing import Any

from . import cards
from .state import is_askable

__all__ = ["LOCAL_CHECKS", "HISTORY_ITEMS", "begin_gaps", "close_gaps", "history_name", "recital_gap"]

#: 适配层必须跑的三项本库检查，结果交给闭环门槛。
LOCAL_CHECKS: tuple[tuple[str, str], ...] = (
    ("history", "history 回顾"),
    ("canvas", "画板审计"),
    ("cards", "闪卡检查"),
)

#: history 回顾的七项必含小节：键、规范名、适配层匹配标题时用的关键词。
#: 学习库里现有回顾的标题互不相同，规范名要到修订协议时才统一，所以先按关键词宽松匹配。
HISTORY_ITEMS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("conclusion", "一句话结论", ("结论",)),
    ("explanation", "完整讲解", ("讲解", "机制详解", "结构总览", "引导过程", "详解")),
    ("pitfalls", "本次误区", ("误区", "混淆")),
    ("skeleton", "90 秒答法", ("答法", "骨架", "怎么答")),
    ("followup_chain", "追问链问题清单", ("追问",)),
    ("retest_log", "复测记录表", ("复测",)),
    ("canvas_index", "画板版本索引", ("画板", "画布")),
)


def history_name(key: str) -> str:
    for item_key, name, _ in HISTORY_ITEMS:
        if item_key == key:
            return name
    return key


def begin_gaps(*, map_summary: dict[str, Any], graph_check: dict[str, Any]) -> list[dict[str, Any]]:
    """两道门禁的缺口清单。空列表表示可以开新题。

    地图的每条缺口原样带出来：属于哪条规则、哪个子领域、怎么补，都留给调用方和模型。
    体系缺口原样带上四项校验的结果。
    """
    gaps: list[dict[str, Any]] = []
    if map_summary.get("complete") is not True:
        found = [gap for gap in map_summary.get("gaps", []) if isinstance(gap, dict)]
        if found:
            for gap in found:
                entry: dict[str, Any] = {"gate": "学科地图", "missing": list(gap.get("missing", []))}
                for key in ("rule", "section", "how_to_fix"):
                    if gap.get(key) is not None:
                        entry[key] = gap[key]
                gaps.append(entry)
        else:
            # 不完整却没有列出缺口：不能当成没有缺口放行。
            gaps.append({
                "gate": "学科地图",
                "missing": ["学科地图不完整，但没有列出具体的缺口"],
                "how_to_fix": "先对学科地图做一次机器校验，看缺口在哪，再逐个子领域补齐。",
            })
    if graph_check.get("ok") is not True:
        gaps.append({
            "gate": "知识体系",
            "missing": [f"{item['node']}：{item['item']}（{'；'.join(item['missing'])}）" for item in graph_check.get("gaps", [])],
            "gaps": graph_check.get("gaps", []),
            "how_to_fix": "已学节点有缺口。先派子代理上网探索，交回候选清单；连接由学员问答确认后写入。补完再开新题。",
        })
    return gaps


def _check_passed(result: Any) -> tuple[bool, list[str]]:
    """一项本库检查算不算过。``ok`` 明确为 true、没有缺项、违规数为 0，三者都满足才算过。

    ``ok`` 写了 true 却带着缺项或违规数，是自相矛盾的结果，不算过。
    """
    if not isinstance(result, dict):
        return False, ["没有做这项检查，或检查没有通过"]
    missing = result.get("missing")
    listed = [str(item) for item in missing] if isinstance(missing, list) and missing else []
    if result.get("ok") is not True:
        return False, listed or ["没有做这项检查，或检查没有通过"]
    if listed:
        return False, listed
    violations = result.get("violations")
    if violations is not None:
        if isinstance(violations, bool) or not isinstance(violations, int) or violations < 0:
            return False, [f"违规数的取值不对：{violations!r}"]
        if violations > 0:
            return False, [f"还有 {violations} 处违规"]
    return True, []


def recital_gap(question: dict[str, Any], skeleton_ok: bool | None = None) -> dict[str, Any] | None:
    """收尾复述这一项门槛的缺项，没有缺项返回 ``None``。

    ``skeleton_ok`` 是这次闭环要记的「骨架过没过」。给了就对照最后一次收尾复述的结论，两边不一致算缺项：
    骨架过没过不再由调用方自己说，以复述的结论为准。
    """
    attempts = question.get("attempts") or []
    recitals = attempts[-1].get("recitals") if attempts else None
    if not recitals:
        return {
            "item": "收尾复述",
            "missing": ["闭环之前学员至少做一次收尾复述：口述 90 秒作答骨架，用 study_recite 登记原话与逐句批改"],
        }
    last = recitals[-1]["passed"]
    if skeleton_ok is not None and last is not (skeleton_ok is True):
        return {
            "item": "收尾复述",
            "missing": [
                f"skeleton_ok 要与最后一次收尾复述的结论一致：那一次复述{'通过' if last else '没通过'}，"
                "skeleton_ok 应为 " + ("true" if last else "false"),
            ],
        }
    return None


def close_gaps(
    *,
    state: dict[str, Any],
    question: dict[str, Any],
    nodes: list[Any],
    next_point: object,
    checks: dict[str, Any],
    skeleton_ok: bool | None = None,
) -> list[dict[str, Any]]:
    """闭环门槛的缺项清单。空列表表示可以闭环。

    ``checks`` 是调用方传入的本库检查结果，形如
    ``{"history": {"ok": false, "missing": ["一句话结论"]}, "canvas": {"ok": true}, "cards": {"ok": true}}``。
    缺了哪一项、哪一项没有明确通过、或者结果自相矛盾，都算不过。

    ``skeleton_ok`` 见 ``recital_gap``。
    """
    gaps: list[dict[str, Any]] = []
    for key, label in LOCAL_CHECKS:
        passed, why = _check_passed(checks.get(key) if isinstance(checks, dict) else None)
        if not passed:
            gaps.append({"item": label, "missing": why})
    card_gap = cards.close_budget_gap(state, question)
    if card_gap is not None:
        gaps.append(card_gap)
    if not nodes:
        gaps.append({"item": "节点", "missing": ["至少要绑定一个机制节点"]})
    if not is_askable(next_point):
        gaps.append({"item": "下一复测点", "missing": ["要写成能直接问出口的题：够长，并以问号结尾或带着疑问词"]})
    found = recital_gap(question, skeleton_ok)
    if found is not None:
        gaps.append(found)
    return gaps
