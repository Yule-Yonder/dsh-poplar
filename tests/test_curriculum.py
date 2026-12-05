"""curriculum 模块测试：机器校验四条、草稿写入、变更提案、摘要。"""

import copy

import pytest

from poplar import curriculum
from poplar.errors import EngineError

DOMAINS = [{"id": "d2", "name": "2 存储与消息中间件"}, {"id": "d5", "name": "5 网络与操作系统"}]
CORE = ["DB-06", "DB-08", "NW-01"]
ROW, TREE, PAGE, HANDSHAKE, DOUBLEWRITE = "InnoDB行格式", "B+树容量与分表", "页结构", "三次握手", "Doublewrite"

CONFIRMED = {
    section_id: {"status": "已确认", "reviews": [{"id": "r1", "decision": "采纳"}]}
    for section_id in ("mysql", "tcp")
}


def node(node_id, **extra):
    return {"id": node_id, "name": node_id, "summary": "一句话", "sources": ["官方文档"], "outside_bank": False, **extra}


def dependency(node_id, prerequisite):
    return {"node": node_id, "prerequisite": prerequisite, "type": "前置"}


def mysql_draft():
    return {
        "name": "MySQL 存储引擎",
        "domain": "d2",
        "core_questions": ["DB-06", "DB-08"],
        "nodes": [node(ROW), node(TREE), node(PAGE)],
        "question_map": {"DB-06": [ROW], "DB-08": [TREE, PAGE]},
        "dependencies": [dependency(TREE, PAGE)],
    }


def tcp_draft():
    return {
        "name": "TCP",
        "domain": "d5",
        "core_questions": ["NW-01"],
        "nodes": [node(HANDSHAKE)],
        "question_map": {"NW-01": [HANDSHAKE]},
        "dependencies": [],
    }


def good_map():
    return curriculum.put_section(curriculum.put_section(curriculum.empty_map(DOMAINS), "mysql", mysql_draft()), "tcp", tcp_draft())


def missing_of(gaps):
    return sorted(item for gap in gaps for item in gap["missing"])


def cycles_of(gaps):
    """成环的依赖缺口：返回每个环里涉及的节点集合。环从哪个节点开始写不重要。"""
    return [
        frozenset(text.removeprefix("前置依赖成环：").split(" → "))
        for gap in gaps if gap["rule"] == 3
        for text in gap["missing"] if text.startswith("前置依赖成环")
    ]


def proposal(changes, proposal_id="p1"):
    return {"id": proposal_id, "section": "mysql", "summary": "加一个机制，补一条映射", "day": "2026-11-28", "changes": changes}


# ── 写入草稿 ──────────────────────────────────────────────────────────────


def test_empty_map_and_put_section() -> None:
    base = curriculum.empty_map(DOMAINS)
    assert base == {"schema": 1, "revision": 0, "domains": DOMAINS, "sections": {}, "proposals": []}
    first = curriculum.put_section(base, "mysql", mysql_draft())
    assert first["revision"] == 1
    assert list(first["sections"]) == ["mysql"]
    assert base == curriculum.empty_map(DOMAINS), "不改动传进来的地图"
    section = first["sections"]["mysql"]
    assert section["nodes"][0] == {"id": ROW, "name": ROW, "summary": "一句话", "sources": ["官方文档"], "outside_bank": False}
    assert section["dependencies"] == [{"prerequisite": PAGE, "node": TREE, "type": "前置"}]
    again = curriculum.put_section(first, "mysql", {**mysql_draft(), "name": "InnoDB 与 B+ 树"})
    assert again["revision"] == 2
    assert again["sections"]["mysql"]["name"] == "InnoDB 与 B+ 树"
    assert first["sections"]["mysql"]["name"] == "MySQL 存储引擎"


def mutated(mutate):
    """改 mysql 的草稿。返回（改过的草稿，原草稿的深拷贝）。"""
    draft = mysql_draft()
    mutate(draft)
    return draft


@pytest.mark.parametrize("mutate, message", [
    (lambda draft: draft.update(name="  "), "子领域名称不能为空"),
    (lambda draft: draft.update(domain="d9"), "领域不在题库的领域里"),
    (lambda draft: draft["nodes"].append(node(ROW)), "节点标识在本子领域里重复"),
    (lambda draft: draft["nodes"][0].update(name=""), "名称不能为空"),
    (lambda draft: draft["question_map"].update({"DB-06": [HANDSHAKE]}), "映射到了别的子领域的节点"),
    (lambda draft: draft["dependencies"].append(dependency(TREE, "不存在的节点")), "依赖指向地图里没有的节点"),
    (lambda draft: draft["dependencies"][0].update(type="后续"), "依赖类型只认「前置」"),
])
def test_put_section_rejects_invalid_content(mutate, message) -> None:
    """这些用例都是改 mysql 的草稿，再写进一张已经有 tcp 的地图。"""
    base = curriculum.put_section(curriculum.empty_map(DOMAINS), "tcp", tcp_draft())
    with pytest.raises(EngineError) as caught:
        curriculum.put_section(base, "mysql", mutated(mutate))
    assert caught.value.code == "MAP_INVALID"
    assert message in caught.value.message
    assert list(base["sections"]) == ["tcp"] and base["revision"] == 1


def test_node_id_taken_by_another_section_is_rejected() -> None:
    base = curriculum.put_section(curriculum.empty_map(DOMAINS), "mysql", mysql_draft())
    with pytest.raises(EngineError) as caught:
        curriculum.put_section(base, "tcp", {**tcp_draft(), "nodes": [node(ROW)]})
    assert "已被别的子领域占用" in caught.value.message


# ── 机器校验四条 ──────────────────────────────────────────────────────────


def test_complete_map_has_no_gaps() -> None:
    curriculum_map = good_map()
    assert curriculum.content_gaps(curriculum_map, CORE) == []
    assert curriculum.integrity_gaps(curriculum_map, CONFIRMED) == []
    assert curriculum.all_gaps(curriculum_map, CONFIRMED, CORE) == []


def test_rule_1_every_core_question_is_mapped() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["question_map"].pop("DB-08")
    curriculum_map["sections"]["mysql"]["question_map"]["DB-06"] = [ROW, "不存在的节点"]
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE + ["NW-09"]) if gap["rule"] == 1]
    assert len(gaps) == 3
    assert missing_of(gaps) == sorted([
        "DB-08 没有映射到机制节点",
        "DB-06 映射到了不存在的节点：不存在的节点",
        "NW-09 没有被任何子领域认领",
    ]), "DB-06 还映射着一个存在的节点，所以不算没映射"


def test_rule_1_question_claimed_by_two_sections() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["tcp"]["core_questions"].append("DB-06")
    assert [gap["missing"] for gap in curriculum.content_gaps(curriculum_map, CORE)] == [["DB-06 被多个子领域认领：mysql、tcp"]]


def test_rule_2_sources_and_references() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["nodes"][0]["sources"] = []
    curriculum_map["sections"]["mysql"]["question_map"]["DB-08"] = [TREE]
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 2]
    assert missing_of(gaps) == sorted([f"{ROW} 没有依据来源", f"{PAGE} 既没有被题目引用，也没有标明是题库外补充"])
    assert all(gap["section"] == "mysql" for gap in gaps)


def test_rule_2_unreferenced_node_is_fine_if_marked_outside_bank() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["question_map"]["DB-08"] = [TREE]
    curriculum_map["sections"]["mysql"]["nodes"][2]["outside_bank"] = True
    assert [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 2] == []


def test_rule_2_duplicate_node_across_sections() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["tcp"]["nodes"].append({**node(ROW), "outside_bank": True})
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 2]
    assert missing_of(gaps) == [f"节点标识重复：{ROW}"]


def test_rule_3_dangling_and_cyclic_dependencies() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["dependencies"] = [dependency(ROW, TREE), dependency(TREE, PAGE), dependency(PAGE, ROW)]
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 3]
    assert cycles_of(gaps) == [frozenset({ROW, TREE, PAGE})]
    assert len(gaps) == 1
    assert gaps[0]["sections"] == ["mysql"]
    curriculum_map["sections"]["mysql"]["dependencies"].append(dependency(ROW, "不存在的节点"))
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 3]
    assert [item for gap in gaps for item in gap["missing"] if not item.startswith("前置依赖成环")] == [
        f"依赖 {ROW} → 不存在的节点 指向地图外的节点",
    ]
    assert cycles_of(gaps) == [frozenset({ROW, TREE, PAGE})]


def test_rule_3_cycle_across_sections() -> None:
    curriculum_map = good_map()
    curriculum_map["sections"]["tcp"]["dependencies"] = [dependency(HANDSHAKE, TREE)]
    curriculum_map["sections"]["mysql"]["dependencies"].append(dependency(PAGE, HANDSHAKE))
    gaps = [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 3]
    assert len(gaps) == 1
    assert gaps[0]["sections"] == ["mysql", "tcp"], "环跨了两个子领域，两边确认时都会被拦"
    assert cycles_of(gaps) == [frozenset({TREE, PAGE, HANDSHAKE})]


def test_rule_3_long_chain_does_not_blow_the_stack() -> None:
    ids = [f"n{index}" for index in range(3000)]
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["nodes"] = [node(node_id) for node_id in ids]
    curriculum_map["sections"]["mysql"]["question_map"] = {"DB-06": ["n0"], "DB-08": ["n1"]}
    curriculum_map["sections"]["mysql"]["dependencies"] = [dependency(ids[index], ids[index - 1]) for index in range(1, len(ids))]
    assert [gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 3] == []
    curriculum_map["sections"]["mysql"]["dependencies"].append(dependency(ids[0], ids[-1]))
    assert len([gap for gap in curriculum.content_gaps(curriculum_map, CORE) if gap["rule"] == 3]) == 1


def test_rule_4_every_section_confirmed_with_every_review_item_handled() -> None:
    curriculum_map = good_map()
    states = {
        "mysql": {"status": "已复核", "reviews": [{"id": "r1", "decision": "采纳"}, {"id": "r2", "decision": None}]},
        "tcp": {"status": "已确认", "reviews": []},
        "ghost": {"status": "草稿", "reviews": []},
    }
    assert missing_of(curriculum.integrity_gaps(curriculum_map, states)) == sorted([
        "mysql 现在是「已复核」",
        "mysql 的复核项还没处理：r2",
        "ghost 提交过草稿，但地图内容里没有它",
    ])


def test_section_gaps_only_cover_that_section() -> None:
    """确认一个子领域时，只看它自己的缺口和它牵涉的环；别的留给全局校验。"""
    curriculum_map = good_map()
    curriculum_map["sections"]["mysql"]["question_map"].pop("DB-08")
    curriculum_map["sections"]["tcp"]["question_map"].pop("NW-01")
    # 这两个节点不再被题目引用，先标成题库外补充，免得规则 2 的缺口混进来。
    for index in (1, 2):
        curriculum_map["sections"]["mysql"]["nodes"][index]["outside_bank"] = True
    curriculum_map["sections"]["mysql"]["dependencies"] = [dependency(ROW, TREE), dependency(TREE, ROW)]
    mysql = curriculum.section_gaps(curriculum_map, "mysql", CORE + ["NW-09"])
    assert [item for gap in mysql for item in gap["missing"] if not item.startswith("前置依赖成环")] == ["DB-08 没有映射到机制节点"]
    assert cycles_of(mysql) == [frozenset({ROW, TREE})]
    assert "NW-09 没有被任何子领域认领" not in missing_of(mysql), "全局的缺口不在这里拦"
    tcp = curriculum.section_gaps(curriculum_map, "tcp", CORE)
    assert [gap for gap in tcp if gap["rule"] == 1] == [
        {"rule": 1, "missing": ["NW-01 没有映射到机制节点"], "how_to_fix": curriculum.HOW_TO_FIX[1], "section": "tcp"},
    ]
    assert "DB-08" not in str(missing_of(tcp))


# ── 摘要 ──────────────────────────────────────────────────────────────────


def test_summary_and_mechanisms() -> None:
    curriculum_map = good_map()
    result = curriculum.summary(curriculum_map, CONFIRMED, CORE)
    assert result["complete"] is True
    assert result["gaps"] == []
    assert result["counts"] == {"sections": 2, "confirmed": 2, "nodes": 4, "core_questions": 3, "mapped": 3}
    assert [domain["name"] for domain in result["domains"]] == ["2 存储与消息中间件", "5 网络与操作系统"]
    assert all(domain["confirmed"] for domain in result["domains"])
    assert result["domains"][0]["sections"] == [
        {"id": "mysql", "name": "MySQL 存储引擎", "status": "已确认", "nodes": 3, "core_questions": 2},
    ]
    assert result["pending_changes"] == []
    pending = curriculum.summary(curriculum_map, {**CONFIRMED, "tcp": {"status": "草稿", "reviews": []}}, CORE)
    assert pending["complete"] is False
    assert pending["domains"][1]["confirmed"] is False
    assert pending["counts"]["confirmed"] == 1
    assert curriculum.mechanisms_of(curriculum_map, "DB-06") == [ROW]
    assert curriculum.mechanisms_of(curriculum_map, "XX-99") == []


# ── 变更提案 ──────────────────────────────────────────────────────────────


def test_proposal_lifecycle() -> None:
    base = good_map()
    with_proposal = curriculum.add_proposal(base, proposal({
        "add_nodes": [node(DOUBLEWRITE, sources=["MySQL 官方文档"], outside_bank=True)],
        "map": {"DB-08": [TREE, PAGE, DOUBLEWRITE]},
        "add_dependencies": [dependency(ROW, PAGE)],
    }))
    assert with_proposal["revision"] == 3
    assert with_proposal["sections"] == base["sections"], "提案待确认期间不动已确认的内容"
    assert len(with_proposal["proposals"]) == 1
    summary = curriculum.summary(with_proposal, CONFIRMED, CORE)
    assert summary["pending_changes"] == [{"id": "p1", "section": "mysql", "summary": "加一个机制，补一条映射", "day": "2026-11-28"}]
    assert summary["complete"] is True, "待确认的变更不阻断学习"

    applied, used = curriculum.apply_proposal(with_proposal, "p1")
    assert used["id"] == "p1"
    assert applied["revision"] == 4
    assert applied["proposals"] == []
    section = applied["sections"]["mysql"]
    assert [item["id"] for item in section["nodes"]] == [ROW, TREE, PAGE, DOUBLEWRITE]
    assert section["question_map"]["DB-08"] == [TREE, PAGE, DOUBLEWRITE]
    assert dependency(ROW, PAGE) in section["dependencies"]
    assert len(with_proposal["proposals"]) == 1, "不改动传进来的地图"
    assert curriculum.all_gaps(applied, CONFIRMED, CORE) == []

    shrinking = proposal({"unmap": ["DB-08"], "remove_nodes": [DOUBLEWRITE], "remove_dependencies": [dependency(ROW, PAGE)]}, "p2")
    removed = curriculum.apply_proposal(curriculum.add_proposal(applied, shrinking), "p2")[0]
    section = removed["sections"]["mysql"]
    assert [item["id"] for item in section["nodes"]] == [ROW, TREE, PAGE]
    assert "DB-08" not in section["question_map"]
    assert dependency(ROW, PAGE) not in section["dependencies"]

    dropped = curriculum.drop_proposal(curriculum.add_proposal(removed, proposal({}, "p3")), "p3")
    assert dropped["proposals"] == []
    assert dropped["revision"] == removed["revision"] + 2, "加提案一次修订，丢弃提案再一次"


@pytest.mark.parametrize("changes, message, detail", [
    ({"remove_nodes": [ROW]}, "先解除映射和依赖再删", "DB-06"),
    ({"remove_nodes": [PAGE]}, "先解除映射和依赖再删", "页结构"),
    ({"add_nodes": [node(ROW)]}, "要加的节点已经存在", ROW),
    ({"remove_dependencies": [dependency(ROW, TREE)]}, "要删的依赖不存在", "InnoDB行格式"),
    ({"map": {"DB-06": [HANDSHAKE]}}, "映射到了别的子领域的节点", HANDSHAKE),
])
def test_applying_a_bad_proposal_changes_nothing(changes, message, detail) -> None:
    base = curriculum.add_proposal(good_map(), proposal(changes))
    before = copy.deepcopy(base)
    with pytest.raises(EngineError) as caught:
        curriculum.apply_proposal(base, "p1")
    assert message in caught.value.message
    assert detail in str(caught.value), "消息里要带上是哪个节点、哪条依赖"
    assert base == before


def test_proposal_input_checks() -> None:
    base = good_map()
    assert curriculum.add_proposal(base, proposal({}, "p1"))["proposals"][0]["id"] == "p1", "空改动的提案也允许"
    with pytest.raises(EngineError) as caught:
        curriculum.add_proposal(base, proposal({}, "p1") | {"section": "nope"})
    assert caught.value.code == "MAP_INVALID"
    with pytest.raises(EngineError) as caught:
        curriculum.add_proposal(base, proposal({"rename": {}}))
    assert "不认识的改动：rename" in caught.value.message
    with pytest.raises(EngineError) as caught:
        curriculum.add_proposal(base, proposal({}, ""))
    assert "变更提案标识不能为空" in caught.value.message
    assert base["proposals"] == []
    with pytest.raises(EngineError) as caught:
        curriculum.add_proposal(curriculum.add_proposal(base, proposal({})), proposal({}))
    assert caught.value.code == "DUPLICATE"
    with pytest.raises(EngineError) as caught:
        curriculum.apply_proposal(base, "nope")
    assert caught.value.code == "NOT_FOUND"
    with pytest.raises(EngineError) as caught:
        curriculum.drop_proposal(base, "nope")
    assert caught.value.code == "NOT_FOUND"


def test_proposal_can_remove_core_claim_and_mapping():
    old = good_map()
    new = curriculum.add_proposal(old, proposal({"remove_core_questions": ["DB-06"], "unmap": ["DB-06"], "remove_nodes": [ROW]}))
    changed, _ = curriculum.apply_proposal(new, "p1")
    assert "DB-06" not in changed["sections"]["mysql"]["core_questions"]
    assert "DB-06" not in changed["sections"]["mysql"]["question_map"]
    assert ROW not in [node["id"] for node in changed["sections"]["mysql"]["nodes"]]
    assert "DB-06" in old["sections"]["mysql"]["core_questions"]


def test_proposal_rejects_removing_unclaimed_core():
    new = curriculum.add_proposal(good_map(), proposal({"remove_core_questions": ["DB-99"]}))
    with pytest.raises(EngineError):
        curriculum.apply_proposal(new, "p1")


def test_proposal_adds_core_claim_and_mapping_without_mutating_original():
    old = good_map()
    proposed = curriculum.add_proposal(old, proposal({"add_core_questions": ["DB-10", "DB-10"], "map": {"DB-10": [ROW]}}))
    changed, _ = curriculum.apply_proposal(proposed, "p1")
    assert changed["sections"]["mysql"]["core_questions"].count("DB-10") == 1
    assert changed["sections"]["mysql"]["question_map"]["DB-10"] == [ROW]
    assert "DB-10" not in old["sections"]["mysql"]["core_questions"]
    duplicate = curriculum.add_proposal(old, proposal({"add_core_questions": ["DB-06"]}))
    with pytest.raises(EngineError):
        curriculum.apply_proposal(duplicate, "p1")
