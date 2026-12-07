"""2026-11-28 全面审查的回归测试：引擎公共接口这一层。

每条测试对应主文档第八节「2026-11-28 全面审查」清单里的一项，docstring 里写了编号。
夹具沿用 test_engine.py。
"""

from __future__ import annotations

import json

import pytest

from poplar import jsonio
from poplar.engine import Engine
from poplar.errors import EngineError
from support import ASKABLE
from test_engine import (  # noqa: F401  study 是夹具
    BANK, CHECKS_OK, MYSQL, ROW, TCP, add_card, complete_map, learned_with_cards, on, recite, study,
)

STORAGE = "2 存储与消息中间件"


def code_of(call) -> str:
    with pytest.raises(EngineError) as caught:
        call()
    return caught.value.code


# ── 学科地图（清单 1—6）─────────────────────────────────────────────────────


def test_a_proposal_that_breaks_the_map_is_refused(study) -> None:
    """清单 2：变更提案确认时要过机器校验。解除核心题的映射、删掉被别的子领域依赖的节点，都会带来新缺口。"""
    engine = complete_map(study)
    engine.map_propose({"id": "bad-map", "section": "mysql", "summary": "解除 DB-06 的映射", "changes": {"unmap": ["DB-06"]}})
    with pytest.raises(EngineError) as caught:
        engine.map_change_confirm("bad-map")
    assert caught.value.code == "MAP_INVALID"
    assert any("DB-06" in item for gap in caught.value.details["gaps"] for item in gap["missing"])
    assert "DB-06" in engine.curriculum_map()["sections"]["mysql"]["question_map"], "地图不变"
    assert engine.status()["map"]["pending_changes"], "提案还留着，可以改了再确认或撤回"

    # tcp 的某个机制依赖 mysql 的机制；从 mysql 里删掉它，tcp 的依赖就悬空了。
    engine.map_propose({"id": "cross", "section": "tcp", "summary": "tcp 依赖 InnoDB行格式", "changes": {
        "add_dependencies": [{"prerequisite": ROW, "node": TCP["nodes"][0]["id"], "type": "前置"}],
    }})
    engine.map_change_confirm("cross")
    engine.map_propose({"id": "drop", "section": "mysql", "summary": "删掉 InnoDB行格式", "changes": {"remove_nodes": [ROW]}})
    with pytest.raises(EngineError) as caught:
        engine.map_change_confirm("drop")
    assert caught.value.code == "MAP_INVALID"
    assert "InnoDB行格式" in [node["id"] for node in engine.curriculum_map()["sections"]["mysql"]["nodes"]]


def test_map_commands_reject_bad_identifiers_and_out_of_bank_questions(study) -> None:
    """清单 3、4、6：地图节点要过标识规则、要有名称；题目映射只认题库里的核心题。"""
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    bad_node = {"id": "a/b", "name": "斜杠节点", "sources": ["x"]}
    assert code_of(lambda: engine.map_submit("mysql", {**MYSQL, "nodes": [bad_node]})) == "MAP_INVALID"
    assert code_of(lambda: engine.map_submit("mysql", {**MYSQL, "nodes": [{"id": "没名字"}]})) == "MAP_INVALID"
    assert code_of(lambda: engine.map_submit("mysql", {**MYSQL, "question_map": {"DB-06": ["别的子领域的节点"]}})) == "MAP_INVALID", "映射到了本子领域没有的节点"
    engine.map_submit("mysql", {**MYSQL, "question_map": {**MYSQL["question_map"], "XX-99": [ROW]}})
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("mysql", {})
    assert any("XX-99" in item for gap in caught.value.details["gaps"] for item in gap["missing"]), "题库外的题号不算被映射"
    engine.map_submit("mysql", {**MYSQL, "nodes": [{**node, "summary": ""} for node in MYSQL["nodes"]]})
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    with pytest.raises(EngineError) as caught:
        engine.map_confirm("mysql", {})
    assert caught.value.code == "MAP_INVALID"
    assert any("缺一句话" in item for gap in caught.value.details["gaps"] for item in gap["missing"]), "清单 6：机制节点缺一句话"


def test_a_domain_without_sections_keeps_the_map_incomplete(study) -> None:
    """清单 5：题库里有五个领域，只确认了其中四个，地图不算完整。"""
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    engine.map_submit("mysql", MYSQL)
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    engine.map_confirm("mysql", {})
    engine.map_submit("tcp", TCP)
    engine.map_discuss("tcp")
    engine.map_review("tcp", [], "study/reviews/tcp.md")
    engine.map_confirm("tcp", {})
    summary = engine.map_summary()
    assert summary["complete"] is True

    more = {**BANK, "domains": BANK["domains"] + [{"id": "d9", "name": "9 还没有子领域的领域"}]}
    jsonio.write_json(study / "bank.json", more)
    engine.map_initialize()  # 重复初始化：只补上新领域，已有的不动
    summary = engine.map_summary()
    assert summary["complete"] is False
    assert any("d9" in item or "还没有子领域" in item for gap in summary["gaps"] for item in gap["missing"])
    assert summary["counts"]["confirmed"] == 2, "重复初始化不清空已有的地图"


def test_repeated_initialize_leaves_the_map_untouched(study) -> None:
    """清单 10：map_initialize 重复调用不清空地图，也不多记事件。"""
    engine = complete_map(study)
    before = len(engine.journal.read())
    revision = engine.map_summary()["revision"]
    engine.map_initialize()
    engine.map_initialize()
    assert len(engine.journal.read()) == before
    assert engine.map_summary()["revision"] == revision
    assert engine.map_summary()["complete"] is True


# ── 取题与门禁（清单 10、17、26）─────────────────────────────────────────────


def test_pick_follows_the_bank_order_not_alphabetical(tmp_path) -> None:
    """清单 10：题库顺序和题号字典序不一样时，按题库顺序取。星标与追问原样带出。"""
    bank = {
        "schema": 1,
        "domains": [{"id": "d5", "name": "网络"}, {"id": "d2", "name": "存储"}],
        "questions": {
            "NW-01": {"title": "三次握手", "tier": "核心", "domain": "网络", "domain_id": "d5", "followups": "为什么不是两次；为什么不是四次", "starred": True},
            "DB-06": {"title": "行格式", "tier": "核心", "domain": "存储", "domain_id": "d2", "followups": "varchar 上限", "starred": False},
        },
    }
    jsonio.write_json(tmp_path / "bank.json", bank)
    engine = Engine(tmp_path, today="2026-11-28")
    first = engine.pick()
    assert first["question"] == "NW-01"
    assert first["starred"] is True
    assert first["followups"] == "为什么不是两次；为什么不是四次", "追问是字符串原文，不会被拆成单个字"


def test_pick_skips_a_domain_that_is_relearning(study) -> None:
    """清单 17：同领域有题正在重学时，取题跳过这个领域，并说明原因。"""
    complete_map(study)
    learned_with_cards(study, "2026-11-20")
    for fail_day, filler_day in (("22", "23"), ("24", "25"), ("26", "27")):
        on(study, f"2026-11-{fail_day}").retest("DB-06", done=True, next_point=ASKABLE, verdicts=[{"kind": "主问", "verdict": "部分正确"}])
        on(study, f"2026-11-{filler_day}").wrap_up(note="隔出一个学习日")
    add_card(on(study, "2026-11-27"), "新机制")
    on(study, "2026-11-27").attribution("DB-06", "记录头没记住", ["新机制-1"])
    engine = on(study, "2026-11-28")
    engine.begin("DB-06")  # 重学开始，同领域被阻断
    assert engine.pick("d2") == {"question": None, "reason": "「2 存储与消息中间件」有题正在重学，闭环之前不能开新题", "blocked_domains": [STORAGE]}
    assert engine.pick("d5")["question"] == "NW-01"
    assert engine.pick()["question"] == "NW-01", "不带领域时也跳过被阻断的领域"


def test_relearning_a_question_does_not_pass_the_gates_again(study) -> None:
    """清单 26：两道门禁只挡新题。重学是同一道题的继续，节点还没补全也能重新开始。"""
    complete_map(study)
    learned_with_cards(study, "2026-11-20")
    for fail_day, filler_day in (("22", "23"), ("24", "25"), ("26", "27")):
        on(study, f"2026-11-{fail_day}").retest("DB-06", done=True, next_point=ASKABLE, verdicts=[{"kind": "主问", "verdict": "部分正确"}])
        on(study, f"2026-11-{filler_day}").wrap_up(note="隔出一个学习日")
    engine = on(study, "2026-11-27")
    assert engine.graph_check()["ok"] is False, "前提：这道题的节点四项还不全"
    assert code_of(lambda: engine.begin("DB-08")) == "GATE_GRAPH", "开别的题仍然被门禁挡住"
    add_card(engine, "新机制")
    engine.attribution("DB-06", "记录头没记住", ["新机制-1"])
    assert engine.begin("DB-06")["question"]["status"] == "进行中"


# ── 入参校验（清单 19—24）───────────────────────────────────────────────────


def test_identifiers_with_surrounding_spaces_are_stripped_everywhere(study) -> None:
    """清单 20：题号、节点标识带首尾空格时先去空白，卡片上限绕不过去。"""
    engine = complete_map(study)
    engine.node_create({"id": " InnoDB行格式 ", "name": "行格式", "domain": STORAGE})
    assert [node["id"] for node in engine.graph_check()["nodes"]] == ["InnoDB行格式"]
    assert code_of(lambda: engine.node_create({"id": "InnoDB行格式", "name": "重复", "domain": STORAGE})) == "DUPLICATE"
    engine.begin(" DB-06 ")
    for index in range(12):
        add_card(engine, f"机制{index}", question=" DB-06 ")
    with pytest.raises(EngineError) as caught:
        engine.card_add("机制0", source="误区", front="q", back="a", question_id=" DB-06 ")
    assert caught.value.code == "CARD_BUDGET"
    assert engine.question(" DB-06 ")["cards"]["count"] == 12


def test_pass_noncore_checks_the_bank_and_the_question_can_then_carry_cards(study) -> None:
    """清单 21：留痕以题库为准：核心题不能留痕，不在题库的题号被拒；留过痕的普通题可以挂 1—2 张卡。"""
    engine = on(study)
    assert code_of(lambda: engine.pass_noncore("DB-06")) == "BAD_EVENT"
    assert code_of(lambda: engine.pass_noncore("XX-99")) == "NOT_FOUND"
    assert engine.pass_noncore("DB-09", note="顺带问了页结构") == {"question": "DB-09", "tier": "普通", "day": "2026-11-28"}
    assert code_of(lambda: engine.card_add("机制", source="误区", front="q", back="a", question_id="DB-09")) == "NOT_FOUND", "节点还没建"
    engine.node_create({"id": "机制", "name": "机制", "domain": STORAGE})
    first = engine.card_add("机制", source="误区", front="q", back="a", question_id="DB-09")
    assert first["budget"] == {"question": "DB-09", "tier": "普通", "count": 1, "min": 1, "max": 2, "ok": True}
    engine.card_add("机制", source="误区", front="q2", back="a2", question_id="DB-09")
    assert code_of(lambda: engine.card_add("机制", source="误区", front="q3", back="a3", question_id="DB-09")) == "CARD_BUDGET"
    assert engine.status()["noncore"] == 1


def test_hint_and_verdict_are_recorded_and_validated(study) -> None:
    """覆盖缺口：hint、verdict 在引擎层的往返与词表校验。"""
    complete_map(study)
    engine = on(study)
    engine.begin("DB-06")
    assert code_of(lambda: engine.hint("DB-06", "随便")) == "VOCAB"
    assert code_of(lambda: engine.verdict("DB-06", "主问", "对")) == "VOCAB"
    assert code_of(lambda: engine.verdict("DB-06", "随便", "正确")) == "VOCAB"
    recorded = engine.verdict(" DB-06 ", "主问", "部分正确", reason="漏了记录头")
    assert recorded["question"]["attempt"]["verdicts"] == [
        {"day": "2026-11-28", "kind": "主问", "point": "主问", "verdict": "部分正确", "reason": "漏了记录头"},
    ]
    engine.hint("DB-06", "策略性", note="往左倒着读")
    for index in range(8):
        add_card(engine, f"机制{index}")
    recite(engine)
    closed = engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=CHECKS_OK)
    assert closed["result"] == "提示后回答"
    # 原话跟着判定事件走：问了什么、学员怎么答的，都在日志里。
    verdicts = [record for record in jsonio.read_jsonl(study / "events.jsonl") if record["type"] == "question.verdict"]
    assert "ask" in verdicts[0]["data"] and "answer" in verdicts[0]["data"]


def test_contradictory_check_results_do_not_pass_the_close_gate(study) -> None:
    """清单 19：检查结果写了 ok 为 true 却带着缺项或违规数，是自相矛盾，不算过。"""
    engine = complete_map(study)
    engine.begin("DB-06")
    for index in range(8):
        add_card(engine, f"机制{index}")
    recite(engine)
    contradictory = [
        {"history": {"ok": True, "missing": ["一句话结论"]}, "canvas": {"ok": True}, "cards": {"ok": True}},
        {"history": {"ok": True}, "canvas": {"ok": True, "violations": 3}, "cards": {"ok": True}},
        {"history": {"ok": True}, "canvas": {"ok": True}, "cards": {"ok": True, "violations": -1}},
    ]
    for checks in contradictory:
        with pytest.raises(EngineError) as caught:
            engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=checks)
        assert caught.value.code == "CLOSE_GATE"
        assert len(caught.value.details["gaps"]) == 1
    assert code_of(lambda: engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks=[1])) == "BAD_EVENT"
    assert engine.close("DB-06", skeleton_ok=True, next_point=ASKABLE, nodes=[ROW], checks={
        "history": {"ok": True}, "canvas": {"ok": True, "violations": 0}, "cards": {"ok": True, "missing": []},
    })["result"] == "独立回答"


def test_card_add_validates_due_count(study) -> None:
    """清单 24：到期卡数必须是非负整数。"""
    engine = on(study)
    engine.node_create({"id": "机制", "name": "机制", "domain": STORAGE})
    for bad in ("5", -1, True):
        assert code_of(lambda: engine.card_add("机制", source="误区", front="q", back="a", due_count=bad)) == "BAD_EVENT"
    assert engine.card_add("机制", source="误区", front="q", back="a", due_count=60)["card"]["id"] == "机制-1"
    assert code_of(lambda: engine.card_add("机制", source="误区", front="q", back="a", due_count=61)) == "CARD_BUDGET"


def test_out_of_vocab_tier_in_the_bank_is_a_clean_engine_error(tmp_path) -> None:
    """清单 24：题库里的层级不在词表时，报的是引擎错误，不是词表模块的裸异常。"""
    bank = {"schema": 1, "domains": [{"id": "d2", "name": "存储"}], "questions": {
        "DB-06": {"title": "t", "tier": "重点", "domain": "存储", "domain_id": "d2"},
        "DB-09": {"title": "t", "tier": "重点", "domain": "存储", "domain_id": "d2"},
    }}
    jsonio.write_json(tmp_path / "bank.json", bank)
    engine = Engine(tmp_path, today="2026-11-28")
    assert code_of(lambda: engine.begin("DB-06")) == "VOCAB"
    assert code_of(lambda: engine.pass_noncore("DB-09")) == "VOCAB"


def test_retest_rejects_malformed_verdicts_and_blank_events(study) -> None:
    """清单 24：复测的入参形状不对时是引擎错误；什么都没记的复测事件被拒。"""
    engine = complete_map(study)
    learned_with_cards(study, "2026-11-20")
    engine = on(study, "2026-11-23")
    assert code_of(lambda: engine.retest("DB-06", verdicts=["正确"])) == "BAD_EVENT"
    assert code_of(lambda: engine.retest("DB-06")) == "BAD_EVENT"
    assert engine.retest("DB-06", defer=True, note="今天没时间")["question"]["status"] == "待复测"
    assert engine.status()["queue"]["queue"] == []


def test_attribution_validates_its_card_list(study) -> None:
    """清单 24：归因引用的卡片写成列表，每一项是合法标识。"""
    engine = on(study)
    assert code_of(lambda: engine.attribution("DB-06", "分析", "InnoDB行格式-1")) == "BAD_EVENT"
    assert code_of(lambda: engine.attribution("DB-06", "分析", [""])) == "BAD_EVENT"


def test_wrapped_up_flag_is_cleared_by_later_learning(study) -> None:
    """清单 17：收尾之后又继续学，今日视图不再显示「已收尾」。"""
    complete_map(study)
    learned_with_cards(study, "2026-11-28")
    engine = on(study)
    engine.wrap_up(note="今天到这里")
    assert engine.status()["wrapped_up"] is True
    engine.retest("DB-06", defer=True)
    assert engine.status()["wrapped_up"] is False


def test_graph_commands_return_the_canonical_node(study) -> None:
    """清单 7：节点标识带首尾空白时，事件里存的是去空白后的值，返回的视图也对得上；重试不会误报重复。"""
    engine = on(study)
    created = engine.node_create({"id": "  InnoDB行格式  ", "name": "行格式", "domain": STORAGE})
    assert created["node"]["id"] == ROW
    assert engine.node_update(" InnoDB行格式 ", summary="一句话")["node"]["summary"] == "一句话"
    other = engine.node_create({"id": "聚簇索引", "name": "聚簇索引", "domain": STORAGE})["node"]["id"]
    assert engine.edge_add(" InnoDB行格式 ", other, "对比")["edge"]["from"] == ROW
    assert engine.exempt(" InnoDB行格式 ", "项目落点", "项目里没用到")["node"]["exemptions"] == ["项目落点"]
    assert code_of(lambda: engine.node_update(ROW, id="改名")) == "BAD_EVENT"
