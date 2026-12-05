"""engine 模块测试：在临时目录里把引擎的命令走一遍，落盘的文件也一并验证。"""

from datetime import datetime

import pytest

from poplar import jsonio
from poplar.engine import Engine, domain_report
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


def learned_with_cards(study, day: str) -> Engine:
    """一道题从开始到闭环，卡片凑够核心题的下限。"""
    engine = on(study, day)
    engine.begin("DB-06")
    for index in range(8):
        add_card(engine, f"机制{index}")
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
    result = restored.retest("DB-06", verdicts=[{"kind": "追问", "verdict": "正确", "point": "换场景"}], done=True)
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
    outcome = next_day.retest("DB-06", verdicts=[
        {"kind": "主问", "verdict": "正确"}, {"kind": "追问", "point": "溢出页", "verdict": "正确"},
    ], done=True)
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
        "history 回顾", "画板审计", "闪卡检查", "卡片数", "节点", "下一复测点",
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
    assert ready.retest("DB-06", verdicts=[{"kind": "主问", "verdict": "正确"}], done=True)["outcome"] == "通过"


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
    closed = engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert closed["question"]["fail_streak"] == 0
    assert engine.begin("DB-08")["question"]["status"] == "进行中", "重学闭环之后，同领域的题可以开始"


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
