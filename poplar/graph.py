"""已学节点的四项校验：开新题之前的第二道门禁。

四项（主文档「体系校验与门禁」）：

1. 连通：至少连着一个已有节点，不允许孤立。
2. 关系类型：因果、对比、换条件、项目落点各至少有一条。学员确认某类关系对这个节点
   不适用（比如项目里没用到），记为豁免，不算缺口。
3. 内容：依据有官方文档或源码出处、代价与反面、作答骨架都齐全。
4. 断点清零：之前记下的断点都已处理。

只针对已学节点（已学、需重学、已通过）。待学节点不检查。这个模块只读状态，不写。
"""

from __future__ import annotations

from typing import Any

from .state import learned_node_ids
from .vocab import RELATION_QUAD

__all__ = ["CONTENT_ITEMS", "ITEMS", "check_all", "check_node"]

ITEMS: tuple[str, ...] = ("连通", "关系", "内容", "断点")

#: 内容齐全的三个标志和它们的中文名。
CONTENT_ITEMS: tuple[tuple[str, str], ...] = (
    ("evidence", "依据（官方文档或源码出处）"),
    ("tradeoff", "代价与反面"),
    ("skeleton", "作答骨架"),
)

HOW_TO_FIX = {
    "连通": "派子代理上网探索这个机制和哪些节点有关、是什么关系、依据出处，交回候选清单；"
            "连接由学员问答确认后，用 study_edge 写入。",
    "关系": "缺的关系由学员确认：适用的用 study_edge 加上；确认不适用的，用 study_breakpoint 的豁免动作记下。",
    "内容": "用 study_node 的补全动作，把缺的小节写进笔记并标记齐全。",
    "断点": "逐条处理断点，处理完用 study_breakpoint 清掉。",
}


def _edges_of(state: dict[str, Any], node_id: str) -> list[dict[str, Any]]:
    return [edge for edge in state["edges"] if edge["from"] == node_id or edge["to"] == node_id]


def check_node(state: dict[str, Any], node_id: str) -> list[dict[str, Any]]:
    """一个节点的缺口列表。空列表表示四项都过。

    每条缺口带 ``node``、``item``、``missing``、``how_to_fix``，原样进工具结果的 ``details``。
    """
    node = state["nodes"][node_id]
    gaps: list[dict[str, Any]] = []
    edges = _edges_of(state, node_id)

    if not edges:
        gaps.append({"node": node_id, "item": "连通", "missing": ["至少一条连接"], "how_to_fix": HOW_TO_FIX["连通"]})

    linked_types = {edge["type"] for edge in edges}
    missing_relations = [
        relation for relation in RELATION_QUAD
        if relation not in linked_types and relation not in node["exemptions"]
    ]
    if missing_relations:
        gaps.append({
            "node": node_id,
            "item": "关系",
            "missing": [f"{relation}：还没有" for relation in missing_relations],
            "how_to_fix": HOW_TO_FIX["关系"],
        })

    missing_content = [label for key, label in CONTENT_ITEMS if not node["content"][key]]
    if missing_content:
        gaps.append({
            "node": node_id,
            "item": "内容",
            "missing": [f"{label}：未齐全" for label in missing_content],
            "how_to_fix": HOW_TO_FIX["内容"],
        })

    if node["breakpoints"]:
        gaps.append({
            "node": node_id,
            "item": "断点",
            "missing": [f"{breakpoint_id}：{record['note'] or '未写说明'}" for breakpoint_id, record in node["breakpoints"].items()],
            "how_to_fix": HOW_TO_FIX["断点"],
        })
    return gaps


def check_all(state: dict[str, Any]) -> dict[str, Any]:
    """全部已学节点的四项校验。

    返回 ``ok``、``gaps``（全部缺口）、``failed``（有缺口的节点）、``checked``（检查了多少个）。
    """
    gaps: list[dict[str, Any]] = []
    failed: list[str] = []
    checked = 0
    for node_id in learned_node_ids(state):
        checked += 1
        node_gaps = check_node(state, node_id)
        if node_gaps:
            failed.append(node_id)
            gaps.extend(node_gaps)
    return {"ok": not gaps, "gaps": gaps, "failed": failed, "checked": checked}
