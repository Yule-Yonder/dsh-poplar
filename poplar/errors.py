"""引擎的错误。所有模块都用这一个类型。"""

from __future__ import annotations

from enum import StrEnum
from typing import Any

__all__ = ["Code", "EngineError"]


class Code(StrEnum):
    """错误码。给程序和模型看的稳定标识，口径以主文档为准。"""

    BAD_EVENT = "BAD_EVENT"  # 事件的字段缺失或类型不对
    VOCAB = "VOCAB"  # 值不在受控词表里
    NOT_FOUND = "NOT_FOUND"  # 题目、节点、卡片、边不存在
    DUPLICATE = "DUPLICATE"  # 重复的节点、边、卡片、主问判定
    INVALID_STATE = "INVALID_STATE"  # 状态机不允许的转移
    TASK_PAUSED = "TASK_PAUSED"  # 暂存的任务需要先明确恢复
    TASK_IN_PROGRESS = "TASK_IN_PROGRESS"  # 有其他未暂存的学习任务
    BAD_CHECKPOINT = "BAD_CHECKPOINT"  # 续接位置不合规
    BAD_EDGE = "BAD_EDGE"  # 边不合规
    BAD_RETEST_POINT = "BAD_RETEST_POINT"  # 下一复测点没有写成能问出口的题
    RETEST_GATE = "RETEST_GATE"  # 追问链复测缺少通过所需的记录
    RELEARN_NEEDS_ATTRIBUTION = "RELEARN_NEEDS_ATTRIBUTION"  # 需重学的题重新开始前没有归因
    RELEARN_BLOCKS_DOMAIN = "RELEARN_BLOCKS_DOMAIN"  # 同领域有题正在重学
    ATTRIBUTION_NEEDS_NEW_CARD = "ATTRIBUTION_NEEDS_NEW_CARD"  # 归因没有引用本次新建或改写的卡
    RETEST_TOO_EARLY = "RETEST_TOO_EARLY"  # 未通过后要隔一个学习日再测
    CLOSE_GATE = "CLOSE_GATE"  # 闭环门槛不满足
    GATE_MAP = "GATE_MAP"  # 学科地图不完整
    GATE_GRAPH = "GATE_GRAPH"  # 已学节点没过四项校验
    CARD_BUDGET = "CARD_BUDGET"  # 卡片预算或停发阈值
    MAP_INVALID = "MAP_INVALID"  # 学科地图没过机器校验
    MAP_FLOW = "MAP_FLOW"  # 子领域审定状态流转不合法
    JOURNAL = "JOURNAL"  # 事件日志被动过


class EngineError(Exception):
    """引擎拒绝一次操作。

    ``code`` 给程序看，``message`` 给人看，``details`` 给模型去补缺口：
    被门禁或校验拒绝时，缺口清单放在这里，命令行原样带出去。
    """

    def __init__(self, code: str, message: str, **details: Any) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details

    def as_dict(self) -> dict[str, Any]:
        error: dict[str, Any] = {"code": self.code, "message": self.message}
        if self.details:
            error["details"] = self.details
        return error

    def __str__(self) -> str:
        if not self.details:
            return self.message
        shown = ", ".join(f"{key}={value!r}" for key, value in self.details.items())
        return f"{self.message}（{shown}）"
