"""engine 模块测试：在临时目录里把引擎的命令走一遍，落盘的文件也一并验证。"""

from datetime import datetime

import pytest

from poplar import jsonio
from poplar.engine import NOTEBOOK_TEXT_LIMIT, Engine, domain_report
from poplar.errors import EngineError
from support import ASKABLE

DOMAINS = [{"id": "d2", "name": "2 存储与消息中间件"}, {"id": "d5", "name": "5 网络与操作系统"}]
STORAGE = "2 存储与消息中间件"
BANK = {
    "schema": 1,
    "domains": DOMAINS,
    "questions": {
        "DB-06": {"title": "InnoDB 一行记录的存储结构", "tier": "核心", "domain": STORAGE, "domain_id": "d2", "type": "深挖", "followups": ["COMPACT 与 DYNAMIC 的区别"]},
        "DB-08": {"title": "单表数据量到多少要分表", "tier": "核心", "domain": STORAGE, "domain_id": "d2", "type": "场景", "followups": []},
        "DB-09": {"title": "页与区的结构", "tier": "普通", "domain": STORAGE, "domain_id": "d2", "type": "基础", "followups": []},
        "NW-01": {"title": "三次握手为什么不是两次", "tier": "核心", "domain": "5 网络与操作系统", "domain_id": "d5", "type": "深挖", "followups": []},
    },
}
CHECKS_OK = {"history": {"ok": True}, "canvas": {"ok": True}, "cards": {"ok": True}}
ROW, TREE, HANDSHAKE = "InnoDB行格式", "B+树容量与分表", "三次握手"
MYSQL = {
    "name": "MySQL 存储引擎", "domain": "d2", "core_questions": ["DB-06", "DB-08"],
    "nodes": [
        {"id": ROW, "name": ROW, "summary": "一句话", "sources": ["MySQL 官方文档"], "outside_bank": False},
        {"id": TREE, "name": TREE, "summary": "一句话", "sources": ["MySQL 官方文档"], "outside_bank": False},
    ],
    "question_map": {"DB-06": [ROW], "DB-08": [TREE]},
    "dependencies": [{"prerequisite": ROW, "node": TREE, "type": "前置"}],
}
TCP = {
    "name": "TCP", "domain": "d5", "core_questions": ["NW-01"],
    "nodes": [{"id": HANDSHAKE, "name": HANDSHAKE, "summary": "一句话", "sources": ["RFC 9293"], "outside_bank": False}],
    "question_map": {"NW-01": [HANDSHAKE]},
    "dependencies": [],
}
# 地图初始化一条事件；之后每个子领域走完提交、讨论、复核、确认，各四条事件。
MAP_EVENTS = 1 + 4 * 2


def on(study, day: str = "2026-11-28", checkin_days=()) -> Engine:
    """某一天的引擎：事件时间固定在这一天上午十点。"""
    moment = datetime.fromisoformat(f"{day}T10:00:00+08:00")
    return Engine(study, today=day, clock=lambda: moment, checkin_days=checkin_days)


@pytest.fixture()
def study(tmp_path):
    jsonio.write_json(tmp_path / "bank.json", BANK)
    return tmp_path


def events(study) -> int:
    return len(jsonio.read_jsonl(study / "events.jsonl"))


def test_remove_graph_node_preserves_history_and_rejects_references(study):
    engine = on(study)
    engine.node_create({"id": "甲", "name": "甲", "domain": STORAGE})
    engine.node_create({"id": "乙", "name": "乙", "domain": STORAGE})
    engine.edge_add("甲", "乙", "因果")
    engine.node_remove("甲")
    assert "甲" not in engine.state()["nodes"]
    assert engine.state()["edges"] == []
    assert jsonio.read_jsonl(study / "events.jsonl")[-1]["type"] == "graph.node_remove"
    engine.card_add("乙", source="误区", front="问题", back="答案")
    before = events(study)
    with pytest.raises(EngineError):
        engine.node_remove("乙")
    assert events(study) == before


def complete_map(study) -> Engine:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    for section_id, draft in (("mysql", MYSQL), ("tcp", TCP)):
        engine.map_submit(section_id, draft)
        engine.map_discuss(section_id)
        engine.map_review(section_id, [], f"study/reviews/{section_id}.md")
        engine.map_confirm(section_id, {})
    return engine


def add_card(engine: Engine, node_id: str, question: str | None = "DB-06", **options) -> dict:
    engine.node_create({"id": node_id, "name": node_id, "domain": STORAGE})
    return engine.card_add(node_id, source="误区", front=f"{node_id} 的卡面", back="答案", question_id=question, **options)


SPOKEN = "一行记录分四段：变长长度列表、NULL 位图、记录头、真实数据。记录头是解析的锚点。"
RETEST_MAIN = {"kind": "主问", "verdict": "正确"}
RETEST_FOLLOWUPS = [
    {"kind": "追问", "point": "溢出页", "verdict": "正确"},
    {"kind": "追问", "point": "切换行格式", "verdict": "正确"},
]
RETEST_VARIATION = "第二层把行格式从 DYNAMIC 换为 COMPACT，比较行内保留空间。"


def recite(engine: Engine, question: str = "DB-06", *, passed: bool = True, **options) -> dict:
    """记一次收尾复述。闭环之前至少要有一次，夹具默认记通过的那一次。"""
    return engine.recite(
        question, answer=SPOKEN, verdict="正确" if passed else "部分正确", passed=passed,
        corrections=[{"quote": "一行记录分四段", "verdict": "正确", "note": "顺序对"}], **options,
    )


def learned_with_cards(study, day: str) -> Engine:
    """一道题从开始到闭环，卡片凑够核心题的下限。"""
    engine = on(study, day)
    engine.begin("DB-06")
    for index in range(8):
        add_card(engine, f"机制{index}")
    recite(engine)
    engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], minutes=110, checks=CHECKS_OK)
    return engine


def complete_graph(engine: Engine, node_id: str) -> None:
    """把一个已学节点补到四项齐全。"""
    for other, kind in (("对比节点", "机制"), ("因果节点", "机制"), ("思想节点", "思想")):
        engine.node_create({"id": other, "name": other, "domain": STORAGE, "kind": kind})
    for target, edge_type in (("对比节点", "对比"), ("因果节点", "因果"), ("思想节点", "同一思想"), ("因果节点", "项目落点"), ("思想节点", "换条件")):
        engine.edge_add(node_id, target, edge_type, note="学员口述")
    engine.node_update(node_id, content={"evidence": True, "tradeoff": True, "skeleton": True}, note=f"知识图谱/{node_id}.md")


def test_status_before_the_map_exists(study) -> None:
    engine = on(study)
    status = engine.status()
    assert status["map"]["complete"] is False
    assert status["gates"]["ok"] is False
    assert status["gates"]["gaps"][0]["missing"] == ["学科地图还没有初始化"]
    assert status["domains"][0] == {"id": "d2", "name": STORAGE, "core": 2, "unlearned": 2, "active": 0, "pending": 0, "passed": 0, "relearn": 0}
    assert status["completion"] == {"passed": 0, "core": 3, "ratio": 0.0}
    assert status["queue"]["queue"] == []
    with pytest.raises(EngineError) as caught:
        engine.begin("DB-06")
    assert caught.value.code == "GATE_MAP"
    assert caught.value.details["gaps"][0]["gate"] == "学科地图"
    assert not (study / "events.jsonl").exists()


def test_learning_checkpoint_preserves_evidence_and_is_idempotent(study) -> None:
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    engine.verdict("DB-06", "主问", "部分正确", reason="漏了记录头")
    engine.hint("DB-06", "概念性")
    next_point = "从记录头的第二个追问继续。"
    for invalid in (None, " ", "第一个位置\n第二个位置", "字" * 301):
        with pytest.raises(EngineError, match="下次继续的位置") as error:
            engine.question_pause("DB-06", mode="learn", next_point=invalid)
        assert error.value.code == "BAD_CHECKPOINT"

    engine = on(study, "2026-11-26")
    before = events(study)
    saved = engine.question_pause("DB-06", mode="learn", next_point=f" {next_point} ")["question"]
    assert saved["checkpoint"] == {"next_point": next_point, "paused": True, "day": "2026-11-26"}
    assert engine.question_pause("DB-06", mode="learn", next_point=next_point)["question"] == saved
    with pytest.raises(EngineError) as error:
        engine.question_pause("DB-06", mode="learn", next_point="新位置")
    assert error.value.code == "TASK_PAUSED"
    assert events(study) == before + 1

    restored = on(study, "2026-11-27")
    assert restored.question("DB-06")["checkpoint"] == saved["checkpoint"]
    status = restored.status()
    assert status["active"] == [] and len(status["paused"]) == 1
    assert status["paused"][0] == {
        "question": "DB-06", "title": BANK["questions"]["DB-06"]["title"],
        "mode": "learn", "domain": STORAGE, "relearning": False, "checkpoint": saved["checkpoint"],
    }
    assert status["days"] == ["2026-11-25"], "暂存不冒充一次新学习"
    for keep_working in (
        lambda: restored.verdict("DB-06", "追问", "正确"),
        lambda: restored.hint("DB-06", "概念性"),
        lambda: restored.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW]),
    ):
        with pytest.raises(EngineError) as error:
            keep_working()
        assert error.value.code == "TASK_PAUSED"

    restored.begin("DB-08")
    with pytest.raises(EngineError) as error:
        restored.question_resume("DB-06", mode="learn")
    assert error.value.code == "TASK_IN_PROGRESS" and error.value.details["blockers"] == ["DB-08"]
    restored.question_pause("DB-08", mode="learn", next_point="还没作答，从主问继续。")
    before_resume = events(study)
    resumed = restored.question_resume("DB-06", mode="learn")["question"]
    assert restored.question_resume("DB-06", mode="learn")["question"] == resumed
    assert events(study) == before_resume + 1
    assert resumed["checkpoint"] == {**saved["checkpoint"], "paused": False}
    active = restored.verdict("DB-06", "追问", "正确", point="记录头")
    assert [point["verdict"] for point in active["question"]["attempt"]["verdicts"]] == ["部分正确", "正确"]
    assert len(active["question"]["attempt"]["hints"]) == 1


def test_retest_checkpoint_does_not_defer_or_finish_the_retest(study) -> None:
    complete_map(study)
    engine = learned_with_cards(study, "2026-11-25")
    with pytest.raises(EngineError) as error:
        engine.question_pause("DB-06", mode="retest", next_point="从主问继续。")
    assert error.value.code == "INVALID_STATE"
    engine.retest("DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}])
    engine.question_pause("DB-06", mode="retest", next_point="从换场景的追问继续。")

    restored = on(study, "2026-11-27")
    status = restored.status()
    assert status["paused"][0]["mode"] == "retest"
    assert status["queue"]["queue"] == []
    assert status["completion"]["passed"] == 0
    before = events(study)
    for args in ({"defer": True}, {"done": True}, {"verdicts": [{"kind": "追问", "verdict": "正确"}]}):
        with pytest.raises(EngineError) as error:
            restored.retest("DB-06", **args)
        assert error.value.code == "TASK_PAUSED"
    assert events(study) == before
    saved = restored.question("DB-06")
    assert saved["retest"]["main"]["verdict"] == "正确" and saved["retest"]["done"] is False
    assert saved["deferrals"] == [] and saved["fail_streak"] == 0

    restored.question_resume("DB-06", mode="retest")
    resumed = restored.status()
    assert resumed["paused"] == [] and resumed["queue"]["queue"][0]["kind"] == "进行中"
    result = restored.retest("DB-06", verdicts=RETEST_FOLLOWUPS, variation=RETEST_VARIATION, done=True)
    assert result["outcome"] == "通过" and result["question"]["checkpoint"] is None
    assert restored.status()["completion"]["passed"] == 1


def test_starting_another_learning_or_retest_requires_the_current_task_to_be_paused(study) -> None:
    complete_map(study)
    engine = learned_with_cards(study, "2026-11-25")
    complete_graph(engine, ROW)
    engine.begin("DB-08")
    before = events(study)
    first_verdict = [{"kind": "主问", "verdict": "正确"}]
    for start_other in (lambda: engine.begin("NW-01"), lambda: engine.retest("DB-06", verdicts=first_verdict)):
        with pytest.raises(EngineError) as error:
            start_other()
        assert error.value.code == "TASK_IN_PROGRESS" and error.value.details["blockers"] == ["DB-08"]
    assert events(study) == before

    engine.question_pause("DB-08", mode="learn", next_point="下次从主问作答继续。")
    engine.retest("DB-06", verdicts=first_verdict)
    with pytest.raises(EngineError) as error:
        engine.begin("NW-01")
    assert error.value.code == "TASK_IN_PROGRESS" and error.value.details["blockers"] == ["DB-06"]
    with pytest.raises(EngineError) as error:
        engine.question_resume("DB-08", mode="learn")
    assert error.value.code == "TASK_IN_PROGRESS" and error.value.details["blockers"] == ["DB-06"]


def test_begin_writes_event_snapshot_and_views(study) -> None:
    complete_map(study)
    engine = on(study)
    result = engine.begin("DB-06")
    assert result["question"]["status"] == "进行中"
    assert result["question"]["mechanisms"] == [{"id": ROW, "name": ROW, "section": "mysql", "status": "待学"}]
    assert events(study) == MAP_EVENTS + 1

    snapshot = jsonio.read_json(study / "state.json")
    assert snapshot["seq"] == MAP_EVENTS + 1
    assert snapshot["map"]["complete"] is True
    assert snapshot["domains"][0]["active"] == 1
    assert engine.snapshot() == snapshot
    status = engine.status()
    assert status["gates"]["ok"] is True
    assert [item["question"] for item in status["active"]] == ["DB-06"]
    assert status["wrapped_up"] is False
    assert status["today"] == "2026-11-28"


def test_begin_refuses_unknown_and_non_core_questions(study) -> None:
    complete_map(study)
    engine = on(study)
    for question, code in (("XX-99", "NOT_FOUND"), ("DB-09", "BAD_EVENT")):
        with pytest.raises(EngineError) as caught:
            engine.begin(question)
        assert caught.value.code == code
    assert events(study) == MAP_EVENTS


def test_pick_by_section_respects_domain_and_unknown_section(study) -> None:
    engine = complete_map(study)
    result = engine.pick(section_id="tcp")
    assert result["question"] == "NW-01"
    assert "gates" in result
    assert engine.pick(domain="d2", section_id="tcp")["question"] is None
    with pytest.raises(EngineError):
        engine.pick(section_id="不存在")


def test_pick_follows_bank_order_and_domain(study) -> None:
    complete_map(study)
    engine = on(study)
    first = engine.pick()
    assert first["question"] == "DB-06"
    assert first["title"] == "InnoDB 一行记录的存储结构"
    assert first["followups"] == ["COMPACT 与 DYNAMIC 的区别"]
    assert first["candidates"] == 3
    assert engine.pick("d5")["question"] == "NW-01"
    remote = engine.pick("5 网络与操作系统")
    assert remote["mechanisms"] == [{"id": HANDSHAKE, "name": HANDSHAKE, "section": "tcp", "status": "待学"}]
    engine.begin("DB-06")
    assert engine.pick()["question"] == "DB-08"
    assert engine.pick("不存在的领域") == {"question": None, "reason": "这个领域没有可出的核心题了", "blocked_domains": []}
    assert first["starred"] is False and first["interview_followups"] is None


def test_full_cycle_of_one_question(study) -> None:
    complete_map(study)
    engine = learned_with_cards(study, "2026-11-25")
    question = engine.question("DB-06")
    assert question["status"] == "待复测"
    assert question["attempt"]["result"] == "独立回答", "这个夹具没有记提示"
    assert question["cards"] == {"question": "DB-06", "tier": "核心", "count": 8, "min": 8, "max": 12, "ok": True}
    assert [node["status"] for node in question["nodes"]] == ["已学"]

    next_day = on(study, "2026-11-26")
    assert [(item["question"], item["kind"]) for item in next_day.status()["queue"]["queue"]] == [("DB-06", "必测")]
    outcome = next_day.retest("DB-06", verdicts=[RETEST_MAIN, *RETEST_FOLLOWUPS], variation=RETEST_VARIATION, done=True)
    assert outcome["outcome"] == "通过"
    assert outcome["question"]["status"] == "已通过"
    status = next_day.status()
    assert status["completion"] == {"passed": 1, "core": 3, "ratio": 0.3333}
    assert status["queue"]["queue"] == []
    assert status["domains"][0]["passed"] == 1

    next_day.revert("DB-06", "模拟面试", note="三层深挖第二层卡住")
    assert next_day.question("DB-06")["status"] == "待复测"
    assert next_day.status()["queue"]["queue"] == [], "被打回来当天不测"
    assert [item["question"] for item in on(study, "2026-11-27").status()["queue"]["queue"]] == ["DB-06"]


def test_hint_free_close_is_independent_but_still_retested(study) -> None:
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    for index in range(8):
        add_card(engine, f"机制{index}")
    recite(engine)
    result = engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert result["result"] == "独立回答"
    assert [item["question"] for item in on(study, "2026-11-26").status()["queue"]["queue"]] == ["DB-06"]


def test_close_lists_every_gap_and_writes_nothing(study) -> None:
    complete_map(study)
    engine = on(study)
    engine.begin("DB-06")
    with pytest.raises(EngineError) as caught:
        engine.close("DB-06", skeleton_ok=True, next_point="重点：溢出细节", nodes=[], checks={})
    assert caught.value.code == "CLOSE_GATE"
    assert [gap["item"] for gap in caught.value.details["gaps"]] == [
        "history 回顾", "画板审计", "闪卡检查", "卡片数", "节点", "下一复测点", "收尾复述",
    ]
    assert events(study) == MAP_EVENTS + 1
    assert engine.question("DB-06")["status"] == "进行中"
    with pytest.raises(EngineError) as caught:
        engine.close("DB-99", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert caught.value.code == "INVALID_STATE"
    with pytest.raises(EngineError) as caught:
        engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=["地图里也没有的节点"], checks=CHECKS_OK)
    assert caught.value.code == "NOT_FOUND"


def test_retest_waits_one_learning_day(study) -> None:
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    on(study, "2026-11-26").retest("DB-06", verdicts=[{"kind": "主问", "verdict": "部分正确"}], done=True, next_point="65535 限制的是整行还是这一列？")
    too_early = on(study, "2026-11-27")
    assert too_early.status()["queue"]["blocked"][0]["question"] == "DB-06"
    with pytest.raises(EngineError) as caught:
        too_early.retest("DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}], done=True)
    assert caught.value.code == "RETEST_TOO_EARLY"
    # 27 日打了卡，才算隔过一个学习日。
    ready = on(study, "2026-11-28", checkin_days=["2026-11-27"])
    assert [(item["question"], item["kind"]) for item in ready.status()["queue"]["queue"]] == [("DB-06", "旧题")]
    assert ready.retest("DB-06", verdicts=[RETEST_MAIN, *RETEST_FOLLOWUPS], variation=RETEST_VARIATION, done=True)["outcome"] == "通过"


def test_new_retest_requires_distinct_followups_and_a_changed_scenario(study) -> None:
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    engine = on(study, "2026-11-26")
    before = events(study)
    with pytest.raises(EngineError) as caught:
        engine.retest("DB-06", verdicts=[RETEST_MAIN], done=True)
    assert caught.value.code == "RETEST_GATE" and len(caught.value.details["gaps"]) == 2
    assert events(study) == before

    engine.retest("DB-06", verdicts=[RETEST_MAIN, RETEST_FOLLOWUPS[0]])
    with pytest.raises(EngineError) as caught:
        engine.retest("DB-06", verdicts=RETEST_FOLLOWUPS[:1], variation=RETEST_VARIATION, done=True)
    assert caught.value.code == "RETEST_GATE" and caught.value.details["followups"] == 1
    with pytest.raises(EngineError) as caught:
        engine.retest("DB-06", verdicts=RETEST_FOLLOWUPS[1:], variation="  ", done=True)
    assert caught.value.code == "RETEST_GATE" and caught.value.details["followups"] == 2
    assert events(study) == before + 1 and engine.question("DB-06")["fail_streak"] == 0
    engine.retest("DB-06", verdicts=RETEST_FOLLOWUPS[1:], variation=RETEST_VARIATION)
    engine.retest("DB-06", verdicts=[{"kind": "追问", "point": "项目用法", "verdict": "正确"}])
    with pytest.raises(EngineError) as caught:
        engine.retest("DB-06", verdicts=[{"kind": "追问", "point": "第四层", "verdict": "正确"}])
    assert caught.value.code == "RETEST_GATE" and events(study) == before + 3
    result = engine.retest("DB-06", done=True)
    assert result["outcome"] == "通过"
    assert on(study, "2026-11-27").question("DB-06")["retest"]["passed"] is True


@pytest.mark.parametrize("already_done", [False, True])
def test_retest_started_before_new_criteria_keeps_its_original_outcome(study, already_done) -> None:
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    engine = on(study, "2026-11-26")
    event = engine.journal.make("question.retest", {"question": "DB-06", "verdicts": [RETEST_MAIN], "done": already_done})
    engine.journal.append_all([event])
    if not already_done:
        assert engine.retest("DB-06", done=True)["outcome"] == "通过"
    retest = on(study, "2026-11-27").question("DB-06")["retest"]
    assert retest["passed"] is True and "criteria_version" not in retest


def test_relearn_needs_attribution_with_a_fresh_card_and_blocks_the_domain(study) -> None:
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    checkins = ["2026-11-27", "2026-11-29"]
    for day in ("2026-11-26", "2026-11-28", "2026-11-30"):
        result = on(study, day, checkin_days=checkins).retest("DB-06", verdicts=[
            {"kind": "主问", "verdict": "部分正确"}, {"kind": "追问", "point": "65535 比较方向", "verdict": "错误"},
        ], done=True, next_point="65535 的限制对象是什么，比较方向朝哪边？")
    assert result["question"]["status"] == "需重学"
    assert result["repeated_points"][0]["point"] == "65535 比较方向"

    engine = on(study, "2026-12-01", checkin_days=checkins)
    with pytest.raises(EngineError) as caught:
        engine.begin("DB-06")
    assert caught.value.code == "RELEARN_NEEDS_ATTRIBUTION"
    with pytest.raises(EngineError) as caught:
        engine.attribution("DB-06", "把比较方向记反了", ["机制0-1"])
    assert caught.value.code == "ATTRIBUTION_NEEDS_NEW_CARD", "需重学之前建的卡不算"
    fresh = add_card(engine, "本次补的节点")
    result = engine.attribution("DB-06", "把比较方向记反了", [fresh["card"]["id"]])
    assert len(result["failing_history"]) == 3

    complete_graph(engine, ROW)
    engine.begin("DB-06")
    assert engine.question("DB-06")["relearning"] is True
    with pytest.raises(EngineError) as caught:
        engine.begin("DB-08")
    assert caught.value.code == "RELEARN_BLOCKS_DOMAIN"
    engine.verdict("DB-06", "主问", "正确")
    recite(engine)
    closed = engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert closed["question"]["fail_streak"] == 0
    assert engine.begin("DB-08")["question"]["status"] == "进行中", "重学闭环之后，同领域的题可以开始"


def test_recite_keeps_the_spoken_answer_and_gates_the_close(study) -> None:
    """收尾复述：原话与逐句批改留在事件里，状态只记轮次与结论；没复述不能闭环，可以复述好几次。"""
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    for index in range(8):
        add_card(engine, f"机制{index}")
    with pytest.raises(EngineError) as caught:
        engine.close("DB-06", skeleton_ok=False, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert [gap["item"] for gap in caught.value.details["gaps"]] == ["收尾复述"]

    first = recite(engine, passed=False, note="取舍没说")
    assert first["recital"] == {
        "attempt": 1, "day": "2026-11-25", "seq": MAP_EVENTS + 18, "round": 1, "verdict": "部分正确", "passed": False, "backfill": False,
    }
    assert first["recital"]["seq"] == events(study)
    assert "没通过" in first["next"]
    # 最后一次没过，骨架就不能报通过。
    with pytest.raises(EngineError) as caught:
        engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert caught.value.code == "CLOSE_GATE" and "skeleton_ok" in caught.value.details["gaps"][0]["missing"][0]

    recite(engine, passed=True)
    result = engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert result["result"] == "独立回答"
    assert [item["round"] for item in result["question"]["attempt"]["recitals"]] == [1, 2]
    assert result["question"]["attempt"]["recitals"][-1]["passed"] is True

    kept = [record for record in jsonio.read_jsonl(study / "events.jsonl") if record["type"] == "question.recite"]
    assert [record["data"]["passed"] for record in kept] == [False, True]
    assert kept[0]["data"]["answer"] == SPOKEN and kept[0]["data"]["note"] == "取舍没说"
    assert kept[0]["data"]["corrections"] == [{"quote": "一行记录分四段", "verdict": "正确", "note": "顺序对"}]
    assert SPOKEN not in (study / "state.json").read_text(encoding="utf-8"), "原话不进状态快照"
    assert on(study, "2026-11-26").status()["days"] == ["2026-11-25"], "复述记在已经开始的那一天"


def test_recite_is_validated_and_can_backfill_a_closed_attempt(study) -> None:
    """复述的原话、判定、逐句批改都要合规；补录给已经闭环的学习追记，不改那次的结果，也不算新的学习活动。"""
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    engine = on(study, "2026-11-26")
    with pytest.raises(EngineError) as caught:
        engine.recite("DB-06", answer=SPOKEN, verdict="正确", passed=True, corrections=[{"quote": "x", "verdict": "正确", "note": "对"}])
    assert caught.value.code == "INVALID_STATE", "闭环之后不能按正常复述记"

    backfilled = recite(engine, backfill=True, attempt=1, day="2026-11-25", at="2026-11-25T16:20:00+08:00")
    assert backfilled["recital"] == {
        "attempt": 1, "day": "2026-11-25", "seq": events(study), "round": 2, "verdict": "正确", "passed": True, "backfill": True,
    }
    assert backfilled["recital"]["seq"] == MAP_EVENTS + 20
    question = engine.question("DB-06")
    assert question["status"] == "待复测" and question["attempt"]["result"] == "独立回答", "补录不改那次学习的结果"
    assert on(study, "2026-11-27", checkin_days=[]).status()["days"] == ["2026-11-25"]
    # 补录落在一个本来没有学习记录的日子，也不会把那天算成学习日。
    recite(engine, backfill=True, attempt=1, day="2026-11-24")
    assert on(study, "2026-11-27", checkin_days=[]).status()["days"] == ["2026-11-25"]

    # 收尾之后补录：当天的收尾记录不能被当成「又继续学」。
    engine.wrap_up(note="今天到这里")
    assert engine.status()["wrapped_up"] is True
    recite(engine, backfill=True, attempt=1, day="2026-11-26")
    assert engine.status()["wrapped_up"] is True

    for bad in (
        {"attempt": None}, {"attempt": 3}, {"attempt": True},
        {"day": "2026-11-31"}, {"at": "2026-11-25T16:20:00"}, {"day": "2026-11-25", "at": "不是时间"},
    ):
        with pytest.raises(EngineError) as caught:
            recite(engine, backfill=True, **bad)
        assert caught.value.code == "BAD_EVENT"
    with pytest.raises(EngineError) as caught:
        recite(engine, day="2026-11-25")
    assert caught.value.code == "BAD_EVENT", "不补录不能指定学习日"


def test_recite_rejects_malformed_input(study) -> None:
    """复述的原话、判定、结论、逐句批改都要合规；被拒的复述一条事件都不写。"""
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    for answer, verdict, passed, corrections, code in (
        ("", "正确", True, [{"quote": "x", "verdict": "正确", "note": "对"}], "BAD_EVENT"),
        (SPOKEN, "对", True, [{"quote": "x", "verdict": "正确", "note": "对"}], "VOCAB"),
        (SPOKEN, "错误", True, [{"quote": "x", "verdict": "错误", "note": "错"}], "BAD_EVENT"),
        (SPOKEN, "错误", False, [], "BAD_EVENT"),
        (SPOKEN, "正确", True, [{"quote": "", "verdict": "正确", "note": "对"}], "BAD_EVENT"),
        (SPOKEN, "正确", True, [{"quote": "x", "verdict": "正确", "note": ""}], "BAD_EVENT"),
        (SPOKEN, "正确", True, [{"quote": "x", "verdict": "对", "note": "对"}], "VOCAB"),
        (SPOKEN, "正确", "是", [{"quote": "x", "verdict": "正确", "note": "对"}], "BAD_EVENT"),
    ):
        before = events(study)
        with pytest.raises(EngineError) as caught:
            engine.recite("DB-06", answer=answer, verdict=verdict, passed=passed, corrections=corrections)
        assert caught.value.code == code
        assert events(study) == before, "被拒的复述一条事件都不写"
    assert engine.question("DB-06")["attempt"]["recitals"] == []


def test_annotate_adds_the_spoken_answer_to_an_earlier_verdict(study) -> None:
    """补录原话：给已有的判定补上当时问了什么、学员怎么答的。不改状态，同一条可以再补，后补的盖先补的。"""
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    recorded = engine.verdict("DB-06", "追问", "部分正确", point="varchar 上限", reason="没取整", ask="varchar(n) 的 n 最大是多少？", answer="两万多吧")
    assert recorded["question"]["attempt"]["verdicts"][0] == {
        "day": "2026-11-25", "kind": "追问", "point": "varchar 上限", "verdict": "部分正确", "reason": "没取整",
    }, "原话不进状态"
    target = jsonio.read_jsonl(study / "events.jsonl")[-1]["seq"]
    assert jsonio.read_jsonl(study / "events.jsonl")[-1]["data"]["ask"] == "varchar(n) 的 n 最大是多少？"

    for bad in (
        {"target": 999999}, {"target": "1"}, {"target": True},
        {"target": MAP_EVENTS, "ask": "问", "answer": "答"}, {"target": target},
        {"target": target, "ask": " ", "answer": ""}, {"target": target, "answer": "答", "index": 0},
    ):
        before = events(study)
        with pytest.raises(EngineError) as caught:
            engine.annotate("DB-06", **bad)
        assert caught.value.code in ("BAD_EVENT", "NOT_FOUND")
        assert events(study) == before

    state = engine.state()
    first = engine.annotate("DB-06", target=target, ask="varchar(n) 的 n 最大是多少？", answer="两万多吧")
    assert first["annotated"] == {"seq": target, "type": "question.verdict", "day": "2026-11-25"}
    engine.annotate("DB-06", target=target, answer="大概是两万多个字符")
    after = engine.state()
    assert {key: value for key, value in after.items() if key != "seq"} == {key: value for key, value in state.items() if key != "seq"}, "补录只多出事件，不改状态"
    records = [record for record in jsonio.read_jsonl(study / "events.jsonl") if record["type"] == "question.annotate"]
    assert [record["data"]["answer"] for record in records] == ["两万多吧", "大概是两万多个字符"]
    assert all(record["day"] == "2026-11-25" for record in records), "补录跟那条判定记在同一天"

    # 复测事件带好几条判定，要用 index 指明补的是哪一条。
    for index in range(8):
        add_card(engine, f"机制{index}")
    recite(engine)
    engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    on(study, "2026-11-26").retest("DB-06", verdicts=[RETEST_MAIN, *RETEST_FOLLOWUPS], variation=RETEST_VARIATION, done=True)
    multi = jsonio.read_jsonl(study / "events.jsonl")[-1]["seq"]
    with pytest.raises(EngineError) as caught:
        engine.annotate("DB-06", target=multi, answer="答")
    assert caught.value.code == "BAD_EVENT" and caught.value.details["count"] == 3
    done = engine.annotate("DB-06", target=multi, index=1, ask="行溢出怎么处理？", answer="留 20 字节指针")
    assert done["annotated"] == {"seq": multi, "type": "question.retest", "day": "2026-11-26"}
    last = jsonio.read_jsonl(study / "events.jsonl")[-1]["data"]
    assert last == {"question": "DB-06", "target": multi, "ask": "行溢出怎么处理？", "answer": "留 20 字节指针", "index": 1}
    # 指明了 index 的补录记在复测那天，不是补录这一刻。
    assert jsonio.read_jsonl(study / "events.jsonl")[-1]["day"] == "2026-11-26"


def test_notebook_marks_hides_and_revises_records_without_touching_the_state(study) -> None:
    """笔记本标注：打标记、隐藏、改文字都是往后追加事件；学习状态一点不变，也不多算学习日。"""
    complete_map(study)
    engine = on(study, "2026-11-25")
    engine.begin("DB-06")
    engine.verdict("DB-06", "追问", "部分正确", point="varchar 上限", reason="没取整", ask="varchar(n) 的 n 最大是多少？", answer="两万多吧")
    verdict_seq = events(study)
    recite(engine)
    recital_seq = events(study)
    for index in range(8):
        add_card(engine, f"机制{index}")
    engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    before = engine.state()

    # 整道题不带 target；单条记录用自己的事件序号。标记去空白、去重。
    marked = on(study, "2026-11-27").notebook_mark(question_id="DB-06", marks=["重点", " 面试前再看 ", "重点", ""])
    assert marked["record"] == {"question": "DB-06"} and marked["marks"] == ["重点", "面试前再看"]
    assert engine.notebook_mark(target=verdict_seq, question_id="DB-06", marks=["易错"])["record"] == {
        "seq": verdict_seq, "type": "question.verdict",
    }
    hidden = engine.notebook_hide(target=recital_seq, question_id="DB-06")
    assert hidden["record"] == {"seq": recital_seq, "type": "question.recite"} and hidden["hidden"] is True
    revised = engine.notebook_revise(target=verdict_seq, question_id="DB-06", field="answer", text="65535 个字符")
    assert revised["restored"] is False and revised["field"] == "answer"
    engine.notebook_revise(target=recital_seq, question_id="DB-06", field="corrections.0.note", text="顺序对，但没提记录头")
    assert engine.notebook_revise(target=verdict_seq, question_id="DB-06", field="answer")["restored"] is True, "text 留空是恢复原文"
    assert engine.notebook_hide(target=recital_seq, question_id="DB-06", hidden=False)["hidden"] is False

    notes = [record for record in jsonio.read_jsonl(study / "events.jsonl") if record["type"].startswith("notebook.")]
    assert [(record["type"], record["data"]) for record in notes] == [
        ("notebook.mark", {"question": "DB-06", "marks": ["重点", "面试前再看"]}),
        ("notebook.mark", {"question": "DB-06", "target": verdict_seq, "marks": ["易错"]}),
        ("notebook.hide", {"question": "DB-06", "target": recital_seq, "hidden": True}),
        ("notebook.revise", {"question": "DB-06", "target": verdict_seq, "field": "answer", "text": "65535 个字符"}),
        ("notebook.revise", {"question": "DB-06", "target": recital_seq, "field": "corrections.0.note", "text": "顺序对，但没提记录头"}),
        ("notebook.revise", {"question": "DB-06", "target": verdict_seq, "field": "answer", "restore": True}),
        ("notebook.hide", {"question": "DB-06", "target": recital_seq, "hidden": False}),
    ]
    assert notes[0]["day"] == "2026-11-27", "标注整道题记在标注的这一天"
    assert all(record["day"] == "2026-11-25" for record in notes[1:]), "标注一条记录记在那条记录所在的学习日"

    after = engine.state()
    assert {key: value for key, value in after.items() if key != "seq"} == {key: value for key, value in before.items() if key != "seq"}, "标注只多出事件，不改状态"
    assert on(study, "2026-11-28", checkin_days=[]).status()["days"] == ["2026-11-25"], "标注不算学习活动，不多出学习日"
    # 收尾之后标注：不能被当成「又继续学」。
    engine.wrap_up(note="今天到这里")
    wrap_seq = events(study)
    assert engine.status()["wrapped_up"] is True
    engine.notebook_hide(question_id="DB-06")
    assert engine.status()["wrapped_up"] is True

    # 复测事件一条带好几条判定，要用 index 指明；当天收尾备注不属于某道题，不带题号。
    on(study, "2026-11-26").retest("DB-06", verdicts=[RETEST_MAIN, *RETEST_FOLLOWUPS], variation=RETEST_VARIATION, done=True)
    multi = events(study)
    done = on(study, "2026-11-28").notebook_revise(target=multi, question_id="DB-06", index=1, field="answer", text="留 20 字节指针")
    assert done["record"] == {"seq": multi, "type": "question.retest", "index": 1}
    assert jsonio.read_jsonl(study / "events.jsonl")[-1]["data"] == {
        "question": "DB-06", "target": multi, "index": 1, "field": "answer", "text": "留 20 字节指针",
    }
    note = on(study, "2026-11-28").notebook_revise(target=wrap_seq, field="note", text="今天到这里，明天复测")
    assert note["record"] == {"seq": wrap_seq, "type": "session.wrap_up"}
    last = jsonio.read_jsonl(study / "events.jsonl")[-1]
    assert last["data"] == {"question": "", "target": wrap_seq, "field": "note", "text": "今天到这里，明天复测"}
    assert last["day"] == "2026-11-25"

    late = on(study, "2026-11-28")
    for bad in (
        {"marks": ["重点"]},                                                   # 整道题和单条记录都没指明
        {"question_id": "DB-08", "marks": ["重点"]},                           # 这道题还没学过
        {"question_id": "DB-06", "target": 999999, "marks": ["重点"]},
        {"question_id": "DB-06", "target": MAP_EVENTS, "marks": ["重点"]},      # 地图事件不是学习记录
        {"question_id": "DB-06", "target": "1", "marks": ["重点"]},
        {"question_id": "DB-06", "target": True, "marks": ["重点"]},
        {"target": verdict_seq, "marks": ["重点"]},                            # 没给题号
        {"question_id": "DB-08", "target": verdict_seq, "marks": ["重点"]},    # 不是这道题的记录
        {"question_id": "DB-06", "target": verdict_seq, "index": 0, "marks": ["重点"]},
        {"question_id": "DB-06", "target": multi, "marks": ["重点"]},          # 复测没给 index
        {"question_id": "DB-06", "target": multi, "index": 3, "marks": ["重点"]},
        {"question_id": "DB-06", "target": wrap_seq, "marks": ["重点"]},       # 当天备注不属于某道题
        {"question_id": "DB-06", "marks": "重点"},
        {"question_id": "DB-06", "marks": [1]},
        {"question_id": "DB-06", "marks": ["一二三四五六七八九十十一十二三"]},
        {"question_id": "DB-06", "marks": ["重\n点"]},
        {"question_id": "DB-06", "marks": list("abcdefg")},
    ):
        count = events(study)
        with pytest.raises(EngineError) as caught:
            late.notebook_mark(**bad)
        assert caught.value.code in ("BAD_EVENT", "NOT_FOUND"), bad
        assert events(study) == count, f"被拒的标注一条事件都不写：{bad}"
    count = events(study)
    with pytest.raises(EngineError) as caught:
        late.notebook_hide(question_id="DB-06", hidden="yes")
    assert caught.value.code == "BAD_EVENT" and events(study) == count
    for bad in (
        {"question_id": "DB-06", "field": "answer", "text": "改"},                     # 没指明哪条记录
        {"target": verdict_seq, "question_id": "DB-06", "field": "", "text": "改"},
        {"target": verdict_seq, "question_id": "DB-06", "field": "verdict", "text": "正确"},   # 判定的档位不能改
        {"target": verdict_seq, "question_id": "DB-06", "field": "passed", "text": "true"},
        {"target": recital_seq, "question_id": "DB-06", "field": "reason", "text": "改"},
        {"target": recital_seq, "question_id": "DB-06", "field": "corrections.5.note", "text": "改"},
        {"target": verdict_seq, "question_id": "DB-06", "field": "corrections.0.note", "text": "改"},  # 只有收尾复述有逐句批改
        {"target": multi, "question_id": "DB-06", "field": "answer", "text": "改"},    # 复测没给 index
        {"target": wrap_seq, "question_id": "DB-06", "field": "note", "text": "改"},
        {"target": verdict_seq, "question_id": "DB-06", "field": "answer", "text": "字" * (NOTEBOOK_TEXT_LIMIT + 1)},
    ):
        with pytest.raises(EngineError) as caught:
            late.notebook_revise(**bad)
        assert caught.value.code in ("BAD_EVENT", "NOT_FOUND"), bad
        assert events(study) == count, f"被拒的修订一条事件都不写：{bad}"


def test_second_question_waits_for_the_graph(study) -> None:
    complete_map(study)
    learned_with_cards(study, "2026-11-25")
    engine = on(study, "2026-11-26")
    with pytest.raises(EngineError) as caught:
        engine.begin("DB-08")
    assert caught.value.code == "GATE_GRAPH"
    assert [gap["gate"] for gap in caught.value.details["gaps"]] == ["知识体系"]
    assert "连通" in caught.value.details["gaps"][0]["missing"][0]
    complete_graph(engine, ROW)
    assert engine.begin("DB-08")["question"]["status"] == "进行中"


def test_graph_commands(study) -> None:
    complete_map(study)
    engine = on(study)
    engine.node_create({"id": "A", "name": "甲", "domain": STORAGE, "summary": "一句话"})
    engine.node_create({"id": "I", "name": "背压", "kind": "思想", "domain": STORAGE})
    engine.node_update("A", content={"evidence": True}, note="知识图谱/甲.md")
    engine.edge_add("A", "I", "同一思想", note="学员自己的类比")
    engine.breakpoint_add("A", "取舍", note="复测重点")
    assert engine.exempt("A", "项目落点", "项目里没用到")["node"]["exemptions"] == ["项目落点"]
    node = next(item for item in engine.graph_check()["nodes"] if item["id"] == "A")
    assert node["content"] == {"evidence": True, "tradeoff": False, "skeleton": False}
    assert node["breakpoints"] == ["取舍"]
    assert node["status"] == "待学"
    assert engine.graph_check()["ok"] is True, "待学节点不查四项"
    engine.breakpoint_clear("A", "取舍")
    with pytest.raises(EngineError) as caught:
        engine.edge_add("A", "I", "同一思想")
    assert caught.value.code == "DUPLICATE"
    engine.edge_remove("I", "A", "同一思想")
    assert engine.graph_check()["edges"] == []
    with pytest.raises(EngineError) as caught:
        engine.node_update("不存在", name="x")
    assert caught.value.code == "NOT_FOUND"
    with pytest.raises(EngineError) as caught:
        engine.node_create({"id": "A", "name": "重复", "domain": STORAGE})
    assert caught.value.code == "DUPLICATE"


def test_bind_pulls_a_node_in_from_the_map(study) -> None:
    complete_map(study)
    engine = on(study)
    engine.begin("DB-06")
    result = engine.bind("DB-06", TREE)
    assert result["node"]["name"] == TREE
    assert result["node"]["questions"] == ["DB-06"]
    assert engine.state()["nodes"][TREE]["section"] == "mysql"
    with pytest.raises(EngineError) as caught:
        engine.bind("DB-06", "地图里也没有的节点")
    assert caught.value.code == "NOT_FOUND"


def test_card_budget(study) -> None:
    complete_map(study)
    engine = on(study)
    engine.begin("DB-06")
    for index in range(12):
        add_card(engine, f"节点{index}")
    with pytest.raises(EngineError) as caught:
        engine.card_add("节点0", source="骨架必说", front="q", back="a", question_id="DB-06")
    assert caught.value.code == "CARD_BUDGET"
    revised = engine.card_revise("节点0-1", back="改写后的答案")
    assert revised["card"]["revisions"] == 1, "改写不占预算"
    engine.node_create({"id": "不挂题的节点", "name": "不挂题的节点", "domain": STORAGE})
    with pytest.raises(EngineError) as caught:
        engine.card_add("不挂题的节点", source="骨架必说", front="q", back="a", due_count=61)
    assert "停发新卡" in caught.value.message
    assert engine.card_add("不挂题的节点", source="骨架必说", front="q", back="a", due_count=60)["card"]["id"] == "不挂题的节点-1"
    with pytest.raises(EngineError) as caught:
        engine.card_add("节点0", source="随便", front="q", back="a")
    assert caught.value.code == "VOCAB"


def test_map_workflow_and_proposals(study) -> None:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("mysql", {})
    assert caught.value.code == "MAP_FLOW"
    engine.map_submit("mysql", MYSQL)
    engine.map_discuss("mysql")
    engine.map_review("mysql", [{"id": "r1", "text": "补 Doublewrite"}, {"id": "r2", "text": "换场景题"}], "study/reviews/mysql.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("mysql", {"r1": "采纳"})
    assert caught.value.code == "MAP_FLOW"
    assert caught.value.details["missing"] == ["r2"]
    engine.map_confirm("mysql", {"r1": "采纳", "r2": "否决"})
    assert engine.map_summary()["complete"] is False, "TCP 那个领域还没确认"
    assert engine.map_summary()["domains"][0]["confirmed"] is True

    engine.map_submit("tcp", {**TCP, "question_map": {}})
    engine.map_discuss("tcp")
    engine.map_review("tcp", [], "study/reviews/tcp.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("tcp", {})
    assert caught.value.code == "MAP_INVALID"
    assert "NW-01 没有映射到机制节点" in str(caught.value.details["gaps"])
    engine.map_submit("tcp", TCP)
    assert engine.map_section("tcp")["review"]["status"] == "草稿", "重新提交后回到草稿"
    engine.map_discuss("tcp")
    engine.map_review("tcp", [], "study/reviews/tcp.md")
    assert engine.map_confirm("tcp", {})["map"]["complete"] is True

    with pytest.raises(EngineError) as caught:
        engine.map_submit("mysql", MYSQL)
    assert caught.value.code == "MAP_FLOW", "已确认的子领域要走变更提案"

    before = events(study)
    engine.map_propose({
        "id": "p1", "section": "mysql", "summary": "加 Doublewrite", "day": "2026-11-28",
        "changes": {"add_nodes": [{"id": "Doublewrite", "name": "Doublewrite", "summary": "一句话", "sources": ["MySQL 官方文档"], "outside_bank": True}]},
    })
    assert events(study) == before + 1, "提案是一条事件：内容随事件走，丢了能从事件重建"
    assert "Doublewrite" not in [node["id"] for node in engine.curriculum_map()["sections"]["mysql"]["nodes"]], "待确认期间不改已确认的内容"
    assert engine.status()["map"]["pending_changes"] == [{"id": "p1", "section": "mysql", "summary": "加 Doublewrite", "day": "2026-11-28"}]
    assert engine.status()["map"]["complete"] is True, "待确认的变更不阻断学习"
    assert engine.status()["gates"]["ok"] is True

    confirmed = engine.map_change_confirm("p1")
    assert events(study) == before + 2
    assert "Doublewrite" in [node["id"] for node in confirmed["section"]["content"]["nodes"]]
    assert confirmed["section"]["review"]["changes"] == 1
    assert confirmed["map"]["pending_changes"] == []
    assert confirmed["map"]["complete"] is True
    assert confirmed["map"]["revision"] == engine.map_summary()["revision"]

    engine.map_propose({"id": "p2", "section": "mysql", "summary": "空提案", "day": "2026-11-28", "changes": {}})
    assert engine.map_drop_proposal("p2") == {"dropped": "p2", "pending_changes": 0}
    with pytest.raises(EngineError) as caught:
        engine.map_change_confirm("p2")
    assert caught.value.code == "NOT_FOUND"

    revision = engine.map_summary()["revision"]
    with pytest.raises(EngineError) as caught:
        engine.map_submit("extra", {**TCP, "name": "HTTP", "question_map": {"NW-01": [ROW]}})
    assert caught.value.code == "MAP_INVALID", "映射到了别的子领域的节点"
    # 之后是提案、确认变更、再提一条、撤回，各一条事件；这次不合规的提交一条都不写。
    assert events(study) == before + 4, "内容不合规：事件和地图都不写"
    assert engine.map_summary()["revision"] == revision


def test_noncore_question_can_be_mapped_without_claiming_it_as_core(study) -> None:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    draft = {**MYSQL, "question_map": {**MYSQL["question_map"], "DB-09": [ROW]}}
    submitted = engine.map_submit("mysql", draft)
    assert submitted["section"]["gaps"] == []
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    engine.map_confirm("mysql", {})
    assert [node["id"] for node in engine.question("DB-09")["mechanisms"]] == [ROW]
    assert engine.map_summary()["counts"]["mapped"] == 2
    # 重放既有事件仍能恢复普通题映射。
    assert [node["id"] for node in on(study).question("DB-09")["mechanisms"]] == [ROW]

    # 同一普通题在不同子领域重复映射仍是错误。
    duplicate = {**TCP, "question_map": {**TCP["question_map"], "DB-09": [HANDSHAKE]}}
    engine.map_submit("tcp", duplicate)
    assert "DB-09 的映射出现在多个子领域" in str(engine.map_section("tcp")["gaps"])
    engine.map_discuss("tcp")
    engine.map_review("tcp", [], "study/reviews/tcp.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("tcp", {})
    assert caught.value.code == "MAP_INVALID"


def test_unknown_mapped_question_and_noncore_core_claim_are_rejected(study) -> None:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    draft = {**MYSQL, "core_questions": [*MYSQL["core_questions"], "DB-09"],
             "question_map": {**MYSQL["question_map"], "DB-09": [ROW], "XX-99": [ROW]}}
    engine.map_submit("mysql", draft)
    gaps = str(engine.map_section("mysql")["gaps"])
    assert "DB-09 不是核心题" in gaps
    assert "XX-99 不在题库里" in gaps
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("mysql", {})
    assert caught.value.code == "MAP_INVALID"


def test_confirmed_map_change_accepts_noncore_but_rejects_unknown(study) -> None:
    engine = complete_map(study)
    engine.map_propose({"id": "normal", "section": "mysql", "summary": "关联普通题", "changes": {"map": {"DB-09": [ROW]}}})
    assert engine.map_change_confirm("normal")["map"]["complete"] is True
    assert [node["id"] for node in engine.question("DB-09")["mechanisms"]] == [ROW]
    engine.map_propose({"id": "unknown", "section": "mysql", "summary": "未知题", "changes": {"map": {"XX-99": [ROW]}}})
    with pytest.raises(EngineError) as caught:
        engine.map_change_confirm("unknown")
    assert caught.value.code == "MAP_INVALID"


def test_confirmed_map_add_core_validates_bank_and_other_sections(study) -> None:
    engine = complete_map(study)
    bank = jsonio.read_json(study / "bank.json")
    bank["questions"]["DB-10"] = {**bank["questions"]["DB-06"], "title": "新核心题"}
    jsonio.write_json(study / "bank.json", bank)
    engine.map_propose({"id": "add", "section": "mysql", "summary": "新增核心题", "changes": {"add_core_questions": ["DB-10"], "map": {"DB-10": [ROW]}}})
    assert engine.map_change_confirm("add")["map"]["complete"] is True
    assert "DB-10" in on(study).map_section("mysql")["content"]["core_questions"]
    for key, question in (("unknown", "XX-99"), ("duplicate", "NW-01"), ("noncore", "DB-09")):
        engine.map_propose({"id": key, "section": "mysql", "summary": "无效核心题", "changes": {"add_core_questions": [question], "map": {question: [ROW]}}})
        with pytest.raises(EngineError):
            engine.map_change_confirm(key)
        engine.map_drop_proposal(key)


def test_duplicate_core_claim_blocks_each_section_confirmation(study) -> None:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    engine.map_submit("mysql", MYSQL)
    engine.map_submit("tcp", {**TCP, "core_questions": ["NW-01", "DB-06"],
                              "question_map": {**TCP["question_map"], "DB-06": [HANDSHAKE]}})
    for section in ("mysql", "tcp"):
        assert "DB-06 被多个子领域认领" in str(engine.map_section(section)["gaps"])
        engine.map_discuss(section)
        engine.map_review(section, [], f"study/reviews/{section}.md")
        with pytest.raises(EngineError) as caught:
            engine.map_confirm(section, {})
        assert caught.value.code == "MAP_INVALID"


def test_duplicate_core_claim_with_only_one_mapping_blocks_both_sections(study) -> None:
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    engine.map_submit("mysql", MYSQL)
    # 第二个子领域只认领 DB-06，不建立映射；仍须拦住两边的确认。
    engine.map_submit("tcp", {**TCP, "core_questions": ["NW-01", "DB-06"]})
    assert "DB-06" not in engine.map_section("tcp")["content"]["question_map"]
    for section in ("mysql", "tcp"):
        assert "DB-06 被多个子领域认领" in str(engine.map_section(section)["gaps"])
        engine.map_discuss(section)
        engine.map_review(section, [], f"study/reviews/{section}.md")
        with pytest.raises(EngineError) as caught:
            engine.map_confirm(section, {})
        assert caught.value.code == "MAP_INVALID"


def test_wrap_up_and_snapshot(study) -> None:
    engine = on(study, checkin_days=["2026-11-26"])
    assert engine.wrap_up(note="今天到这") == {"today": "2026-11-28", "days": ["2026-11-26", "2026-11-28"]}
    assert engine.status()["wrapped_up"] is True
    assert engine.snapshot()["seq"] == 1
    stale = jsonio.read_json(study / "state.json")
    stale["seq"] = stale["source"]["seq"] = 0
    jsonio.write_json(study / "state.json", stale)
    fresh = engine.snapshot()
    assert fresh["seq"] == 1, "快照落后于事件日志时现算一份"
    assert jsonio.read_json(study / "state.json")["seq"] == 1, "顺手把落后的快照补上"
    (study / "state.json").unlink()
    assert engine.snapshot()["seq"] == 1, "快照文件丢了也能从事件重建"


def test_domain_report_counts_core_questions_of_the_bank() -> None:
    empty = {"questions": {}, "nodes": {}, "cards": {}, "noncore": [], "sections": [], "wrap_ups": [], "days": [], "edges": []}
    assert domain_report(empty, BANK) == [
        {"id": "d2", "name": STORAGE, "core": 2, "unlearned": 2, "active": 0, "pending": 0, "passed": 0, "relearn": 0},
        {"id": "d5", "name": "5 网络与操作系统", "core": 1, "unlearned": 1, "active": 0, "pending": 0, "passed": 0, "relearn": 0},
    ]
    state = {**empty, "questions": {"DB-06": {"status": "已通过"}, "DB-09": {"status": "进行中"}}}
    report = {row["id"]: row for row in domain_report(state, BANK)}
    assert report["d2"] == {"id": "d2", "name": STORAGE, "core": 2, "unlearned": 1, "active": 0, "pending": 0, "passed": 1, "relearn": 0}
    assert report["d5"]["unlearned"] == 1
