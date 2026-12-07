"""vocab 模块测试：词表取值、归一、拒绝词表外的值。"""

import enum
import json

import pytest

from poplar import vocab
from poplar.vocab import (
    AttemptResult,
    EdgeType,
    EventType,
    HintLevel,
    QuestionStatus,
    RELATION_QUAD,
    SectionStatus,
    Tier,
    Vocab,
    VocabError,
    Verdict,
)


def test_values_match_the_design_document() -> None:
    """取值以主文档「受控词表」一节为准，改词表必须先改文档。"""
    assert Verdict.values() == ("正确", "部分正确", "错误")
    assert AttemptResult.values() == ("独立回答", "提示后回答", "未掌握")
    assert HintLevel.values() == ("概念性", "策略性", "程序性", "直讲")
    assert QuestionStatus.values() == ("未学", "进行中", "待复测", "已通过", "需重学")
    assert vocab.NodeStatus.values() == ("待学", "已学", "需重学", "已通过")
    assert EdgeType.values() == ("因果", "对比", "换条件", "项目落点", "同一思想")
    assert vocab.CardSource.values() == ("误区", "提示后答出", "骨架必说")
    assert vocab.RevertReason.values() == ("模拟面试", "费曼", "复测")
    assert vocab.MapDependency.values() == ("前置",)
    assert SectionStatus.values() == ("草稿", "已讨论", "已复核", "已确认")
    assert Tier.values() == ("核心", "普通", "自查")
    assert vocab.NodeKind.values() == ("机制", "思想")
    assert vocab.AskKind.values() == ("主问", "追问")
    assert vocab.ReviewDecision.values() == ("采纳", "否决")
    assert RELATION_QUAD == ("因果", "对比", "换条件", "项目落点")


def test_event_types_cover_the_five_groups() -> None:
    """主文档列的事件分五组，每组的事件都在，且都有中文名。"""
    types = EventType.values()
    for expected in (
        "question.begin", "question.verdict", "question.hint", "question.close",
        "question.retest", "question.revert", "question.attribution", "question.pass_noncore",
        "question.pause", "question.resume",
        # 收尾复述带着口述原话与逐句批改；补录原话给已有的判定补上当时问了什么、怎么答的
        "question.recite", "question.annotate",
        # 笔记本上的个人标注：打标记、隐藏、改文字，不改学习状态
        "notebook.mark", "notebook.hide", "notebook.revise",
        "graph.node_create", "graph.node_remove", "graph.bind", "graph.node_update", "graph.edge_add", "graph.edge_remove",
        "graph.breakpoint_add", "graph.breakpoint_clear", "graph.exempt",
        # 地图的内容随事件走，所以比主文档多三条：初始化、提案、撤回提案
        "map.initialize", "map.submit", "map.discussed", "map.reviewed", "map.confirmed",
        "map.change_confirmed", "map.propose", "map.drop_proposal",
        "card.add", "card.revise",
        "session.wrap_up", "ui.validate", "srs.grade",
    ):
        assert expected in types
        assert vocab.event_label(expected) not in ("", expected)
    assert len(types) == len(set(types)) == 37


def test_values_are_plain_strings_in_json() -> None:
    """枚举成员落盘就是中文字符串，可以直接进工具参数和状态文件。"""
    assert json.dumps(Verdict.CORRECT, ensure_ascii=False) == '"正确"'
    assert Verdict.PARTIAL == "部分正确"
    assert isinstance(Verdict.WRONG, str)
    assert isinstance(Verdict.WRONG, enum.Enum)


def test_normalize_strips_whitespace() -> None:
    assert Verdict.normalize("  正确 \n") == "正确"
    assert Verdict.checked(" 部分正确 ") is Verdict.PARTIAL


def test_normalize_rejects_unknown_values_with_the_allowed_list() -> None:
    with pytest.raises(VocabError) as caught:
        Verdict.normalize("对")
    error = caught.value
    assert error.vocab == "Verdict"
    assert error.raw == "对"
    assert error.allowed == ("正确", "部分正确", "错误")
    assert "可取：正确 / 部分正确 / 错误" in str(error)
    with pytest.raises(VocabError):
        QuestionStatus.normalize("已掌握")
    with pytest.raises(VocabError):
        Tier.normalize(1)
    with pytest.raises(VocabError):
        HintLevel.normalize(None)


def test_no_fuzzy_matching() -> None:
    """新写入的值必须是规范值本身：大小写、标点、修饰词都不替调用方猜。"""
    assert Verdict.is_valid("正确。") is False
    assert Verdict.is_valid("基本正确") is False
    assert Tier.is_valid("核心题") is False
    assert Verdict.is_valid("正确") is True


def test_legacy_spellings_are_separate_from_writing() -> None:
    """旧写法只给迁移脚本用：新写入不认它们，``from_legacy`` 才认。"""
    assert vocab.from_legacy(QuestionStatus, "已闭环") == "待复测"
    assert vocab.from_legacy(QuestionStatus, "待回测") == "待复测"
    assert vocab.from_legacy(QuestionStatus, "复测通过") == "已通过"
    assert vocab.from_legacy(QuestionStatus, " 未通过 ") == "待复测"
    assert vocab.from_legacy(vocab.NodeStatus, "进行中") == "已学"
    assert vocab.from_legacy(AttemptResult, "引导推导") == "提示后回答"
    assert vocab.from_legacy(QuestionStatus, "引导推导（出题时无思路）") is None
    assert vocab.from_legacy(QuestionStatus, None) is None
    with pytest.raises(VocabError):
        QuestionStatus.normalize("已闭环")
    with pytest.raises(VocabError):
        QuestionStatus.normalize("待回测")


def test_every_legacy_target_is_a_real_value() -> None:
    """旧写法表里的规范值必须都是词表里的值，否则迁移会写出词表外的状态。"""
    for vocab_name, mapping in vocab.LEGACY.items():
        enum = getattr(vocab, vocab_name)
        for old, canonical in mapping.items():
            assert old not in enum.values()
            assert canonical in enum.values()
            assert enum.normalize(canonical) == canonical


def test_section_status_only_moves_forward() -> None:
    assert SectionStatus.next("草稿") == "已讨论"
    assert SectionStatus.next("已讨论") == "已复核"
    assert SectionStatus.next("已复核") == "已确认"
    with pytest.raises(ValueError):
        SectionStatus.next("已确认")


def test_unknown_event_label_is_returned_as_is() -> None:
    assert vocab.event_label("something.else") == "something.else"
    assert vocab.event_label(EventType.QUESTION_CLOSE) == "闭环"
