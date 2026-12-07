"""state 模块测试：状态机的每条转移、派生规则、学习日。每条至少一个用例。"""

import copy

import pytest

from poplar import state as state_module
from poplar.errors import EngineError
from poplar.events import Event
from poplar.state import (
    attempt_result,
    edge_key,
    failing_history,
    is_askable,
    learned_node_ids,
    new_card_id,
    node_status,
    replay,
    repeated_points,
    retest_passed,
    step,
)
from poplar.vocab import EventType as E
from support import ASKABLE, NODE, Script, d, learned, replayed

STORAGE = "存储与消息"
NETWORK = "网络与操作系统"
ROW = "InnoDB行格式"
CLUSTERED = "聚簇索引与二级索引"
IDEA = "元信息前置"


def raw(seq: int, event_type: str, day: str | None = None, **data) -> Event:
    """造一条单独的事件，用来喂给拒绝用例。"""
    day = day if day is not None else d(0)
    return Event(seq=seq, at=f"{day}T10:00:00+08:00", day=day, type=event_type, data=data)


def begin_event(question: str = "DB-06", day: str | None = None, tier: str = "核心", domain: str = STORAGE) -> Event:
    return raw(99, "question.begin", day, question=question, tier=tier, domain=domain)


def refuse(build, event: Event, code: str) -> EngineError:
    """在 ``build()`` 给出的状态上应用一条本该被拒绝的事件。

    断言三件事：抛出指定错误码、状态保持原样、错误能转成带错误码的字典。
    """
    before = build()
    snapshot = copy.deepcopy(before)
    with pytest.raises(EngineError) as caught:
        step(before, event)
    assert caught.value.code == code
    assert before == snapshot, "被拒绝的事件不能在状态上留下任何改动"
    assert caught.value.as_dict()["code"] == code
    return caught.value


def to_pending(script: Script, question: str = "DB-06") -> None:
    """一道题从开始到闭环。"""
    script.begin(question)
    script.verdict(question)
    script.hint(question)
    script.close(question)


def to_relearn(script: Script, question: str = "DB-06") -> None:
    """一道题连续三次复测未通过，转为需重学。"""
    to_pending(script, question)
    for _ in range(3):
        script.fail(question)


def passed_events() -> list[Event]:
    script = Script()
    to_pending(script)
    script.retest(main="正确")
    return script.events


def attribution_event(day: str, cards: list[str]) -> Event:
    return raw(99, "question.attribution", day, question="DB-06", analysis="把比较方向记反了", cards=cards)


# ── 学习日与重放 ──────────────────────────────────────────────────────────


def test_days_are_the_union_of_learning_events_and_checkins_sorted() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.verdict("DB-06", d(0))
    script.close("DB-06", d(3))
    script.add(E.SESSION_WRAP_UP, d(5))
    result = replayed(script.events, checkin_days=["2026-11-21", "2026-11-19", "2026-11-20"])
    assert result["days"] == [d(-1), d(0), d(1), d(3), d(5)]
    assert result["schema"] == state_module.STATE_SCHEMA
    assert result["seq"] == 4


def test_tidy_up_days_are_not_learning_days() -> None:
    """只整理图谱、卡片、地图的日子不算学习日。"""
    script = Script()
    script.node(ROW, d(5))
    script.card(ROW, day=d(6), question=None)
    script.add(E.MAP_INITIALIZE, d(7), domains=[{"id": "d2", "name": "领域二"}])
    script.add(E.MAP_SUBMIT, d(7), section="x", domain="d2", name="测试子领域", draft={"name": "测试子领域", "domain": "d2"})
    script.add(E.UI_VALIDATE, d(7))
    script.add(E.SRS_GRADE, d(7))
    result = replayed(script.events)
    assert result["days"] == []
    assert list(result["nodes"]) == [ROW], "图谱事件照常生效"
    assert list(result["cards"]) == [f"{ROW}-1"]
    assert list(result["sections"]) == ["x"], "地图的审定流转照常生效，只是不算学习日"


def test_replay_is_deterministic_and_empty_is_empty() -> None:
    assert replay(learned()) == replay(learned())
    assert replay([]) == {
        "schema": 2, "seq": 0, "days": [], "questions": {}, "nodes": {}, "edges": [], "cards": {}, "noncore": {},
        "sections": {}, "map_domains": [], "proposals": [], "map_revision": 0, "wrap_ups": [],
    }


# ── 开始 ──────────────────────────────────────────────────────────────────


def test_begin_creates_active_question_with_tier_and_domain_snapshot() -> None:
    result = replayed([begin_event(day=d(0))])
    question = result["questions"]["DB-06"]
    assert question["status"] == "进行中"
    assert question["tier"] == "核心"
    assert question["domain"] == STORAGE
    assert question["attempts"] == [{"start_day": d(0), "verdicts": [], "hints": [], "recitals": [], "closed": False}]
    assert question["nodes"] == []
    assert question["deferrals"] == []
    assert result["days"] == [d(0)]


def test_begin_refuses_unless_unlearned_or_relearn() -> None:
    refuse(lambda: replayed([begin_event()]), begin_event(day=d(1)), "INVALID_STATE")
    refuse(lambda: replayed(learned()), begin_event(day=d(9)), "INVALID_STATE")
    refuse(lambda: replayed(passed_events()), begin_event(day=d(9)), "INVALID_STATE")


def test_begin_relearn_requires_attribution() -> None:
    script = Script()
    to_relearn(script)
    error = refuse(lambda: replayed(script.events), begin_event(day=d(10)), "RELEARN_NEEDS_ATTRIBUTION")
    assert error.details["repeated_points"][0]["point"] == "65535 比较方向"


def test_relearn_blocks_other_questions_in_the_same_domain_only() -> None:
    script = Script()
    to_relearn(script)
    script.card(ROW, day=d(10))  # 需重学之后新建的卡
    script.add(E.QUESTION_ATTRIBUTION, d(10), question="DB-06", analysis="把比较方向记反了", cards=[f"{ROW}-1"])
    script.begin("DB-06", d(11))  # 重学开始
    result = replayed(script.events)
    assert result["questions"]["DB-06"]["relearning"] is True
    assert result["questions"]["DB-06"]["relearn_day"] == d(6)

    error = refuse(lambda: replayed(script.events), begin_event("DB-07", d(11), domain=STORAGE), "RELEARN_BLOCKS_DOMAIN")
    assert error.details == {"blocker": "DB-06", "question": "DB-07", "domain": STORAGE}

    script.begin("NW-01", d(11), domain=NETWORK)  # 别的领域的题照常开始
    script.close("DB-06", d(12))  # 重学闭环
    result = replayed(script.events)
    assert result["questions"]["DB-06"]["relearning"] is False
    script.begin("DB-07", d(12), domain=STORAGE)  # 阻断解除，同领域的题可以开始了
    assert replayed(script.events)["questions"]["DB-07"]["status"] == "进行中"


def test_begin_rejects_tier_outside_vocab() -> None:
    refuse(lambda: replay([]), begin_event(tier="核心题"), "VOCAB")


# ── 判定与提示 ────────────────────────────────────────────────────────────


def test_verdict_and_hint_are_recorded_on_the_current_attempt() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.verdict("DB-06", d(0), kind="追问", point="65535 比较方向", verdict="正确", reason="单位没串门")
    script.verdict("DB-06", d(0))
    script.hint("DB-06", d(0), level="直讲")
    attempt = replayed(script.events)["questions"]["DB-06"]["attempts"][-1]
    assert attempt["verdicts"] == [
        {"day": d(0), "kind": "追问", "point": "65535 比较方向", "verdict": "正确", "reason": "单位没串门"},
        {"day": d(0), "kind": "主问", "point": "主问", "verdict": "部分正确", "reason": "漏了记录头"},
    ]
    assert attempt["hints"] == [{"day": d(0), "level": "直讲", "note": "往左倒着读"}]


def test_verdict_and_hint_refused_outside_active() -> None:
    script = Script()
    to_pending(script)
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "question.verdict", d(9), question="DB-06", kind="主问", verdict="正确"), "INVALID_STATE")
    refuse(base, raw(99, "question.hint", d(9), question="DB-06", level="概念性"), "INVALID_STATE")
    refuse(base, raw(99, "question.verdict", d(9), question="DB-99", kind="主问", verdict="正确"), "NOT_FOUND")


def test_vocab_outside_verdict_refused_and_state_untouched() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.verdict", d(1), question="DB-06", kind="主问", verdict="对"),
        "VOCAB",
    )
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.hint", d(1), question="DB-06", level="提醒一下"),
        "VOCAB",
    )


def test_second_attempt_starts_clean_and_streak_waits_for_close() -> None:
    script = Script()
    to_relearn(script)
    script.card(ROW, day=d(10))
    script.add(E.QUESTION_ATTRIBUTION, d(10), question="DB-06", analysis="x", cards=[f"{ROW}-1"])
    script.begin("DB-06", d(11))
    question = replayed(script.events)["questions"]["DB-06"]
    assert len(question["attempts"]) == 2
    assert question["attempts"][0]["closed"] is True
    assert question["attempts"][1] == {"start_day": d(11), "verdicts": [], "hints": [], "recitals": [], "closed": False}
    assert question["fail_streak"] == 3, "连续未通过要留到重学闭环时才清零"


# ── 闭环 ──────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("bad", ["重点：溢出细节", "—", "65535 限制对象与比较方向", "", None, 123])
def test_close_requires_an_askable_next_point(bad) -> None:
    script = Script()
    script.begin("DB-06", d(0))
    base = lambda: replayed(script.events)
    event = raw(99, "question.close", d(1), question="DB-06", skeleton_ok=True, next_point=bad, nodes=[NODE])
    refuse(base, event, "BAD_RETEST_POINT")


def test_close_requires_at_least_one_node() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    base = lambda: replayed(script.events)
    body = {"question": "DB-06", "skeleton_ok": True, "next_point": ASKABLE}
    refuse(base, raw(99, "question.close", d(1), **body, nodes=[]), "CLOSE_GATE")
    refuse(base, raw(99, "question.close", d(1), **body, nodes=[{"id": "不存在"}]), "NOT_FOUND")
    refuse(base, raw(99, "question.close", d(1), **body, nodes=["不是对象"]), "BAD_EVENT")


def test_close_binds_nodes_and_creates_unknown_ones_from_snapshot() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.close("DB-06", d(3), nodes=[NODE, {"id": CLUSTERED, "name": CLUSTERED, "domain": STORAGE, "kind": "思想"}])
    result = replayed(script.events)
    assert result["questions"]["DB-06"]["nodes"] == [ROW, CLUSTERED]
    assert result["nodes"][ROW]["questions"] == ["DB-06"]
    assert result["nodes"][CLUSTERED]["kind"] == "思想"
    assert result["nodes"][CLUSTERED]["origin"] == "adhoc"
    assert result["nodes"][ROW] == {
        "id": ROW,
        "name": "InnoDB 行格式",
        "kind": "机制",
        "domain": STORAGE,
        "summary": "",
        "sources": [],
        "outside_bank": False,
        "note": None,
        "section": None,
        "origin": "adhoc",
        "created_day": d(3),
        "questions": ["DB-06"],
        "content": {"evidence": False, "tradeoff": False, "skeleton": False},
        "breakpoints": {},
        "exemptions": [],
        "exemption_reasons": {},
    }


def test_close_derives_three_attempt_results() -> None:
    for hints, skeleton_ok, expected in [(0, True, "独立回答"), (1, True, "提示后回答"), (1, False, "未掌握"), (0, False, "未掌握")]:
        assert attempt_result({"hints": [{}] * hints}, skeleton_ok) == expected
    assert replay(learned(hints=0))["questions"]["DB-06"]["attempts"][-1]["result"] == "独立回答"
    direct = learned(hints=0)
    direct.insert(2, raw(3, "question.hint", d(0), question="DB-06", level="直讲"))
    for offset, event in enumerate(direct[3:], start=4):
        event = Event(seq=offset, at=event.at, day=event.day, type=event.type, data=event.data)
    assert replay(direct)["questions"]["DB-06"]["attempts"][-1]["result"] == "提示后回答", "直讲也算用过提示"


def test_close_records_outcome_fields() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.hint("DB-06", d(0))
    script.close("DB-06", d(1), minutes=110)
    attempt = replayed(script.events)["questions"]["DB-06"]["attempts"][-1]
    assert attempt["closed"] is True
    assert attempt["result"] == "提示后回答"
    assert attempt["skeleton_ok"] is True
    assert attempt["minutes"] == 110
    assert attempt["archive"] == "history/DB-06"
    assert attempt["closed_day"] == d(1)
    assert attempt["next_point"] == ASKABLE
    assert replayed(script.events)["questions"]["DB-06"]["status"] == "待复测"


def test_failed_close_leaves_state_untouched() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.verdict("DB-06", d(0))
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.close", d(1), question="DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[NODE, {"id": "不存在"}]),
        "NOT_FOUND",
    )


def test_close_refused_unless_active() -> None:
    script = Script()
    to_pending(script)
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.close", d(9), question="DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[NODE]),
        "INVALID_STATE",
    )


def test_close_rejects_bad_minutes_skeleton_flag_and_archive() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    base = lambda: replayed(script.events)
    body = {"question": "DB-06", "skeleton_ok": True, "next_point": ASKABLE, "nodes": [NODE]}
    refuse(base, raw(99, "question.close", d(1), **body, minutes=-1), "BAD_EVENT")
    refuse(base, raw(99, "question.close", d(1), **body, minutes=True), "BAD_EVENT")
    refuse(base, raw(99, "question.close", d(1), **body, minutes=60.5), "BAD_EVENT")
    refuse(base, raw(99, "question.close", d(1), **{**body, "skeleton_ok": "是"}), "BAD_EVENT")
    refuse(base, raw(99, "question.close", d(1), **body, archive=123), "BAD_EVENT")


def test_close_after_relearn_clears_block_and_streak() -> None:
    script = Script()
    to_relearn(script)
    script.card(ROW, day=d(10))
    script.add(E.QUESTION_ATTRIBUTION, d(10), question="DB-06", analysis="x", cards=[f"{ROW}-1"])
    script.begin("DB-06", d(11))
    script.close("DB-06", d(12))
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "待复测"
    assert question["relearning"] is False
    assert question["fail_streak"] == 0
    assert question["attribution"]["analysis"] == "x", "归因记录留着给界面看"


# ── 复测 ──────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "main, followups, expected",
    [
        ("正确", [], True),
        ("正确", ["正确", "正确"], True),
        ("正确", ["部分正确"], True),
        ("正确", ["部分正确", "部分正确"], False),
        ("正确", ["正确", "错误"], False),
        ("部分正确", ["正确"], False),
        ("错误", [], False),
    ],
)
def test_retest_pass_criteria(main, followups, expected) -> None:
    """主问正确，追问里「部分正确」不超过一处且没有「错误」，才算通过。"""
    assert retest_passed(main, followups) is expected
    script = Script()
    to_pending(script)
    script.retest(main=main, followups=[(f"点{index}", verdict) for index, verdict in enumerate(followups)])
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["retests"][-1]["passed"] is expected
    assert question["status"] == ("已通过" if expected else "待复测")


def test_retest_can_span_calls_and_days() -> None:
    script = Script()
    to_pending(script)
    script.retest("DB-06", d(10), main="正确", followups=[("溢出页", "正确")], done=False)
    script.retest("DB-06", d(11), followups=[("行头税", "部分正确")], done=True, variation=None)
    question = replayed(script.events)["questions"]["DB-06"]
    assert len(question["retests"]) == 1
    retest = question["retests"][0]
    assert retest["start_day"] == d(10)
    assert retest["main"] == {"day": d(10), "kind": "主问", "point": "主问", "verdict": "正确", "reason": ""}
    assert [record["point"] for record in retest["followups"]] == ["溢出页", "行头税"]
    assert retest["followups"][1]["day"] == d(11)
    assert retest["variation"] == "换场景：20000 行 utf8mb4", "后一次没给变化条件，沿用这一次的"
    assert retest["done"] is True
    assert retest["passed"] is True
    assert retest["next_point"] == ASKABLE
    assert question["status"] == "已通过"


def test_retest_needs_main_verdict_to_finish() -> None:
    script = Script()
    to_pending(script)
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.retest", d(9), question="DB-06", verdicts=[{"kind": "追问", "verdict": "正确"}], done=True, next_point=ASKABLE),
        "BAD_EVENT",
    )


def test_three_consecutive_failures_move_question_to_relearn() -> None:
    script = Script()
    to_relearn(script)
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "需重学"
    assert question["fail_streak"] == 3
    assert question["relearn_day"] == d(6)
    assert question["attribution"] is None
    assert len(question["retests"]) == 3
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.retest", d(9), question="DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}], done=True, next_point=ASKABLE),
        "INVALID_STATE",
    )


def test_pass_clears_streak_and_sets_passed_day() -> None:
    script = Script()
    to_pending(script)
    script.fail("DB-06", d(4))
    script.retest("DB-06", d(6), main="正确")
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "已通过"
    assert question["fail_streak"] == 0
    assert question["passed_day"] == d(6)


def test_passing_retest_does_not_need_a_next_point_but_failing_does() -> None:
    """通过了就不再复测，下一复测点可有可无；没通过必须留一个，下次照着问。"""
    script = Script()
    to_pending(script)
    passed = script.retest("DB-06", d(4), main="正确", variation=None)
    passed.data.pop("next_point")
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["retests"][0]["passed"] is True
    assert question["retests"][0]["next_point"] is None
    script = Script()
    to_pending(script)
    failing = script.fail("DB-06", d(4))
    failing.data.pop("next_point")
    refuse(lambda: replayed(script.events[:-1]), failing, "BAD_RETEST_POINT")


def test_retest_refuses_second_main_and_refuses_outside_pending() -> None:
    script = Script()
    to_pending(script)
    script.retest("DB-06", d(4), main="正确", done=False)
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "question.retest", d(4), question="DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}]), "DUPLICATE")
    refuse(
        base,
        raw(99, "question.retest", d(4), question="DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}, {"kind": "主问", "verdict": "正确"}]),
        "DUPLICATE",
    )
    refuse(lambda: replayed([begin_event()]), raw(99, "question.retest", d(1), question="DB-06", verdicts=[]), "INVALID_STATE")


def test_retest_bad_point_or_vocab_leaves_state_untouched() -> None:
    script = Script()
    to_pending(script)
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "question.retest", d(4), question="DB-06", verdicts=[{"kind": "主问", "verdict": "对"}], done=True, next_point=ASKABLE), "VOCAB")
    refuse(base, raw(99, "question.retest", d(4), question="DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}], done=True, next_point="重点：溢出"), "BAD_RETEST_POINT")
    refuse(base, raw(99, "question.retest", d(4), question="DB-06", verdicts="不是列表"), "BAD_EVENT")


def test_explicit_deferral_keeps_pending_and_records_it() -> None:
    script = Script()
    to_pending(script)
    script.add(E.QUESTION_RETEST, d(4), question="DB-06", defer=True, note="今天时间不够")
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "待复测"
    assert question["retests"] == []
    assert question["deferrals"] == [{"day": d(4), "note": "今天时间不够"}]
    refuse(
        lambda: replayed(script.events),
        raw(99, "question.retest", d(5), question="DB-06", defer=True, verdicts=[{"kind": "主问", "verdict": "正确"}]),
        "BAD_EVENT",
    )


# ── 回退 ──────────────────────────────────────────────────────────────────


def test_revert_moves_a_passed_question_back_to_pending() -> None:
    script = Script()
    to_pending(script)
    script.retest("DB-06", d(4), main="正确")
    script.add(E.QUESTION_REVERT, d(9), question="DB-06", reason="模拟面试", note="三层深挖第二层卡住")
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "待复测"
    assert question["fail_streak"] == 0
    assert question["passed_day"] is None
    assert question["reverts"] == [{"day": d(9), "reason": "模拟面试", "note": "三层深挖第二层卡住"}]
    script.retest("DB-06", d(10), main="正确")  # 回退之后可以重新复测，旧记录都还在
    question = replayed(script.events)["questions"]["DB-06"]
    assert question["status"] == "已通过"
    assert len(question["retests"]) == 2


def test_revert_only_from_passed_with_known_reason() -> None:
    script = Script()
    to_pending(script)
    refuse(lambda: replayed(script.events), raw(99, "question.revert", d(9), question="DB-06", reason="模拟面试"), "INVALID_STATE")
    script.retest("DB-06", d(4), main="正确")
    refuse(lambda: replayed(script.events), raw(99, "question.revert", d(9), question="DB-06", reason="面试挂了"), "VOCAB")


# ── 归因 ──────────────────────────────────────────────────────────────────


def with_old_card_then_relearn(script: Script) -> None:
    to_pending(script)
    script.card(ROW, day=d(4))
    for offset in (5, 6, 7):
        script.fail("DB-06", d(offset))


def test_attribution_needs_a_card_created_or_revised_since_relearn() -> None:
    stale = Script()
    with_old_card_then_relearn(stale)
    base = lambda: replayed(stale.events)
    refuse(base, attribution_event(d(8), []), "ATTRIBUTION_NEEDS_NEW_CARD")
    refuse(base, attribution_event(d(8), [f"{ROW}-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")
    refuse(base, attribution_event(d(8), ["不存在-1"]), "ATTRIBUTION_NEEDS_NEW_CARD")

    fresh = Script()
    with_old_card_then_relearn(fresh)
    fresh.card(ROW, f"{ROW}-2", d(8))
    fresh.add(E.QUESTION_ATTRIBUTION, d(8), question="DB-06", analysis="把比较方向记反了", cards=[f"{ROW}-2"])
    record = replayed(fresh.events)["questions"]["DB-06"]["attribution"]
    assert record["day"] == d(8)
    assert record["analysis"] == "把比较方向记反了"
    assert record["cards"] == [f"{ROW}-2"]

    revised = Script()
    with_old_card_then_relearn(revised)
    revised.add(E.CARD_REVISE, d(8), id=f"{ROW}-1", back="5 字节，固定")
    revised.add(E.QUESTION_ATTRIBUTION, d(8), question="DB-06", analysis="x", cards=[f"{ROW}-1"])
    assert replayed(revised.events)["questions"]["DB-06"]["attribution"]["cards"] == [f"{ROW}-1"]


def test_attribution_lists_repeatedly_failed_points() -> None:
    script = Script()
    to_pending(script)
    script.fail("DB-06", d(4), followups=[("65535 比较方向", "错误"), ("行头税", "部分正确")])
    script.fail("DB-06", d(5), followups=[("65535 比较方向", "错误"), ("溢出页", "正确")])
    script.fail("DB-06", d(6), followups=[("65535 比较方向", "部分正确")])
    question = replayed(script.events)["questions"]["DB-06"]
    assert repeated_points(question) == [
        {"point": "65535 比较方向", "count": 3, "wrong": 2, "verdicts": ["错误", "错误", "部分正确"]},
        {"point": "主问", "count": 3, "wrong": 0, "verdicts": ["部分正确", "部分正确", "部分正确"]},
    ]
    history = failing_history(question)
    assert [entry["day"] for entry in history] == [d(4), d(5), d(6)]
    assert [record["point"] for record in history[1]["verdicts"]] == ["主问", "65535 比较方向", "溢出页"]
    script.card(ROW, day=d(7))
    script.add(E.QUESTION_ATTRIBUTION, d(7), question="DB-06", analysis="x", cards=[f"{ROW}-1"])
    assert replayed(script.events)["questions"]["DB-06"]["attribution"]["points"] == repeated_points(question)


def test_attribution_only_when_relearn() -> None:
    script = Script()
    to_pending(script)
    refuse(lambda: replayed(script.events), attribution_event(d(9), [f"{ROW}-1"]), "INVALID_STATE")


# ── 沿途过 ────────────────────────────────────────────────────────────────


def test_noncore_pass_is_traced_and_core_is_refused() -> None:
    script = Script()
    script.add(E.QUESTION_PASS_NONCORE, d(0), question="DB-09", tier="普通", note="顺带问了页结构")
    script.add(E.QUESTION_PASS_NONCORE, d(0), question="OS-03", tier="自查")
    result = replayed(script.events)
    assert result["noncore"] == {
        "DB-09": {"question": "DB-09", "tier": "普通", "day": d(0), "note": "顺带问了页结构"},
        "OS-03": {"question": "OS-03", "tier": "自查", "day": d(0), "note": ""},
    }
    assert result["days"] == [d(0)]
    assert result["questions"] == {}
    refuse(lambda: replayed(script.events), raw(99, "question.pass_noncore", d(1), question="DB-06", tier="核心"), "BAD_EVENT")


# ── 图谱 ──────────────────────────────────────────────────────────────────


def test_node_create_rejects_duplicates_and_bad_input() -> None:
    script = Script()
    script.node(ROW, d(0))
    assert replayed(script.events)["nodes"][ROW] == {
        "id": ROW,
        "name": ROW,
        "kind": "机制",
        "domain": STORAGE,
        "summary": "",
        "sources": [],
        "outside_bank": False,
        "note": None,
        "section": None,
        "origin": "graph",
        "created_day": d(0),
        "questions": [],
        "content": {"evidence": False, "tradeoff": False, "skeleton": False},
        "breakpoints": {},
        "exemptions": [],
        "exemption_reasons": {},
    }
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": ROW, "name": "重复", "domain": STORAGE}), "DUPLICATE")
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": "a/b", "name": "x", "domain": STORAGE}), "BAD_EVENT")
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": "A", "name": "", "domain": STORAGE}), "BAD_EVENT")
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": "A", "name": "x"}), "BAD_EVENT")
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": "A", "name": "x", "domain": STORAGE, "kind": "概念"}), "VOCAB")
    refuse(base, raw(99, "graph.node_create", d(1), node={"id": "A", "name": "x", "domain": STORAGE, "sources": "一本书"}), "BAD_EVENT")


def test_bind_known_and_new_nodes() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(1))
    script.add(E.GRAPH_BIND, d(1), question="DB-06", node={"id": ROW})
    script.add(E.GRAPH_BIND, d(1), question="DB-06", node={"id": CLUSTERED, "name": CLUSTERED, "domain": STORAGE, "summary": "叶子只有列值加主键"})
    result = replayed(script.events)
    assert result["questions"]["DB-06"]["nodes"] == [ROW, CLUSTERED]
    assert result["nodes"][ROW]["origin"] == "graph"
    assert result["nodes"][CLUSTERED]["origin"] == "adhoc"
    assert result["nodes"][CLUSTERED]["summary"] == "叶子只有列值加主键"
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "graph.bind", d(2), question="DB-06", node={"id": "不存在"}), "NOT_FOUND")
    refuse(base, raw(99, "graph.bind", d(2), question="DB-99", node={"id": ROW}), "NOT_FOUND")


def test_node_update_sets_fields_and_content_flags() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.add(E.GRAPH_NODE_UPDATE, d(1), node=ROW, name="InnoDB 行格式（记录头）", summary="一行记录在页里怎么摆", sources=["MySQL 8.0 Reference §15.6.4"], note="知识图谱/InnoDB行格式.md")
    script.add(E.GRAPH_NODE_UPDATE, d(2), node=ROW, content={"evidence": True, "tradeoff": True}, outside_bank=True)
    node = replayed(script.events)["nodes"][ROW]
    assert node["name"] == "InnoDB 行格式（记录头）"
    assert node["summary"] == "一行记录在页里怎么摆"
    assert node["sources"] == ["MySQL 8.0 Reference §15.6.4"]
    assert node["note"] == "知识图谱/InnoDB行格式.md"
    assert node["outside_bank"] is True
    assert node["content"] == {"evidence": True, "tradeoff": True, "skeleton": False}
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "graph.node_update", d(3), node="不存在", name="x"), "NOT_FOUND")
    refuse(base, raw(99, "graph.node_update", d(3), node=ROW, content={"evidence": "有"}), "BAD_EVENT")
    refuse(base, raw(99, "graph.node_update", d(3), node=ROW, name="  "), "BAD_EVENT")


def test_edge_rules() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.node(CLUSTERED, d(0))
    script.node(IDEA, d(0), kind="思想")
    script.edge(ROW, CLUSTERED, "对比", d(1))
    script.edge(ROW, IDEA, "同一思想", d(1))
    base = lambda: replayed(script.events)

    def edge(source: str, target: str, edge_type: str) -> Event:
        return raw(99, "graph.edge_add", d(2), **{"from": source, "to": target, "type": edge_type})

    refuse(base, edge(ROW, ROW, "对比"), "BAD_EDGE")
    refuse(base, edge(ROW, CLUSTERED, "同一思想"), "BAD_EDGE")
    refuse(base, edge(ROW, CLUSTERED, "对比"), "DUPLICATE")
    refuse(base, edge(CLUSTERED, ROW, "对比"), "DUPLICATE")
    refuse(base, edge(ROW, "不存在", "因果"), "NOT_FOUND")
    refuse(base, edge(ROW, CLUSTERED, "相关"), "VOCAB")

    script.edge(ROW, CLUSTERED, "因果", d(2))  # 同一对节点，不同类型，可以
    script.add(E.GRAPH_EDGE_REMOVE, d(3), **{"from": CLUSTERED, "to": ROW, "type": "对比"})  # 删的时候也不分方向
    result = replayed(script.events)
    assert [(item["from"], item["to"], item["type"]) for item in result["edges"]] == [(ROW, IDEA, "同一思想"), (ROW, CLUSTERED, "因果")]
    assert result["edges"][0] == {"from": ROW, "to": IDEA, "type": "同一思想", "note": "学员口述", "day": d(1)}
    refuse(lambda: replayed(script.events), raw(99, "graph.edge_remove", d(4), **{"from": ROW, "to": CLUSTERED, "type": "对比"}), "NOT_FOUND")
    assert edge_key("a", "b", "因果") == edge_key("b", "a", "因果")
    assert edge_key("a", "b", "因果") != edge_key("a", "b", "对比")


def test_breakpoints_are_added_and_cleared_by_id() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.add(E.GRAPH_BREAKPOINT_ADD, d(1), node=ROW, id="溢出取舍", note="复测重点")
    assert replayed(script.events)["nodes"][ROW]["breakpoints"] == {"溢出取舍": {"note": "复测重点", "day": d(1)}}
    refuse(lambda: replayed(script.events), raw(99, "graph.breakpoint_add", d(2), node=ROW, id="溢出取舍"), "DUPLICATE")
    script.add(E.GRAPH_BREAKPOINT_CLEAR, d(2), node=ROW, id="溢出取舍")
    assert replayed(script.events)["nodes"][ROW]["breakpoints"] == {}
    refuse(lambda: replayed(script.events), raw(99, "graph.breakpoint_clear", d(3), node=ROW, id="溢出取舍"), "NOT_FOUND")


def test_exemption_only_for_the_four_relations_and_needs_a_reason() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.add(E.GRAPH_EXEMPT, d(1), node=ROW, type="项目落点", reason="项目里没用到 InnoDB 行格式")
    script.add(E.GRAPH_EXEMPT, d(1), node=ROW, type="项目落点", reason="再说一次")
    assert replayed(script.events)["nodes"][ROW]["exemptions"] == ["项目落点"]
    base = lambda: replayed(script.events)
    refuse(base, raw(99, "graph.exempt", d(2), node=ROW, type="同一思想", reason="x"), "BAD_EVENT")
    refuse(base, raw(99, "graph.exempt", d(2), node=ROW, type="因果", reason=""), "BAD_EVENT")


# ── 卡片 ──────────────────────────────────────────────────────────────────


def test_card_add_and_revise() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.begin("DB-06", d(1))
    script.card(ROW, day=d(2))
    script.add(E.CARD_REVISE, d(3), id=f"{ROW}-1", back="5 字节，固定", source="骨架必说")
    assert replayed(script.events)["cards"][f"{ROW}-1"] == {
        "id": f"{ROW}-1",
        "node": ROW,
        "source": "骨架必说",
        "front": "记录头有几个字节？",
        "back": "5 字节，固定",
        "question": "DB-06",
        "created_day": d(2),
        "created_seq": 3,
        "revised_day": d(3),
        "revisions": 1,
        "content_revised_day": d(3),
        "content_revised_seq": 4,
    }
    base = lambda: replayed(script.events)
    new_card = {"id": "X-1", "node": ROW, "source": "误区", "front": "q", "back": "a"}
    refuse(base, raw(99, "card.add", d(4), card={**new_card, "id": f"{ROW}-1"}), "DUPLICATE")
    refuse(base, raw(99, "card.add", d(4), card={**new_card, "node": "不存在"}), "NOT_FOUND")
    refuse(base, raw(99, "card.add", d(4), card={**new_card, "source": "随便"}), "VOCAB")
    refuse(base, raw(99, "card.add", d(4), card={**new_card, "front": ""}), "BAD_EVENT")
    refuse(base, raw(99, "card.add", d(4), card=new_card, question="DB-99"), "NOT_FOUND")
    refuse(base, raw(99, "card.revise", d(4), id="不存在-1", back="x"), "NOT_FOUND")
    refuse(base, raw(99, "card.revise", d(4), id=f"{ROW}-1"), "BAD_EVENT")


def test_new_card_id_skips_used_numbers() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.node(CLUSTERED, d(0))
    script.node("A", d(0))
    script.node("A-B", d(0))
    script.card(ROW, f"{ROW}-1", d(1), question=None)
    script.card(ROW, f"{ROW}-3", d(1), question=None)
    script.card(CLUSTERED, f"{CLUSTERED}-1", d(1), question=None)
    script.card("A-B", "A-B-1", d(1), question=None)
    state = replayed(script.events)
    assert new_card_id(state, ROW) == f"{ROW}-2"
    assert new_card_id(state, CLUSTERED) == f"{CLUSTERED}-2"
    assert new_card_id(state, "A") == "A-1", "A-B-1 是另一个节点的卡，不能算到 A 头上"
    assert new_card_id(state, "还没有卡的节点") == "还没有卡的节点-1"


# ── 派生与判据 ────────────────────────────────────────────────────────────


def status_with(statuses: dict[str, str]) -> str:
    """给一个节点绑上若干处于指定状态的题，返回节点状态。"""
    script = Script()
    script.node(ROW, d(0))
    for question, target in statuses.items():
        script.begin(question, d(1))
        if target == "进行中":
            continue
        script.close(question, d(1))
        if target == "已通过":
            script.retest(question, d(2), main="正确")
        elif target == "需重学":
            for offset in (2, 3, 4):
                script.fail(question, d(offset))
    return node_status(replayed(script.events), ROW)


def test_node_status_is_derived_from_bound_questions() -> None:
    assert status_with({}) == "待学"
    assert status_with({"DB-06": "进行中"}) == "待学"
    assert status_with({"DB-06": "待复测"}) == "已学"
    assert status_with({"DB-06": "已通过"}) == "已通过"
    assert status_with({"DB-06": "需重学"}) == "需重学"
    assert status_with({"DB-06": "已通过", "DB-07": "待复测"}) == "已学"
    assert status_with({"DB-06": "已通过", "DB-07": "需重学"}) == "需重学"


def test_learned_node_ids_excludes_todo_nodes() -> None:
    script = Script()
    script.node("待学节点", d(0))
    script.begin("DB-06", d(1))
    script.close("DB-06", d(1))
    assert sorted(learned_node_ids(replayed(script.events))) == [ROW]


@pytest.mark.parametrize(
    "text, expected",
    [
        ("一行超 8KB 时行内给这列留什么？占多少字节？", True),
        ("那列在行内还留什么？留多少字节？值本身去哪了？", True),
        ("一行超 8KB 时那列在行内留多少字节", True),
        ("65535 限制的对象是整行还是这一列？", True),
        ("65535 限制的对象是整行还是这一列", False),  # 「还是」在陈述句里也常见，没有问号就不算
        ("重点还是溢出细节", False),
        ("如果忘了就看笔记", False),
        ("举例说明背压", False),
        ("何为溢出页", False),  # 带疑问词，但不够长
        ("溢出页何时产生", True),
        ("为何呢？", False),  # 不够长
        ("B+ 树三层能放多少行", True),
        ("重点：溢出细节", False),
        ("下次重点：65535 限制对象与比较方向", False),
        ("几乎所有人都答不全", False),
        ("—", False),
        ("为什么？", False),
        ("   ", False),
        ("", False),
        (None, False),
        (123, False),
    ],
)
def test_is_askable(text, expected) -> None:
    """能问出口的题：够长，并以问号结尾或带着疑问词。模糊的「重点」清单不算。"""
    assert is_askable(text) is expected


def test_wrap_up_counts_as_a_learning_day() -> None:
    result = replayed([raw(1, "session.wrap_up", d(0), note="今天到这"), raw(2, "session.wrap_up", d(0))])
    assert result["days"] == [d(0)]
    assert result["wrap_ups"] == [{"day": d(0), "note": "今天到这"}, {"day": d(0), "note": ""}]


# ── 学科地图的审定流转 ────────────────────────────────────────────────────


INIT = raw(1, "map.initialize", d(0), domains=[{"id": "d2", "name": "领域二"}])


def submit(section: str = "mysql", day: str | None = None, name: str = "MySQL 存储引擎") -> Event:
    return raw(99, "map.submit", day, section=section, domain="d2", name=name,
               draft={"name": name, "domain": "d2", "core_questions": ["DB-06"]})


def reviewed(section: str = "mysql", day: str | None = None) -> list[Event]:
    """走到「已复核」，复核提了两项。"""
    return [
        INIT,
        submit(section),
        raw(2, "map.discussed", day, section=section),
        raw(3, "map.reviewed", day, section=section, report="study/reviews/mysql.md",
            items=[{"id": "r1", "text": "补上Doublewrite"}, {"id": "r2", "text": "换场景题"}]),
    ]


def confirmed(section: str = "mysql", day: str | None = None) -> list[Event]:
    return reviewed(section, day) + [raw(4, "map.confirmed", day, section=section, decisions={"r1": "采纳", "r2": "否决"})]


def test_map_submit_creates_then_reopens_a_section() -> None:
    first = replayed([INIT, submit()])
    assert first["sections"]["mysql"] == {
        "id": "mysql", "name": "MySQL 存储引擎", "domain": "d2", "status": "草稿", "since_day": d(0),
        "report": None, "reviews": [], "confirmed_day": None, "reopenings": 0, "changes": 0, "change_log": [],
        "core_questions": ["DB-06"], "nodes": [], "question_map": {}, "dependencies": [],
    }
    assert first["map_revision"] == 2, "初始化一条、提交一条，地图改了两次"
    assert first["map_domains"] == [{"id": "d2", "name": "领域二"}]
    again = replayed([INIT, submit(), raw(2, "map.discussed", d(1), section="mysql"), submit("mysql", d(2), name="改了名字")])
    section = again["sections"]["mysql"]
    assert section["status"] == "草稿"
    assert section["name"] == "改了名字"
    assert section["reopenings"] == 1
    refuse(lambda: replayed([INIT, submit()]), raw(99, "map.submit", d(1), section="mysql", domain="d5", name="换领域"), "BAD_EVENT")
    # 没初始化就提交草稿：拒绝
    refuse(lambda: replay([]), submit(), "MAP_FLOW")
    # 坏结构进不了地图：节点缺名称
    refuse(lambda: replayed([INIT]), raw(99, "map.submit", d(1), section="bad", domain="d2", name="坏草稿",
                                draft={"name": "坏草稿", "domain": "d2", "nodes": [{"id": "N"}]}), "MAP_INVALID")


def test_map_flow_moves_forward_one_step_at_a_time() -> None:
    base = lambda: replayed([INIT, submit()])
    refuse(base, raw(99, "map.confirmed", d(1), section="mysql", decisions={}), "MAP_FLOW")
    refuse(base, raw(99, "map.reviewed", d(1), section="mysql", report="r.md", items=[]), "MAP_FLOW")
    assert replayed(reviewed())["sections"]["mysql"]["status"] == "已复核"
    record = replayed(reviewed())["sections"]["mysql"]
    assert record["report"] == "study/reviews/mysql.md"
    assert record["reviews"] == [
        {"id": "r1", "text": "补上Doublewrite", "decision": None, "decided_day": None},
        {"id": "r2", "text": "换场景题", "decision": None, "decided_day": None},
    ]
    final = replayed(confirmed())["sections"]["mysql"]
    assert final["status"] == "已确认"
    assert final["confirmed_day"] == d(0)
    assert [(review["decision"], review["decided_day"]) for review in final["reviews"]] == [("采纳", d(0)), ("否决", d(0))]
    # 已确认之后不能再讨论，也不能重新提交草稿。
    base = lambda: replayed(confirmed())
    refuse(base, raw(99, "map.discussed", d(1), section="mysql"), "MAP_FLOW")
    refuse(base, submit("mysql", d(1)), "MAP_FLOW")


def test_map_confirm_needs_a_decision_for_every_review_item() -> None:
    base = lambda: replayed(reviewed())
    refuse(base, raw(99, "map.confirmed", d(1), section="mysql", decisions={"r1": "采纳"}), "MAP_FLOW")
    refuse(base, raw(99, "map.confirmed", d(1), section="mysql", decisions={"r1": "采纳", "r2": "再想想"}), "VOCAB")
    refuse(base, raw(99, "map.confirmed", d(1), section="mysql", decisions={"r1": "采纳", "r2": "否决", "r9": "采纳"}), "BAD_EVENT")
    # 复核什么都没提：空的决定就能确认。
    quiet = [INIT, submit(), raw(2, "map.discussed", d(0), section="mysql"), raw(3, "map.reviewed", d(0), section="mysql", report="r.md", items=[])]
    assert replayed(quiet + [raw(4, "map.confirmed", d(0), section="mysql", decisions={})])["sections"]["mysql"]["status"] == "已确认"


def test_map_review_rejects_bad_items() -> None:
    base = lambda: replayed([INIT, submit(), raw(2, "map.discussed", d(0), section="mysql")])
    item = {"id": "r1", "text": "补上Doublewrite"}
    refuse(base, raw(99, "map.reviewed", d(1), section="mysql", report="r.md", items=[item, item]), "DUPLICATE")
    refuse(base, raw(99, "map.reviewed", d(1), section="mysql", report="r.md", items=[{"id": "r1"}]), "BAD_EVENT")
    refuse(base, raw(99, "map.reviewed", d(1), section="mysql", report="", items=[]), "BAD_EVENT")
    refuse(base, raw(99, "map.reviewed", d(1), section="mysql", report="r.md", items="r1"), "BAD_EVENT")


def test_map_change_confirmation_only_on_confirmed_sections() -> None:
    refuse(lambda: replayed(reviewed()), raw(99, "map.change_confirmed", d(1), section="mysql", proposal="p1", summary="加节点"), "MAP_FLOW")
    # 提案要先登记；登记期间不动内容
    proposal = raw(4, "map.propose", d(4), proposal={
        "id": "p1", "section": "mysql", "summary": "加两个机制节点",
        "changes": {"add_nodes": [{"id": "Doublewrite", "name": "Doublewrite", "sources": ["MySQL 官方文档"], "outside_bank": True}]},
    })
    waiting = replayed(confirmed() + [proposal])
    assert [node["id"] for node in waiting["sections"]["mysql"]["nodes"]] == []
    assert waiting["sections"]["mysql"]["status"] == "已确认", "提案待确认期间不影响已确认的状态"
    refuse(lambda: replayed(reviewed()), proposal, "MAP_FLOW")
    refuse(lambda: replayed(confirmed() + [proposal]), proposal, "DUPLICATE")
    change = raw(5, "map.change_confirmed", d(5), section="mysql", proposal="p1", summary="加两个机制节点")
    after = replayed(confirmed() + [proposal, change])
    section = after["sections"]["mysql"]
    assert [node["id"] for node in section["nodes"]] == ["Doublewrite"], "确认之后改动才并入"
    assert section["status"] == "已确认", "确认变更就是重新确认，不打回草稿"
    assert section["changes"] == 1
    assert section["change_log"] == [{"id": "p1", "summary": "加两个机制节点", "day": d(5)}]
    assert after["proposals"] == [], "提案确认之后从待确认列表里去掉"
    refuse(lambda: replayed(confirmed() + [proposal, change]), change, "NOT_FOUND")
    refuse(lambda: replayed(confirmed() + [proposal]), raw(5, "map.change_confirmed", d(5), section="mysql", proposal="p1", summary="摘要对不上"), "BAD_EVENT")
    dropped = replayed(confirmed() + [proposal, raw(5, "map.drop_proposal", d(5), proposal="p1")])
    assert dropped["proposals"] == [] and [node["id"] for node in dropped["sections"]["mysql"]["nodes"]] == []


def test_unknown_section_is_not_found() -> None:
    refuse(lambda: replay([]), raw(99, "map.discussed", d(0), section="nope"), "NOT_FOUND")
