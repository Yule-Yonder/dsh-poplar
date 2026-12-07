"""受控词表：所有状态、判定、类型只能取这里面的值。

三条规则：

- 词表外的值一律拒绝写入：``normalize`` 认不出输入就抛 ``VocabError``，只去掉首尾空白，不做模糊匹配。
- 旧写法只在迁移历史数据时用，单独放在 ``LEGACY`` 里，由 ``from_legacy`` 归一；新写入不认它们。
- 规范值就是中文显示名，所以不另设显示名表。枚举成员的 ``value`` 是中文，
  ``json.dumps`` 出来就是它，可以直接进工具参数和状态文件。

词表取值以主文档「受控词表」一节为准。事件类型、题目层级、节点类型这几张
主文档没有列成表，但规则里用到了，一并收在这里。
"""

from __future__ import annotations

from collections.abc import Iterable
from enum import StrEnum
from typing import Self

__all__ = [
    "AttemptResult",
    "AskKind",
    "CardSource",
    "EdgeType",
    "EventType",
    "HintLevel",
    "LEGACY",
    "MapDependency",
    "NodeKind",
    "NodeStatus",
    "QuestionStatus",
    "RevertReason",
    "ReviewDecision",
    "SectionStatus",
    "Tier",
    "Vocab",
    "VocabError",
    "Verdict",
    "RELATION_QUAD",
    "event_label",
    "from_legacy",
]


class VocabError(ValueError):
    """输入不在词表里。``allowed`` 是合法取值，方便原样带给调用方。"""

    def __init__(self, vocab: str, raw: object, allowed: Iterable[str]) -> None:
        self.vocab = vocab
        self.raw = raw
        self.allowed = tuple(allowed)
        shown = raw if isinstance(raw, str) else repr(raw)
        super().__init__(f"{vocab} 不在词表里：{shown!r}。可取：{' / '.join(self.allowed)}")


class Vocab(StrEnum):
    """所有词表的公共底座。"""

    @classmethod
    def values(cls) -> tuple[str, ...]:
        """全部规范取值，按声明顺序。也是给人和模型看的列表。"""
        return tuple(member.value for member in cls)

    @classmethod
    def normalize(cls, raw: object) -> str:
        """把一个输入归一成规范值。认不出来抛 ``VocabError``。

        只去掉首尾空白。不做模糊匹配，也不认旧写法：新写入的值必须是规范值本身，
        旧写法只在迁移历史数据时由 ``from_legacy`` 处理。
        """
        if not isinstance(raw, str):
            raise VocabError(cls.__name__, raw, cls.values())
        key = raw.strip()
        if key not in cls.values():
            raise VocabError(cls.__name__, raw, cls.values())
        return key

    @classmethod
    def checked(cls, raw: object) -> Self:
        """归一并转成枚举成员。"""
        return cls(cls.normalize(raw))

    @classmethod
    def is_valid(cls, raw: object) -> bool:
        try:
            cls.normalize(raw)
        except VocabError:
            return False
        return True


class Verdict(Vocab):
    """单次判定。"""

    CORRECT = "正确"
    PARTIAL = "部分正确"
    WRONG = "错误"


class AttemptResult(Vocab):
    """一道题一次学习的试答结果。"""

    INDEPENDENT = "独立回答"
    WITH_HINTS = "提示后回答"
    FAILED = "未掌握"


class HintLevel(Vocab):
    """提示层级，由浅到深。"""

    CONCEPTUAL = "概念性"
    STRATEGIC = "策略性"
    PROCEDURAL = "程序性"
    DIRECT = "直讲"


class QuestionStatus(Vocab):
    """题目状态。由事件推导，不单独存。"""

    UNLEARNED = "未学"
    ACTIVE = "进行中"
    PENDING = "待复测"
    PASSED = "已通过"
    RELEARN = "需重学"


class NodeStatus(Vocab):
    """节点状态。由绑定的题目派生。"""

    TODO = "待学"
    LEARNED = "已学"
    RELEARN = "需重学"
    PASSED = "已通过"


class EdgeType(Vocab):
    """连接类型。"""

    CAUSE = "因果"
    CONTRAST = "对比"
    CONDITION = "换条件"
    PROJECT = "项目落点"
    SAME_IDEA = "同一思想"


class CardSource(Vocab):
    """卡片来源。"""

    PITFALL = "误区"
    AFTER_HINT = "提示后答出"
    SKELETON = "骨架必说"


class RevertReason(Vocab):
    """已通过的题被打回待复测的原因。"""

    MOCK_INTERVIEW = "模拟面试"
    FEYNMAN = "费曼"
    RETEST = "复测"


class SrsRating(Vocab):
    """闪卡复习的四档评分。

    文字与本机 Obsidian 复习插件的按钮一致（它 data.json 里的 flashcardEasyText 等四项），
    简单/记得/较难/Again。算法的移植在学习库的适配层，引擎只按这个词表留痕。
    """

    EASY = "简单"
    GOOD = "记得"
    HARD = "较难"
    AGAIN = "Again"


class MapDependency(Vocab):
    """学科地图里机制之间的依赖类型。"""

    PREREQ = "前置"


class SectionStatus(Vocab):
    """子领域的审定状态，只能往前走：草稿 → 已讨论 → 已复核 → 已确认。"""

    DRAFT = "草稿"
    DISCUSSED = "已讨论"
    REVIEWED = "已复核"
    CONFIRMED = "已确认"

    @classmethod
    def next(cls, current: str) -> str:
        """下一个状态。已是「已确认」就没有下一个了，抛 ``ValueError``。"""
        order = cls.values()
        position = order.index(current.strip())
        if position == len(order) - 1:
            raise ValueError("子领域已经是「已确认」，没有下一个状态")
        return order[position + 1]


class ReviewDecision(Vocab):
    """复核提出的每一项，学员确认时的处理决定。"""

    ACCEPTED = "采纳"
    REJECTED = "否决"


class Tier(Vocab):
    """题目层级。"""

    CORE = "核心"
    NORMAL = "普通"
    SELF_CHECK = "自查"


class NodeKind(Vocab):
    """节点类型。机制节点是主体；思想节点放跨领域通用的思想（背压、幂等这类）。"""

    MECHANISM = "机制"
    IDEA = "思想"


class AskKind(Vocab):
    """一次判定针对的是主问还是追问。"""

    MAIN = "主问"
    FOLLOW_UP = "追问"


class EventType(Vocab):
    """事件类型。值是稳定的短码，给人看的名字用 ``event_label`` 取。"""

    # 题目
    QUESTION_BEGIN = "question.begin"
    QUESTION_VERDICT = "question.verdict"
    QUESTION_HINT = "question.hint"
    QUESTION_CLOSE = "question.close"
    QUESTION_RETEST = "question.retest"
    QUESTION_PAUSE = "question.pause"
    QUESTION_RESUME = "question.resume"
    QUESTION_REVERT = "question.revert"
    QUESTION_ATTRIBUTION = "question.attribution"
    QUESTION_PASS_NONCORE = "question.pass_noncore"
    # 收尾复述带着口述原话与逐句批改，闭环之前至少要有一次。
    # 补录原话不改状态：给某条判定补上当时问了什么、学员怎么答的，历史回填和事后补记都用它。
    QUESTION_RECITE = "question.recite"
    QUESTION_ANNOTATE = "question.annotate"
    # 笔记本上的个人标注：学员在界面给学习记录打的标记、隐藏和文字修订。
    # 和补录原话一样不改状态、不算学习活动，读的时候并进它指的那条记录。
    NOTEBOOK_MARK = "notebook.mark"
    NOTEBOOK_HIDE = "notebook.hide"
    NOTEBOOK_REVISE = "notebook.revise"
    # 图谱
    GRAPH_NODE_CREATE = "graph.node_create"
    GRAPH_NODE_REMOVE = "graph.node_remove"
    GRAPH_BIND = "graph.bind"
    GRAPH_NODE_UPDATE = "graph.node_update"
    GRAPH_EDGE_ADD = "graph.edge_add"
    GRAPH_EDGE_REMOVE = "graph.edge_remove"
    GRAPH_BREAKPOINT_ADD = "graph.breakpoint_add"
    GRAPH_BREAKPOINT_CLEAR = "graph.breakpoint_clear"
    GRAPH_EXEMPT = "graph.exempt"
    # 学科地图。内容随事件走：初始化带领域，提交草稿带内容，确认变更带改动，提案的加与撤也各是一条。
    MAP_INITIALIZE = "map.initialize"
    MAP_SUBMIT = "map.submit"
    MAP_DISCUSSED = "map.discussed"
    MAP_REVIEWED = "map.reviewed"
    MAP_CONFIRMED = "map.confirmed"
    MAP_CHANGE_CONFIRMED = "map.change_confirmed"
    MAP_PROPOSE = "map.propose"
    MAP_DROP_PROPOSAL = "map.drop_proposal"
    # 卡片
    CARD_ADD = "card.add"
    CARD_REVISE = "card.revise"
    # 其他
    SESSION_WRAP_UP = "session.wrap_up"
    UI_VALIDATE = "ui.validate"
    SRS_GRADE = "srs.grade"


_EVENT_LABELS = {
    EventType.QUESTION_BEGIN: "开始",
    EventType.QUESTION_VERDICT: "判定",
    EventType.QUESTION_HINT: "提示",
    EventType.QUESTION_CLOSE: "闭环",
    EventType.QUESTION_RETEST: "复测",
    EventType.QUESTION_PAUSE: "暂存",
    EventType.QUESTION_RESUME: "恢复",
    EventType.QUESTION_REVERT: "回退",
    EventType.QUESTION_ATTRIBUTION: "归因",
    EventType.QUESTION_PASS_NONCORE: "非核心题留痕",
    EventType.QUESTION_RECITE: "收尾复述",
    EventType.QUESTION_ANNOTATE: "补录原话",
    EventType.NOTEBOOK_MARK: "笔记本标记",
    EventType.NOTEBOOK_HIDE: "笔记本隐藏",
    EventType.NOTEBOOK_REVISE: "笔记本修订",
    EventType.GRAPH_NODE_CREATE: "建节点",
    EventType.GRAPH_NODE_REMOVE: "移除节点",
    EventType.GRAPH_BIND: "绑题",
    EventType.GRAPH_NODE_UPDATE: "补全",
    EventType.GRAPH_EDGE_ADD: "加边",
    EventType.GRAPH_EDGE_REMOVE: "删边",
    EventType.GRAPH_BREAKPOINT_ADD: "记断点",
    EventType.GRAPH_BREAKPOINT_CLEAR: "清断点",
    EventType.GRAPH_EXEMPT: "关系豁免",
    EventType.MAP_INITIALIZE: "地图初始化",
    EventType.MAP_SUBMIT: "地图提交",
    EventType.MAP_DISCUSSED: "子领域已讨论",
    EventType.MAP_REVIEWED: "子领域已复核",
    EventType.MAP_CONFIRMED: "子领域已确认",
    EventType.MAP_CHANGE_CONFIRMED: "地图变更确认",
    EventType.MAP_PROPOSE: "变更提案",
    EventType.MAP_DROP_PROPOSAL: "撤回变更提案",
    EventType.CARD_ADD: "卡片新增",
    EventType.CARD_REVISE: "卡片改写",
    EventType.SESSION_WRAP_UP: "收尾",
    EventType.UI_VALIDATE: "界面校验",
    EventType.SRS_GRADE: "复习评分",
}


#: 已知的旧写法到规范值，出自 2026-11-28 对学习库的核对（见 java-study 的
#: ``02-现有实现与数据基线.md``）。只给迁移脚本用，新写入不认它们。
#: 带括号说明的自由文本（如「引导推导（出题时无思路…）」）由迁移脚本逐条处理。
LEGACY: dict[str, dict[str, str]] = {
    QuestionStatus.__name__: {
        "未闭环": QuestionStatus.UNLEARNED,
        "已闭环": QuestionStatus.PENDING,
        "待回测": QuestionStatus.PENDING,
        "未通过": QuestionStatus.PENDING,  # 复测未通过，仍在待复测
        "未过关": QuestionStatus.PENDING,
        "复测通过": QuestionStatus.PASSED,
    },
    NodeStatus.__name__: {
        "进行中": NodeStatus.LEARNED,
        "已闭环": NodeStatus.LEARNED,
        "未通过": NodeStatus.LEARNED,
        "复测通过": NodeStatus.PASSED,
    },
    AttemptResult.__name__: {
        "独立": AttemptResult.INDEPENDENT,
        "引导推导": AttemptResult.WITH_HINTS,
    },
    HintLevel.__name__: {
        "完整答案": HintLevel.DIRECT,
    },
}


def from_legacy(enum: type[Vocab], raw: object) -> str | None:
    """把旧写法归一成规范值；认不出来返回 ``None``。只给迁移脚本用。

    规范值原样放行：迁移时遇到的数据新旧写法混着来，调用方不用先判断是不是规范值。
    """
    if not isinstance(raw, str):
        return None
    key = raw.strip()
    if key in enum.values():
        return key
    return LEGACY.get(enum.__name__, {}).get(key)


def event_label(event_type: str) -> str:
    """事件类型的中文名。认不出的事件类型原样返回。"""
    try:
        return _EVENT_LABELS[EventType(event_type)]
    except ValueError:
        return event_type


#: 已学节点必须各自至少有一条的四类关系。「同一思想」不在其中。
RELATION_QUAD: tuple[str, ...] = (
    EdgeType.CAUSE.value,
    EdgeType.CONTRAST.value,
    EdgeType.CONDITION.value,
    EdgeType.PROJECT.value,
)
