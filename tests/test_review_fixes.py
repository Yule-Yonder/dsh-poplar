"""2026-11-28 全面审查的回归测试：状态机与复测队列这一层。

每条测试对应主文档第八节「2026-11-28 全面审查」清单里的一项，docstring 里写了编号。
引擎层（Engine）的回归测试在 test_review_engine.py。
"""

from __future__ import annotations

import copy

import pytest

from poplar import state as state_module
from poplar.errors import EngineError
from poplar.events import Event
from poplar.queue import build, cooldown_blocker
from poplar.state import is_askable, node_status, replay, step
from poplar.vocab import EventType as E
from poplar.vocab import HintLevel, QuestionStatus, SectionStatus, from_legacy
from support import ASKABLE, Script, d, replayed

STORAGE = "存储与消息"
ROW = "InnoDB行格式"
OTHER = "聚簇索引与二级索引"


def raw(seq: int, event_type: str, day: str | None = None, **data) -> Event:
    day = day if day is not None else d(0)
    return Event(seq=seq, at=f"{day}T10:00:00+08:00", day=day, type=event_type, data=data)


def refused(state, event, code: str) -> EngineError:
    """在状态的副本上应用一条事件：必须被拒，错误码对得上，原状态不变。"""
    with pytest.raises(EngineError) as caught:
        step(copy.deepcopy(state), event)
    assert caught.value.code == code, caught.value.details
    return caught.value


def pending(question: str = "DB-06", *, domain: str = STORAGE, nodes=(ROW,)) -> Script:
    """一道题从开始到闭环。节点 ``nodes`` 里的第一个要事先建好。"""
    script = Script()
    script.node(nodes[0], d(0))
    script.begin(question, d(0), domain=domain)
    script.close(question, d(0), nodes=[{"id": node_id} for node_id in nodes])
    return script


def relearning(question: str = "DB-06") -> Script:
    """一道题三败转需重学。状态机这一层不查隔次，所以三次失败可以连着记。"""
    script = pending(question)
    for day in (1, 2, 3):
        script.fail(question, d(day))
    return script


# ── 节点状态与复测（清单 13、14、17）─────────────────────────────────────────


def test_node_stays_learned_while_its_question_is_relearning() -> None:
    """清单 13：重学进行中的题之前闭环过，节点仍是已学，照样在四项校验的范围内。"""
    script = relearning()
    script.card(ROW, f"{ROW}-9", d(3), question=None)  # 转需重学之后补的卡
    script.add(E.QUESTION_ATTRIBUTION, d(3), question="DB-06", analysis="记录头没记住", cards=[f"{ROW}-9"])
    script.begin("DB-06", d(4))
    state = replayed(script.events)
    assert state["questions"]["DB-06"]["status"] == QuestionStatus.ACTIVE
    assert node_status(state, ROW) == "已学"


def test_defer_ends_an_ongoing_retest_and_the_question_returns_as_required() -> None:
    """清单 14：进行中的复测被顺延时一并结束。它没有结论，下一个学习日这道题回到必测。"""
    script = pending()
    script.retest("DB-06", d(1), main="部分正确", done=False)  # 记了主问，没做完
    assert build(replayed(script.events), d(1))["queue"][0]["kind"] == "进行中"
    script.add(E.QUESTION_RETEST, d(1), question="DB-06", defer=True, note="今天没时间")
    state = replayed(script.events)
    ended = state["questions"]["DB-06"]["retests"][-1]
    assert (ended["done"], ended["passed"], ended["end_day"]) == (True, None, d(1))
    assert build(state, d(1))["queue"] == []  # 今天已经顺延过了
    tomorrow = replayed(script.events, checkin_days=[d(2)])
    assert cooldown_blocker(tomorrow, tomorrow["questions"]["DB-06"], d(2)) is None  # 没有结论，不算未通过
    assert build(tomorrow, d(2))["queue"][0]["kind"] == "必测"


def test_retest_event_that_records_nothing_is_refused() -> None:
    """清单 14：什么都没记的复测事件不留空壳记录。"""
    script = pending()
    state = replayed(script.events)
    refused(state, raw(99, "question.retest", d(1), question="DB-06"), "BAD_EVENT")
    refused(state, raw(99, "question.retest", d(1), question="DB-06", variation="换个场景"), "BAD_EVENT")
    # 进行中的复测可以只补变化条件
    script.retest("DB-06", d(1), main="部分正确", done=False, variation=None)
    step(replayed(script.events), raw(9, "question.retest", d(1), question="DB-06", variation="换个场景"))


def test_defer_cannot_carry_verdicts_or_completion() -> None:
    script = pending()
    state = replayed(script.events)
    refused(state, raw(99, "question.retest", d(1), question="DB-06", defer=True, done=True), "BAD_EVENT")


def test_cooldown_counts_from_the_day_the_retest_ended() -> None:
    """清单 17：复测跨日做完，隔离期从做完那天起算，不是从第一条判定的日期。"""
    script = pending()
    script.retest("DB-06", d(1), main="部分正确", done=False)  # 第一天记了主问
    script.add(E.SESSION_WRAP_UP, d(2))
    script.add(E.QUESTION_RETEST, d(3), question="DB-06", done=True, next_point=ASKABLE)  # 第三天做完，未通过

    def blocker(today: str, *checkins: str) -> str | None:
        state = replayed(script.events, checkin_days=checkins)
        return cooldown_blocker(state, state["questions"]["DB-06"], today)

    assert blocker(d(3)) is not None  # 做完当天不测
    assert blocker(d(4), d(4)) is not None  # 下一个学习日仍不测
    assert blocker(d(5), d(4), d(5)) is None  # 隔过去了一个学习日


def test_question_closed_again_after_relearn_is_required_not_old() -> None:
    """清单 17：重学闭环之后的题按必测处理，不受旧题的 2 道上限约束，也不被重学前的失败挡住。"""
    script = relearning()
    script.card(ROW, f"{ROW}-9", d(3), question=None)
    script.add(E.QUESTION_ATTRIBUTION, d(3), question="DB-06", analysis="记录头没记住", cards=[f"{ROW}-9"])
    script.begin("DB-06", d(4))
    script.close("DB-06", d(4))
    for today in (d(4), d(5)):
        state = replayed(script.events, checkin_days=[today])
        item = build(state, today)["queue"][0]
        assert (item["question"], item["kind"]) == ("DB-06", "必测")


def test_learning_after_wrap_up_marks_the_wrap_up_as_reopened() -> None:
    """清单 17：收尾之后又继续学，当天的收尾记录标记为已被接续。"""
    script = pending()
    script.add(E.SESSION_WRAP_UP, d(1), note="今天到这里")
    script.add(E.QUESTION_RETEST, d(1), question="DB-06", defer=True)
    assert replayed(script.events)["wrap_ups"][-1]["reopened"] is True
    script.add(E.SESSION_WRAP_UP, d(2))
    assert replayed(script.events)["wrap_ups"][-1].get("reopened") is None  # 新的一天的收尾不受影响


# ── 归因（清单 15）──────────────────────────────────────────────────────────


def attribution(cards: list[str]):
    return raw(900, "question.attribution", d(9), question="DB-06", analysis="记录头没记住", cards=cards)


def test_attribution_counts_only_cards_rewritten_in_content_after_relearn() -> None:
    """清单 15：只改卡的来源标签不算改写；动了正面或背面才算。"""
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(0))
    script.close("DB-06", d(0))
    script.card(ROW, f"{ROW}-1", d(0))  # 转需重学之前就有的卡
    for day in (1, 2, 3):
        script.fail("DB-06", d(day))
    script.add(E.CARD_REVISE, d(9), id=f"{ROW}-1", source="骨架必说")
    refused(replayed(script.events), attribution([f"{ROW}-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    script.add(E.CARD_REVISE, d(9), id=f"{ROW}-1", back="5 字节，外加变长部分")
    step(replayed(script.events), attribution([f"{ROW}-1"]))


def test_attribution_ignores_cards_added_before_relearn_or_attached_elsewhere() -> None:
    """清单 15：转需重学之前加的卡不算；挂在别的题上、或挂在无关节点上的卡不算这道题的对策。"""
    script = Script()
    script.node(ROW, d(0))
    script.node(OTHER, d(0))
    script.begin("DB-06", d(0))
    script.close("DB-06", d(0))
    script.begin("DB-99", d(0))  # 同领域的另一道题，和 DB-06 没有共同节点
    script.card(ROW, f"{ROW}-1", d(1))  # 转需重学之前加的卡，挂在本题上
    for day in (2, 3, 4):
        script.fail("DB-06", d(day))
    script.card(OTHER, f"{OTHER}-1", d(9), question="DB-99")  # 之后加的，但挂在别的题上
    state = replayed(script.events)
    refused(state, attribution([f"{ROW}-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    refused(state, attribution([f"{OTHER}-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    refused(state, attribution([f"{ROW}-1", f"{OTHER}-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    error = refused(state, attribution(["不存在的卡"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    assert error.details["unknown"] == ["不存在的卡"]
    # 挂在本题绑定的节点上、不挂题的卡也算
    script.card(ROW, f"{ROW}-2", d(9), question=None)
    step(replayed(script.events), attribution([f"{ROW}-2"]))


def test_attribution_cannot_be_replaced() -> None:
    """清单 17：已有归因时再提交被拒，不覆盖。"""
    script = relearning()
    script.card(ROW, f"{ROW}-9", d(3), question=None)
    refused(replayed(script.events), raw(900, "question.attribution", d(9), question="DB-06", analysis="x", cards=[123]), "BAD_EVENT")
    script.add(E.QUESTION_ATTRIBUTION, d(4), question="DB-06", analysis="记录头没记住", cards=[f"{ROW}-9"])
    assert replayed(script.events)["questions"]["DB-06"]["attribution"]["cards"] == [f"{ROW}-9"]
    refused(replayed(script.events), attribution([f"{ROW}-9"]), "DUPLICATE")


# ── 复测队列（清单 16）──────────────────────────────────────────────────────


def many(count: int, *, failed: bool = False, first: int = 0) -> Script:
    """``count`` 道题：都在第一天闭环；``failed`` 的在第二天复测未通过。第三天收尾，隔出一个学习日。"""
    script = Script()
    for index in range(first, first + count):
        question = f"DB-{index:02d}"
        script.node(f"节点{index}", d(0))
        script.begin(question, d(0))
        script.close(question, d(0), nodes=[{"id": f"节点{index}"}])
        if failed:
            script.fail(question, d(1))
    script.add(E.SESSION_WRAP_UP, d(2))
    return script


def test_required_questions_are_never_deferred_so_the_queue_can_exceed_four() -> None:
    """清单 16：必测 5 道加旧题 2 道。必测不顺延，旧题全部顺延，提示少开 1 道新题；总数不会到 6。"""
    fresh, old = many(5), many(2, failed=True, first=5)
    events = [
        Event(seq=seq, at=event.at, day=event.day, type=event.type, data=event.data)
        for seq, event in enumerate(fresh.events + old.events, start=1)
    ]
    result = build(replayed(events, checkin_days=[d(3)]), d(3))
    assert [item["kind"] for item in result["queue"]] == ["必测"] * 5
    assert len(result["deferred"]) == 2
    assert (result["fewer_new"], result["total"]) == (1, 5)


def test_old_questions_beyond_the_cap_are_listed_as_capped() -> None:
    """清单 16：超出旧题上限没排上的题单列在 ``capped`` 里，不再悄悄消失。"""
    script = many(4, failed=True)
    result = build(replayed(script.events, checkin_days=[d(3)]), d(3))
    assert [item["kind"] for item in result["queue"]] == ["旧题"] * 2
    assert sorted(item["question"] for item in result["capped"]) == ["DB-02", "DB-03"]
    assert result["deferred"] == []


# ── 留痕（清单 21）──────────────────────────────────────────────────────────


def test_traced_question_is_traced_once_and_can_carry_cards() -> None:
    """清单 21：同一道题再次沿途过只留最近一次；留过痕的题之后可以挂卡。"""
    script = Script()
    script.node(ROW, d(0))
    script.add(E.QUESTION_PASS_NONCORE, d(0), question="DB-09", tier="普通", note="顺带问了页结构")
    script.add(E.QUESTION_PASS_NONCORE, d(1), question="DB-09", tier="普通", note="又问了一次")
    script.card(ROW, f"{ROW}-1", d(1), question="DB-09")
    state = replayed(script.events)
    assert list(state["noncore"]) == ["DB-09"]
    assert state["noncore"]["DB-09"]["note"] == "又问了一次"
    assert state["cards"][f"{ROW}-1"]["question"] == "DB-09"


# ── 标识（清单 3、7）─────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "bad",
    ["a/b", "a\\b", "a:b", "a?b", "机制\tA", "机制\x00A", ".", "..", "CON", "nul.txt", "com1", "x" * 81],
)
def test_identifier_rejects_unsafe_names(bad: str) -> None:
    """清单 3、7：路径分隔符、控制字符、保留设备名、过长、`.` 与 `..` 都当不了标识。"""
    script = Script()
    script.node(ROW, d(0))
    refused(replayed(script.events), raw(99, "graph.node_create", d(1), node={"id": bad, "name": bad, "domain": STORAGE}), "BAD_EVENT")


@pytest.mark.parametrize("good", ["B+树容量与分表", "机制 A", "机制（COMPACT）", "con-1", "x" * 80])
def test_identifier_allows_real_mechanism_names(good: str) -> None:
    """机制名称会带加号、括号、空格，只要能当文件名就放行。"""
    state = state_module.empty_state()
    step(state, raw(1, "graph.node_create", d(0), node={"id": good, "name": good, "domain": STORAGE}))
    assert list(state["nodes"]) == [good]


def test_identifier_is_stripped_and_used_stripped() -> None:
    """清单 7：标识带首尾空白时，事件里存的、之后查找用的，都是去空白之后的值。"""
    script = Script()
    script.node(f"  {ROW}  ", d(0))
    state = replayed(script.events)
    assert list(state["nodes"]) == [ROW]


def test_long_node_name_can_still_carry_cards() -> None:
    """清单 24：卡片标识是「节点标识-序号」，节点名到了上限也还能加卡。"""
    long_id = "机" * 80
    script = Script()
    script.node(long_id, d(0))
    script.begin("DB-06", d(0))
    script.card(long_id, f"{long_id}-12", d(1))
    assert f"{long_id}-12" in replayed(script.events)["cards"]


# ── 图谱与卡片（清单 9、24）──────────────────────────────────────────────────


def test_node_update_rejects_identity_fields_and_writes_nothing_on_error() -> None:
    """清单 9：传 ``id`` 或 ``kind`` 被拒，不再静默丢弃；任何一处不合法，节点都保持原样。"""
    script = Script()
    script.node(ROW, d(0))
    state = replayed(script.events)
    refused(state, raw(99, "graph.node_update", d(1), node=ROW, id="新名字"), "BAD_EVENT")
    refused(state, raw(99, "graph.node_update", d(1), node=ROW, kind="思想"), "BAD_EVENT")
    refused(state, raw(99, "graph.node_update", d(1), node=ROW, sources="官方文档"), "BAD_EVENT")
    refused(state, raw(99, "graph.node_update", d(1), node=ROW, name="新名字", sources="官方文档"), "BAD_EVENT")
    script.add(E.GRAPH_NODE_UPDATE, d(1), node=ROW, name="新名字", sources=["MySQL 官方文档"])
    node = replayed(script.events)["nodes"][ROW]
    assert (node["name"], node["sources"], node["kind"]) == ("新名字", ["MySQL 官方文档"], "机制")


def test_exemption_keeps_its_reason() -> None:
    """清单 9：豁免的理由和日期记进状态。"""
    script = Script()
    script.node(ROW, d(0))
    script.add(E.GRAPH_EXEMPT, d(1), node=ROW, type="项目落点", reason="项目里没用到")
    assert replayed(script.events)["nodes"][ROW]["exemption_reasons"]["项目落点"] == {
        "reason": "项目里没用到", "day": d(1),
    }


def test_revising_only_the_source_label_is_not_a_content_rewrite() -> None:
    """清单 15：改卡的来源标签不算内容上的改写。"""
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(0))
    script.card(ROW, f"{ROW}-1", d(1))
    script.add(E.CARD_REVISE, d(2), id=f"{ROW}-1", source="骨架必说")
    card = replayed(script.events)["cards"][f"{ROW}-1"]
    assert (card["source"], card["revisions"], card["content_revised_day"]) == ("骨架必说", 1, None)
    script.add(E.CARD_REVISE, d(3), id=f"{ROW}-1", back="5 字节加变长头")
    card = replayed(script.events)["cards"][f"{ROW}-1"]
    assert (card["revisions"], card["content_revised_day"]) == (2, d(3))


def test_failed_card_revision_leaves_the_card_untouched() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(0))
    script.card(ROW, f"{ROW}-1", d(1))
    before = replayed(script.events)["cards"][f"{ROW}-1"]
    refused(replayed(script.events), raw(99, "card.revise", d(2), id=f"{ROW}-1", front="新正面", back=""), "BAD_EVENT")
    assert replayed(script.events)["cards"][f"{ROW}-1"] == before


# ── 闭环入参与重放报错（清单 24 与迁移）──────────────────────────────────────


def test_close_rejects_a_string_of_node_ids_and_blank_archive() -> None:
    """清单 24：``nodes`` 写成字符串被拒，不再被逐字符迭代；空白归档目录存成空值。"""
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(0))
    state = replayed(script.events)
    refused(state, raw(99, "question.close", d(1), question="DB-06", skeleton_ok=True, next_point=ASKABLE, nodes="AB"), "CLOSE_GATE")
    script.add(E.QUESTION_CLOSE, d(1), question="DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[{"id": ROW}], archive="  ")
    assert replayed(script.events)["questions"]["DB-06"]["attempts"][-1]["archive"] is None


def test_replay_error_names_the_offending_event() -> None:
    """迁移脚本直接写事件时，报错要指出是第几条、什么类型。"""
    script = Script()
    script.begin("DB-06", d(0))
    events = script.events + [raw(2, "question.close", d(0), question="DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[{"id": "地图里的节点"}])]
    with pytest.raises(EngineError) as caught:
        replay(events)
    assert caught.value.code == "NOT_FOUND"
    assert "第 2 条事件" in caught.value.message and "闭环" in caught.value.message
    assert caught.value.details["seq"] == 2 and caught.value.details["node"] == "地图里的节点"


def test_replay_turns_unexpected_exceptions_into_a_journal_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(state, event) -> None:
        raise KeyError("缺字段")

    monkeypatch.setitem(state_module._HANDLERS, E.UI_VALIDATE, boom)
    with pytest.raises(EngineError) as caught:
        replay([raw(7, "ui.validate", d(0))])
    assert caught.value.code == "JOURNAL"
    assert caught.value.details == {"seq": 7, "event": "ui.validate"}


# ── 能问出口与词表（清单 23、25）─────────────────────────────────────────────


def test_askable_needs_both_length_and_a_question_marker() -> None:
    """清单 23：够长是硬条件；「还是」「如果」「举例」不算疑问词；「何时」算。"""
    assert is_askable("65535 限制的对象是整行还是这一列？") is True
    assert is_askable("65535 限制的对象是整行还是这一列") is False
    assert is_askable("如果一行超过 8KB 会怎样") is True  # 靠「怎样」
    assert is_askable("如果忘了就看笔记") is False
    assert is_askable("举例说明背压") is False
    assert is_askable("溢出页何时产生") is True
    assert is_askable("何时呢") is False  # 不够长


def test_from_legacy_accepts_canonical_values_and_the_old_hint_name() -> None:
    """清单 25：旧写法表补上「完整答案→直讲」；规范值原样放行。"""
    assert from_legacy(HintLevel, "完整答案") == "直讲"
    assert from_legacy(HintLevel, " 策略性 ") == "策略性"
    assert from_legacy(QuestionStatus, "待复测") == "待复测"
    assert from_legacy(QuestionStatus, "已闭环") == "待复测"
    assert from_legacy(QuestionStatus, "随便写的") is None


def test_section_status_next_strips_whitespace_and_rejects_the_last_state() -> None:
    assert SectionStatus.next(" 草稿 ") == "已讨论"
    with pytest.raises(ValueError):
        SectionStatus.next(" 已确认 ")
