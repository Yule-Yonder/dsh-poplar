"""graph 模块测试：已学节点的四项校验与豁免。"""

from poplar.graph import check_all, check_node
from poplar.vocab import EventType as E
from support import NODE, Script, d, replayed

ROW = "InnoDB行格式"
CLUSTERED = "聚簇索引与二级索引"


def learned_node(script: Script) -> None:
    """一个已学但四项全缺的节点。"""
    script.begin("DB-06", d(0))
    script.close("DB-06", d(0), nodes=[NODE])


def items(gaps: list[dict]) -> list[str]:
    return [gap["item"] for gap in gaps]


def complete(script: Script) -> None:
    """一个四项齐全的已学节点：四类关系加内容三项。"""
    learned_node(script)
    script.node(CLUSTERED, d(1))
    script.node("页结构", d(1))
    script.node("HTTP 报文头", d(1), kind="思想")
    for target, kind in ((CLUSTERED, "对比"), ("页结构", "因果"), ("HTTP 报文头", "换条件"), ("页结构", "项目落点")):
        script.edge(ROW, target, kind, d(1))
    script.add(E.GRAPH_NODE_UPDATE, d(2), node=ROW, content={"evidence": True, "tradeoff": True, "skeleton": True})


def test_unlinked_learned_node_fails_connectivity() -> None:
    script = Script()
    learned_node(script)
    gaps = check_node(replayed(script.events), ROW)
    assert items(gaps) == ["连通", "关系", "内容"]
    assert gaps[0] == {"node": ROW, "item": "连通", "missing": ["至少一条连接"], "how_to_fix": "派子代理上网探索这个机制和哪些节点有关、是什么关系、依据出处，交回候选清单；连接由学员问答确认后，用 study_edge 写入。"}


def test_each_missing_relation_is_listed() -> None:
    script = Script()
    learned_node(script)
    script.node(CLUSTERED, d(1))
    script.edge(ROW, CLUSTERED, "对比", d(1))
    gaps = check_node(replayed(script.events), ROW)
    assert items(gaps) == ["关系", "内容"]
    assert gaps[0]["missing"] == ["因果：还没有", "换条件：还没有", "项目落点：还没有"]


def test_each_missing_content_item_is_listed() -> None:
    script = Script()
    learned_node(script)
    script.add(E.GRAPH_NODE_UPDATE, d(1), node=ROW, content={"tradeoff": True})
    gaps = check_node(replayed(script.events), ROW)
    content = next(gap for gap in gaps if gap["item"] == "内容")
    assert content["missing"] == ["依据（官方文档或源码出处）：未齐全", "作答骨架：未齐全"]


def test_open_breakpoints_are_a_gap() -> None:
    script = Script()
    complete(script)
    assert check_node(replayed(script.events), ROW) == [], "夹具的四项应已齐全"
    script.add(E.GRAPH_BREAKPOINT_ADD, d(3), node=ROW, id="溢出取舍", note="复测重点")
    script.add(E.GRAPH_BREAKPOINT_ADD, d(3), node=ROW, id="项目落点")
    state = replayed(script.events)
    gaps = check_node(state, ROW)
    assert items(gaps) == ["断点"]
    assert gaps[0]["missing"] == ["溢出取舍：复测重点", "项目落点：未写说明"]
    script.add(E.GRAPH_BREAKPOINT_CLEAR, d(4), node=ROW, id="溢出取舍")
    script.add(E.GRAPH_BREAKPOINT_CLEAR, d(4), node=ROW, id="项目落点")
    assert check_node(replayed(script.events), ROW) == []


def test_exemption_covers_a_relation_type() -> None:
    """学员确认某类关系不适用，记为豁免，不算缺口。没有这条，「项目落点」会把没有相关经验的机制永久卡住。"""
    script = Script()
    learned_node(script)
    script.node(CLUSTERED, d(1))
    script.node("页结构", d(1))
    script.node("HTTP 报文头", d(1), kind="思想")
    for target, kind in ((CLUSTERED, "对比"), ("页结构", "因果"), ("HTTP 报文头", "换条件")):
        script.edge(ROW, target, kind, d(1))
    script.add(E.GRAPH_NODE_UPDATE, d(2), node=ROW, content={"evidence": True, "tradeoff": True, "skeleton": True})
    assert [gap["item"] for gap in check_node(replayed(script.events), ROW)] == ["关系"]
    script.add(E.GRAPH_EXEMPT, d(2), node=ROW, type="项目落点", reason="项目里没用到")
    assert check_node(replayed(script.events), ROW) == []


def test_complete_node_passes_and_todo_nodes_are_not_checked() -> None:
    script = Script()
    complete(script)
    script.node("待学节点", d(5))  # 没有绑题，是待学节点，什么都不齐全也不检查
    state = replayed(script.events)
    assert check_node(state, ROW) == []
    assert check_all(state) == {"ok": True, "gaps": [], "failed": [], "checked": 1}


def test_check_all_lists_failed_nodes() -> None:
    script = Script()
    learned_node(script)
    script.begin("DB-08", d(3))
    script.close("DB-08", d(3), nodes=[{"id": "B+树容量与分表", "name": "B+树容量与分表", "domain": "存储与消息"}])
    result = check_all(replayed(script.events))
    assert result["ok"] is False
    assert result["failed"] == [ROW, "B+树容量与分表"]
    assert result["checked"] == 2
    assert len(result["gaps"]) == 6
    assert {gap["node"] for gap in result["gaps"]} == {ROW, "B+树容量与分表"}


def test_edge_counts_regardless_of_direction() -> None:
    script = Script()
    learned_node(script)
    script.node(CLUSTERED, d(1))
    script.node("页结构", d(1))
    script.node("HTTP 报文头", d(1), kind="思想")
    script.edge(CLUSTERED, ROW, "对比", d(1))  # 反向的边也算连着
    script.edge(ROW, "页结构", "因果", d(1))
    script.edge(ROW, "HTTP 报文头", "换条件", d(1))
    script.edge("页结构", ROW, "项目落点", d(1))
    script.add(E.GRAPH_NODE_UPDATE, d(2), node=ROW, content={"evidence": True, "tradeoff": True, "skeleton": True})
    assert check_node(replayed(script.events), ROW) == []
