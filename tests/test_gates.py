"""gates 模块测试：两道门禁、闭环门槛、七项小节清单。"""

from poplar import gates
from poplar.graph import check_all
from support import ASKABLE, NODE, Script, d, replayed

ROW = "InnoDB行格式"
ALL_CHECKS_OK = {"history": {"ok": True}, "canvas": {"ok": True}, "cards": {"ok": True}}
EIGHT_CARDS = [f"节点{index}" for index in range(8)]


def test_begin_gates_pass_when_map_and_graph_are_complete() -> None:
    assert gates.begin_gaps(map_summary={"complete": True, "gaps": []}, graph_check={"ok": True, "gaps": []}) == []


def test_map_gate_carries_every_gap_with_its_rule_and_fix() -> None:
    """地图的每条缺口原样带出：属于哪条规则、哪个子领域、怎么补，都留给调用方和模型。"""
    gaps = gates.begin_gaps(
        map_summary={"complete": False, "gaps": [
            {"rule": 4, "missing": ["mysql 现在是「草稿」"], "section": "mysql", "how_to_fix": "走完确认"},
            {"rule": 1, "missing": ["DB-08 没有映射到机制节点"], "section": "tcp", "how_to_fix": "补映射"},
        ]},
        graph_check={"ok": True, "gaps": []},
    )
    assert gaps == [
        {"gate": "学科地图", "missing": ["mysql 现在是「草稿」"], "rule": 4, "section": "mysql", "how_to_fix": "走完确认"},
        {"gate": "学科地图", "missing": ["DB-08 没有映射到机制节点"], "rule": 1, "section": "tcp", "how_to_fix": "补映射"},
    ]
    # 不完整却没有列出缺口：不能当成没有缺口放行。
    vague = gates.begin_gaps(map_summary={"complete": False}, graph_check={"ok": True, "gaps": []})
    assert len(vague) == 1 and vague[0]["gate"] == "学科地图"
    assert gates.begin_gaps(map_summary={"complete": True}, graph_check={"ok": True}) == []


def test_graph_gate_lists_what_each_node_lacks() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.close("DB-06", d(0), nodes=[NODE])  # 已学，但四项都缺
    gaps = gates.begin_gaps(map_summary={"complete": True, "gaps": []}, graph_check=check_all(replayed(script.events)))
    assert [gap["gate"] for gap in gaps] == ["知识体系"]
    assert gaps[0]["missing"] == [
        f"{ROW}：连通（至少一条连接）",
        f"{ROW}：关系（因果：还没有；对比：还没有；换条件：还没有；项目落点：还没有）",
        f"{ROW}：内容（依据（官方文档或源码出处）：未齐全；代价与反面：未齐全；作答骨架：未齐全）",
    ]
    assert gaps[0]["gaps"][0]["how_to_fix"]


def test_both_gates_can_fail_at_once() -> None:
    gaps = gates.begin_gaps(
        map_summary={"complete": False, "gaps": [{"rule": 4, "missing": ["还没有初始化"]}]},
        graph_check={"ok": False, "gaps": [{"node": ROW, "item": "连通", "missing": ["至少一条连接"]}]},
    )
    assert [gap["gate"] for gap in gaps] == ["学科地图", "知识体系"]


def ready_to_close(recited: bool = True) -> dict:
    script = Script()
    script.begin("DB-06", d(0))
    script.cards(EIGHT_CARDS, d(1))
    if recited:
        script.recite("DB-06", d(1))
    return replayed(script.events)


def test_close_gates_pass_with_all_checks_ok() -> None:
    state = ready_to_close()
    question = state["questions"]["DB-06"]
    assert gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK) == []
    assert gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK, skeleton_ok=True) == []


def test_close_gates_require_every_local_check_to_pass_explicitly() -> None:
    state = ready_to_close()
    question = state["questions"]["DB-06"]

    def items(checks) -> list[str]:
        return [gap["item"] for gap in gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=checks)]

    assert items({}) == ["history 回顾", "画板审计", "闪卡检查"]
    assert items({"history": {"ok": False, "missing": ["一句话结论", "追问链问题清单"]}, "canvas": {"ok": True}, "cards": {"ok": True}}) == ["history 回顾"]
    assert items({"history": {"ok": True}, "canvas": {"ok": True}, "cards": {"violations": 0}}) == ["闪卡检查"], "没写 ok 就不算通过"
    missing = gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks={"history": {"ok": False, "missing": ["一句话结论"]}})
    assert missing[0]["missing"] == ["一句话结论"]
    assert gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks={"canvas": {"ok": False}})[0]["missing"] == ["没有做这项检查，或检查没有通过"]


def test_close_gates_list_every_gap_at_once() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    state = replayed(script.events)
    gaps = gates.close_gaps(state=state, question=state["questions"]["DB-06"], nodes=[], next_point="重点：溢出细节", checks=ALL_CHECKS_OK)
    assert [gap["item"] for gap in gaps] == ["卡片数", "节点", "下一复测点", "收尾复述"]
    assert gaps[0]["missing"] == ["DB-06 现有 0 张，预算 8—12 张，还差 8 张"]
    assert gaps[1]["missing"] == ["至少要绑定一个机制节点"]
    assert "能直接问出口" in gaps[2]["missing"][0]
    assert "study_recite" in gaps[3]["missing"][0]


def test_close_gate_requires_a_recital_and_agreement_with_its_verdict() -> None:
    """闭环之前至少复述一次；骨架过没过以最后一次复述的结论为准，两边不一致算缺项。"""
    state = ready_to_close(recited=False)
    question = state["questions"]["DB-06"]
    missing = gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK, skeleton_ok=True)
    assert [gap["item"] for gap in missing] == ["收尾复述"]
    # 没复述就无从对照，只报缺这一项，不再多报一条不一致。
    assert len(missing[0]["missing"]) == 1

    state = ready_to_close()
    question = state["questions"]["DB-06"]
    assert gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK, skeleton_ok=False)[0]["item"] == "收尾复述"
    # 第一次没过、第二次过了：看最后一次。
    script = Script()
    script.begin("DB-06", d(0))
    script.cards(EIGHT_CARDS, d(0))
    script.recite("DB-06", d(0), passed=False)
    script.recite("DB-06", d(0), passed=True)
    state = replayed(script.events)
    question = state["questions"]["DB-06"]
    assert gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK, skeleton_ok=True) == []
    assert [gap["item"] for gap in gates.close_gaps(state=state, question=question, nodes=[NODE], next_point=ASKABLE, checks=ALL_CHECKS_OK, skeleton_ok=False)] == ["收尾复述"]


def test_history_items_are_the_seven_from_the_readme() -> None:
    assert [name for _, name, _ in gates.HISTORY_ITEMS] == [
        "一句话结论", "完整讲解", "本次误区", "90 秒答法", "追问链问题清单", "复测记录表", "画板版本索引",
    ]
    assert gates.history_name("skeleton") == "90 秒答法"
    assert gates.history_name("unknown") == "unknown"
    assert [key for key, _, _ in gates.HISTORY_ITEMS] == ["conclusion", "explanation", "pitfalls", "skeleton", "followup_chain", "retest_log", "canvas_index"]
    assert [key for key, _ in gates.LOCAL_CHECKS] == ["history", "canvas", "cards"]
