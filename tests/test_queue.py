"""queue 模块测试：必测、进行中、旧题、隔次、上限、顺延、少开新题。"""

from poplar.queue import build, cooldown_blocker, elapsed_learning_days, last_learning_day
from poplar.vocab import EventType as E
from support import ASKABLE, Script, d, replayed

STORAGE = "存储与消息"


def closed_at(script: Script, question: str, day: str) -> None:
    """一道题在某一天闭环（用过一次提示）。"""
    script.begin(question, day)
    script.verdict(question, day)
    script.hint(question, day)
    script.close(question, day)


def ids(result: dict) -> list[tuple[str, str]]:
    return [(item["question"], item["kind"]) for item in result["queue"]]


def test_learning_day_helpers() -> None:
    days = ["2026-11-25", "2026-11-26", "2026-11-27"]
    assert last_learning_day(days, "2026-11-28") == "2026-11-27"
    assert last_learning_day(days, "2026-11-27") == "2026-11-26", "今天自己是学习日也不算"
    assert last_learning_day(days, "2026-11-25") is None
    assert last_learning_day([], "2026-11-28") is None
    assert elapsed_learning_days(days, "2026-11-26", "2026-11-26") == 0
    assert elapsed_learning_days(days, "2026-11-26", "2026-11-27") == 1
    assert elapsed_learning_days(days, "2026-11-26", "2026-11-28") == 2, "今天还没成为学习日，也按即将成为算"
    assert elapsed_learning_days(["2026-11-25"], "2026-11-25", "2026-12-10") == 1, "中间没有学习日，隔了再多天也算第 1 个"


def test_first_retest_of_a_closed_question_is_required() -> None:
    script = Script()
    closed_at(script, "DB-08", d(5))
    result = build(replayed(script.events), d(6))
    assert ids(result) == [("DB-08", "必测")]
    assert result["queue"][0]["why"] == f"{d(5)} 闭环之后还没有复测过"
    assert result["queue"][0]["points"] == [ASKABLE]
    assert result["queue"][0]["last"] == d(5)
    assert result["queue"][0]["tier"] == "核心"
    assert result["queue"][0]["streak"] == 0
    assert result["last_day"] == d(5)
    assert result["deferred"] == [] and result["fewer_new"] == 0 and result["blocked"] == []


def test_independent_answer_still_gets_one_retest() -> None:
    """口径 6：独立回答的题闭环后也要复测一次，不再有「独立回答就不进队列」的漏洞。"""
    script = Script()
    script.begin("DB-06", d(0))
    script.close("DB-06", d(0))
    state = replayed(script.events)
    assert state["questions"]["DB-06"]["attempts"][-1]["result"] == "独立回答"
    assert ids(build(state, d(1))) == [("DB-06", "必测")]


def test_migration_scene() -> None:
    """迁移后的样子：DB-08 必测，DB-06 带一条进行中的复测。"""
    script = Script()
    closed_at(script, "DB-06", "2026-11-25")
    script.fail("DB-06", "2026-11-26")
    closed_at(script, "DB-08", "2026-11-26")
    script.retest("DB-06", "2026-11-27", main="部分正确", followups=[("65535 比较方向", "正确"), ("行头税", "部分正确")], done=False)
    state = replayed(script.events, checkin_days=["2026-11-25", "2026-11-26"])
    result = build(state, "2026-11-28")
    assert ids(result) == [("DB-06", "进行中"), ("DB-08", "必测")], "进行中的排最前，且不受隔次限制"
    assert state["days"] == ["2026-11-25", "2026-11-26", "2026-11-27"]


def test_failed_retest_waits_one_learning_day() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    script.fail("DB-06", d(1))
    state = replayed(script.events, checkin_days=[d(2)])
    for today in (d(1), d(2)):
        result = build(state, today)
        assert result["queue"] == []
        assert result["blocked"] == [{"question": "DB-06", "tier": "核心", "domain": STORAGE, "why": f"{d(1)} 复测未通过，跳过下一个学习日再测", "last": d(0)}]
    result = build(state, d(3))
    assert ids(result) == [("DB-06", "旧题")]
    assert result["queue"][0]["why"] == f"{d(1)} 复测未通过"
    assert result["queue"][0]["last"] == d(1)
    assert result["queue"][0]["streak"] == 1


def test_cooldown_counts_learning_days_not_calendar_days() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    script.fail("DB-06", d(1))
    state = replayed(script.events)  # 学习日只有 d0、d1
    assert build(state, d(9))["blocked"][0]["question"] == "DB-06", "隔了 8 个自然日但没隔过一个学习日"
    state = replayed(script.events, checkin_days=[d(3)])
    assert ids(build(state, d(9))) == [("DB-06", "旧题")]


def test_cooldown_blocker_directly() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    state = replayed(script.events)
    question = state["questions"]["DB-06"]
    assert cooldown_blocker(state, question, d(1)) is None, "还没复测过的题不用等"
    script.fail("DB-06", d(1))
    state = replayed(script.events)
    question = state["questions"]["DB-06"]
    assert cooldown_blocker(state, question, d(2)) is not None
    script.retest("DB-06", d(2), main="正确", done=False)
    state = replayed(script.events)
    assert cooldown_blocker(state, state["questions"]["DB-06"], d(2)) is None, "没做完的复测不用等"


def test_old_questions_capped_at_two_oldest_first() -> None:
    script = Script()
    for question, day in [("DB-06", d(0)), ("DB-07", d(0)), ("DB-08", d(1)), ("DB-09", d(2))]:
        closed_at(script, question, day)
    script.fail("DB-07", d(3))
    script.fail("DB-06", d(4))
    script.fail("DB-09", d(4))
    script.fail("DB-08", d(5))
    state = replayed(script.events, checkin_days=[d(6)])
    result = build(state, d(10))
    assert [item["question"] for item in result["queue"]] == ["DB-07", "DB-06"], "最久没测的优先，同一天按题号"
    assert result["fewer_new"] == 0


def test_overflow_defers_tail_and_suggests_fewer_new_questions() -> None:
    script = Script()
    for question, day in [("DB-06", d(0)), ("DB-07", d(1)), ("DB-08", d(2))]:
        closed_at(script, question, day)
    for question, day in [("RD-01", d(0)), ("RD-02", d(1)), ("RD-03", d(2))]:
        closed_at(script, question, day)
        script.fail(question, d(3))
    state = replayed(script.events, checkin_days=[d(4)])
    result = build(state, d(10))
    # 3 道必测 + 3 道旧题：旧题先砍到 2 道，总数还是 5，再顺延 1 道。
    assert ids(result) == [("DB-06", "必测"), ("DB-07", "必测"), ("DB-08", "必测"), ("RD-01", "旧题")]
    assert [item["question"] for item in result["deferred"]] == ["RD-02"]
    assert result["fewer_new"] == 1
    assert result["total"] == 4


def test_required_are_never_deferred_but_still_suggest_fewer_new() -> None:
    script = Script()
    for offset in range(5):
        closed_at(script, f"DB-0{offset + 1}", d(offset))
    result = build(replayed(script.events), d(9))
    assert result["total"] == 5
    assert len(result["queue"]) == 5
    assert result["deferred"] == []
    assert result["fewer_new"] == 1


def test_explicit_deferral_hides_today_and_makes_it_required_next_day() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    script.add(E.QUESTION_RETEST, d(1), question="DB-06", defer=True, note="今天时间不够")
    state = replayed(script.events, checkin_days=[d(2)])
    today = build(state, d(1))
    assert today["queue"] == []
    assert [(item["question"], item["kind"]) for item in today["postponed"]] == [("DB-06", "已顺延")]
    result = build(state, d(2))
    assert ids(result) == [("DB-06", "必测")]
    assert result["queue"][0]["why"] == f"{d(1)} 顺延过来"


def test_reverted_question_is_required_from_the_next_learning_day() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    script.retest("DB-06", d(1), main="正确")
    script.add(E.QUESTION_REVERT, d(5), question="DB-06", reason="模拟面试")
    state = replayed(script.events, checkin_days=[d(6)])
    assert build(state, d(5))["blocked"][0]["why"] == f"{d(5)} 才被打回来，下一个学习日再测"
    result = build(state, d(6))
    assert ids(result) == [("DB-06", "必测")]
    assert result["queue"][0]["why"] == f"{d(5)} 因模拟面试被打回来"
    assert result["queue"][0]["last"] == d(1)


def test_only_pending_questions_enter_the_queue() -> None:
    script = Script()
    script.begin("DB-06", d(0))  # 进行中
    closed_at(script, "DB-07", d(0))
    script.retest("DB-07", d(1), main="正确")  # 已通过
    script.add(E.QUESTION_PASS_NONCORE, d(1), question="DB-09", tier="普通")
    result = build(replayed(script.events), d(9))
    assert result["queue"] == []
    assert set(result) == {"today", "last_day", "queue", "deferred", "capped", "fewer_new", "blocked", "postponed", "total"}


def test_points_carry_both_close_and_retest_hints() -> None:
    script = Script()
    closed_at(script, "DB-06", d(0))
    script.fail("DB-06", d(1))
    state = replayed(script.events, checkin_days=[d(2)])
    item = build(state, d(3))["queue"][0]
    assert item["points"] == [ASKABLE]
