"""学科地图：结构、机器校验、草稿与变更提案。

地图的形状是：领域 → 子领域 → 机制节点，题目到机制的映射，机制之间的前置依赖，以及待确认的
变更提案。内容和审定状态都随事件走，存在重放出的状态里；``map.json`` 只是 ``map_of`` 从状态里
取出来的一份，丢了可以从事件重建。

机器校验四条（主文档「学科地图」）：

1. 每道核心题至少映射一个机制节点。
2. 每个机制节点有依据来源，且要么被题目引用，要么标明是题库外补充。
3. 前置依赖都指向地图内的节点，且不成环。
4. 每个子领域都已确认，且复核提出的每一项都已处理。

前三条只看地图内容，提交草稿时就能查；第四条要看审定状态。四条都过，地图才叫完整。

这个模块全是纯函数：输入一张地图，返回新地图或缺口清单，自己不读写文件。
状态机（state.py）调用这些函数得到新地图，再把内容写回状态。
缺口字典原样进工具结果的 ``details``，模型据此去补。
"""

from __future__ import annotations

import copy
from collections.abc import Iterable
from typing import Any

from .errors import Code, EngineError
from .ids import id_list, identifier, optional_text, text
from .vocab import MapDependency, SectionStatus

__all__ = [
    "MAP_SCHEMA",
    "PROPOSAL_FIELDS",
    "add_proposal",
    "all_gaps",
    "apply_proposal",
    "check_proposal",
    "content_gaps",
    "drop_proposal",
    "empty_map",
    "integrity_gaps",
    "map_of",
    "mechanisms_of",
    "normalise_section",
    "put_section",
    "section_gaps",
    "summary",
]

MAP_SCHEMA = 1

#: 变更提案支持的改动。
PROPOSAL_FIELDS: tuple[str, ...] = (
    "add_nodes", "remove_nodes", "map", "unmap", "add_dependencies", "remove_dependencies", "remove_core_questions", "add_core_questions",
)

HOW_TO_FIX = {
    1: "给还没映射的核心题各指定 1—3 个机制节点；被多个子领域认领的，只留一个。",
    2: "给机制节点补依据来源（官方文档或源码出处）；题库外补充的机制，把 outside_bank 标为 true。",
    3: "删掉指向地图外节点的依赖；成环的依赖拆掉其中一条。",
    4: "子领域逐个走完提交、讨论、复核、确认；复核提出的每一项都要给出采纳或否决。",
}


def _gap(rule: int, missing: list[str], **extra: Any) -> dict[str, Any]:
    gap: dict[str, Any] = {"rule": rule, "missing": missing, "how_to_fix": HOW_TO_FIX[rule]}
    gap.update(extra)
    return gap


def empty_map(domains: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """一张只有领域、没有子领域的地图。领域来自题库索引。"""
    return {
        "schema": MAP_SCHEMA,
        "revision": 0,
        "domains": [{"id": domain["id"], "name": domain["name"]} for domain in domains],
        "sections": {},
        "proposals": [],
    }


def _nodes_of(curriculum: dict[str, Any]) -> dict[str, tuple[str, dict[str, Any]]]:
    """全部机制节点：标识 →（所属子领域，节点）。"""
    nodes: dict[str, tuple[str, dict[str, Any]]] = {}
    for section_id, section in curriculum["sections"].items():
        for node in section["nodes"]:
            nodes.setdefault(node["id"], (section_id, node))
    return nodes


def _referenced(curriculum: dict[str, Any]) -> set[str]:
    return {
        node_id
        for section in curriculum["sections"].values()
        for node_ids in section["question_map"].values()
        for node_id in node_ids
    }


def _cycles(curriculum: dict[str, Any], nodes: dict[str, Any]) -> list[list[str]]:
    """前置依赖里的环。边是「节点 → 它的前置」，用迭代的三色标记找。"""
    edges: dict[str, list[str]] = {node_id: [] for node_id in nodes}
    for section in curriculum["sections"].values():
        for dependency in section["dependencies"]:
            if dependency["node"] in edges and dependency["prerequisite"] in edges:
                edges[dependency["node"]].append(dependency["prerequisite"])
    color = dict.fromkeys(edges, 0)
    cycles: list[list[str]] = []
    for start in sorted(edges):
        if color[start] != 0:
            continue
        color[start] = 1
        path = [start]
        stack = [(start, iter(sorted(edges[start])))]
        while stack:
            node_id, neighbours = stack[-1]
            nxt = next(neighbours, None)
            if nxt is None:
                stack.pop()
                path.pop()
                color[node_id] = 2
            elif color[nxt] == 0:
                color[nxt] = 1
                path.append(nxt)
                stack.append((nxt, iter(sorted(edges[nxt]))))
            elif color[nxt] == 1:
                cycles.append(path[path.index(nxt):] + [nxt])
    return cycles


def content_gaps(curriculum: dict[str, Any], core_ids: Iterable[str], question_ids: Iterable[str] | None = None) -> list[dict[str, Any]]:
    """前三条校验，只看地图内容。``core_ids`` 是题库里全部核心题的题号。"""
    core = set(core_ids)
    known = core if question_ids is None else set(question_ids)
    sections = curriculum["sections"]
    nodes = _nodes_of(curriculum)
    referenced = _referenced(curriculum)
    gaps: list[dict[str, Any]] = []

    # 第 1 条：每道核心题至少映射一个机制节点。
    owners: dict[str, list[str]] = {}
    for section_id, section in sections.items():
        for question in section["core_questions"]:
            owners.setdefault(question, []).append(section_id)
    for question in sorted(core - set(owners)):
        gaps.append(_gap(1, [f"{question} 没有被任何子领域认领"]))
    for question, claimed_by in sorted(owners.items()):
        if len(claimed_by) > 1:
            gaps.append(_gap(1, [f"{question} 被多个子领域认领：{'、'.join(claimed_by)}"], sections=claimed_by))
    for question in sorted(set(owners) - core):
        where = owners[question]
        gaps.append(_gap(1, [f"{question} 不是核心题或不在题库里，却被认领"], section=where[0]))
    for section_id, section in sections.items():
        for question, node_ids in sorted(section["question_map"].items()):
            missing = [node_id for node_id in node_ids if node_id not in nodes]
            if missing:
                gaps.append(_gap(1, [f"{question} 映射到了不存在的节点：{', '.join(missing)}"], section=section_id))
        for question in section["core_questions"]:
            # 被多个子领域认领的题单独报过了，不再报它没映射。
            if len(owners[question]) > 1:
                continue
            if not any(node_id in nodes for node_id in section["question_map"].get(question, [])):
                gaps.append(_gap(1, [f"{question} 没有映射到机制节点"], section=section_id))
    # 映射可包含所有题库题，但同一道题只能在一个子领域中映射。
    mapped_by: dict[str, list[str]] = {}
    for section_id, section in sections.items():
        for question in section["question_map"]:
            mapped_by.setdefault(question, []).append(section_id)
    for question, where in sorted(mapped_by.items()):
        if question not in known:
            gaps.append(_gap(1, [f"{question} 不在题库里，却出现在题目映射里"], section=where[0]))
        elif len(where) > 1:
            gaps.append(_gap(1, [f"{question} 的映射出现在多个子领域：{'、'.join(where)}"], section=where[0], sections=where))

    # 第 2 条：每个机制节点有依据来源、有一句话，且要么被题目引用，要么标明是题库外补充。
    seen: set[str] = set()
    for section_id, section in sections.items():
        for node in section["nodes"]:
            if node["id"] in seen:
                gaps.append(_gap(2, [f"节点标识重复：{node['id']}"], section=section_id))
            seen.add(node["id"])
            if not node["summary"]:
                gaps.append(_gap(2, [f"{node['id']} 缺一句话"], section=section_id))
            if not node["sources"]:
                gaps.append(_gap(2, [f"{node['id']} 没有依据来源"], section=section_id))
            elif not node["outside_bank"] and node["id"] not in referenced:
                gaps.append(_gap(2, [f"{node['id']} 既没有被题目引用，也没有标明是题库外补充"], section=section_id))

    # 第 3 条：前置依赖都指向地图内的节点，且不成环。
    for section_id, section in sections.items():
        for dependency in section["dependencies"]:
            dangling = [end for end in (dependency["prerequisite"], dependency["node"]) if end not in nodes]
            if dangling:
                gaps.append(_gap(3, [f"依赖 {' → '.join((dependency['node'], dependency['prerequisite']))} 指向地图外的节点"], section=section_id))
    for cycle in _cycles(curriculum, nodes):
        involved = sorted({nodes[node_id][0] for node_id in cycle if node_id in nodes})
        gaps.append(_gap(3, [f"前置依赖成环：{' → '.join(cycle)}"], sections=involved))
    return gaps


def integrity_gaps(curriculum: dict[str, Any], sections_state: dict[str, Any]) -> list[dict[str, Any]]:
    """第 4 条：每个领域都有子领域，每个子领域都已确认，且复核提出的每一项都已处理。

    ``sections_state`` 是重放出的审定状态。
    """
    gaps: list[dict[str, Any]] = []
    for section_id in curriculum["sections"]:
        record = sections_state.get(section_id)
        if record is None:
            gaps.append(_gap(4, [f"{section_id} 还没有进入审定"], section=section_id))
            continue
        if record["status"] != SectionStatus.CONFIRMED:
            gaps.append(_gap(4, [f"{section_id} 现在是「{record['status']}」"], section=section_id))
        undecided = [review["id"] for review in record["reviews"] if review["decision"] is None]
        if undecided:
            gaps.append(_gap(4, [f"{section_id} 的复核项还没处理：{', '.join(undecided)}"], section=section_id))
    for section_id in sorted(set(sections_state) - set(curriculum["sections"])):
        gaps.append(_gap(4, [f"{section_id} 提交过草稿，但地图内容里没有它"], section=section_id))
    covered = {section["domain"] for section in curriculum["sections"].values()}
    for domain in curriculum["domains"]:
        if domain["id"] not in covered:
            gaps.append(_gap(4, [f"领域「{domain['name']}」下还没有子领域"]))
    return gaps


def all_gaps(curriculum: dict[str, Any], sections_state: dict[str, Any], core_ids: Iterable[str], question_ids: Iterable[str] | None = None) -> list[dict[str, Any]]:
    return content_gaps(curriculum, core_ids, question_ids) + integrity_gaps(curriculum, sections_state)


def section_gaps(curriculum: dict[str, Any], section_id: str, core_ids: Iterable[str], question_ids: Iterable[str] | None = None) -> list[dict[str, Any]]:
    """与某个子领域有关的前三条缺口：确认它之前先看。

    只看它自己的缺口，加上它牵涉的成环依赖。别的子领域的缺口、还没被认领的核心题，
    留给全局校验（``all_gaps``），不在确认单个子领域时拦。
    """
    return [
        gap for gap in content_gaps(curriculum, core_ids, question_ids)
        if gap.get("section") == section_id or section_id in gap.get("sections", [])
    ]


def mechanisms_of(curriculum: dict[str, Any], question_id: str) -> list[str]:
    """一道题映射到的机制节点，按声明顺序。"""
    for section in curriculum["sections"].values():
        if question_id in section["question_map"]:
            return list(section["question_map"][question_id])
    return []


def _invalid(message: str, **details: Any) -> EngineError:
    return EngineError(Code.MAP_INVALID, message, **details)


def _normalise_node(node: object) -> dict[str, Any]:
    """校验并规范化一个机制节点：标识过标识规则，名称必填，其余补齐缺省值。草稿和变更提案共用。"""
    if not isinstance(node, dict):
        raise _invalid("机制节点必须是一个对象")
    unknown = sorted(set(node) - {"id", "name", "summary", "sources", "outside_bank"})
    if unknown:
        raise _invalid(f"机制节点 {node.get('id')!r} 有不认识的字段：{', '.join(unknown)}", fields=unknown)
    if node.get("outside_bank") is not None and not isinstance(node["outside_bank"], bool):
        raise _invalid("outside_bank 必须是 true 或 false", node=node.get("id"))
    sources = node.get("sources") or []
    if not isinstance(sources, list):
        raise _invalid("依据来源必须是一个列表", node=node.get("id"))
    node_id = identifier(node.get("id"), "机制节点标识", code=Code.MAP_INVALID)
    return {
        "id": node_id,
        "name": text(node.get("name"), f"机制节点 {node_id} 的名称", code=Code.MAP_INVALID),
        "summary": optional_text(node.get("summary")) or "",
        "sources": [source for source in (optional_text(item) for item in sources) if source],
        "outside_bank": node["outside_bank"] is True,
    }


def _normalise_dependency(dependency: object) -> dict[str, Any]:
    if not isinstance(dependency, dict):
        raise _invalid("前置依赖必须是一个对象")
    return {
        "prerequisite": identifier(dependency.get("prerequisite"), "前置依赖的前置节点", code=Code.MAP_INVALID),
        "node": identifier(dependency.get("node"), "前置依赖的节点", code=Code.MAP_INVALID),
        # 类型原样保留，交给 _validate_section 判断认不认。
        "type": dependency.get("type", MapDependency.PREREQ),
    }


def _validate_section(curriculum: dict[str, Any], section_id: str, section: dict[str, Any], *, others: dict[str, Any]) -> None:
    """校验一个子领域的内容能不能写进地图。``others`` 是地图里其他子领域。"""
    if not isinstance(section["name"], str) or section["name"].strip() == "":
        raise _invalid("子领域名称不能为空", section=section_id)
    if section["domain"] not in {domain["id"] for domain in curriculum["domains"]}:
        raise _invalid("子领域的领域不在题库的领域里", section=section_id, domain=section["domain"])
    own: set[str] = set()
    for node in section["nodes"]:
        if not isinstance(node.get("id"), str) or node["id"].strip() == "" or not isinstance(node.get("name"), str) or node["name"].strip() == "":
            raise _invalid("机制节点要有标识和名称", section=section_id, node=node.get("id"))
        if node["id"] in own:
            raise _invalid(f"节点标识在本子领域里重复：{node['id']}", section=section_id, node=node["id"])
        if any(node["id"] in {other["id"] for other in other["nodes"]} for other in others.values()):
            raise _invalid(f"节点标识已被别的子领域占用：{node['id']}", section=section_id, node=node["id"])
        own.add(node["id"])
    for question, node_ids in section["question_map"].items():
        stray = [node_id for node_id in node_ids if node_id not in own]
        if stray:
            raise _invalid(f"{question} 映射到了别的子领域的节点", section=section_id, question=question, nodes=stray)
    elsewhere = {node["id"] for other in others.values() for node in other["nodes"]}
    for dependency in section["dependencies"]:
        if dependency["type"] != MapDependency.PREREQ:
            raise _invalid("依赖类型只认「前置」", section=section_id, type=dependency["type"])
        dangling = [end for end in (dependency["prerequisite"], dependency["node"]) if end not in own and end not in elsewhere]
        if dangling:
            raise _invalid("依赖指向地图里没有的节点", section=section_id, nodes=dangling)


def normalise_section(draft: object) -> dict[str, Any]:
    """校验一个子领域草稿的结构，去掉不该入库的键，补齐缺省值。

    结构不对（字段类型不对、带了不认识的键、节点缺名称）直接抛 ``MAP_INVALID``，
    坏数据进不了地图。机器校验前三条不在这里拦：草稿允许不完整，缺口由 ``section_gaps`` 报。
    """
    if not isinstance(draft, dict):
        raise _invalid("子领域草稿必须是一个对象")
    unknown = sorted(set(draft) - {"name", "domain", "core_questions", "nodes", "question_map", "dependencies"})
    if unknown:
        raise _invalid(f"子领域草稿里有不认识的字段：{', '.join(unknown)}", fields=unknown)
    for field, kind in (("core_questions", list), ("nodes", list), ("question_map", dict), ("dependencies", list)):
        if field in draft and not isinstance(draft[field], kind):
            raise _invalid(f"子领域的 {field} 必须是{'对象' if kind is dict else '列表'}", field=field)
    questions: list[str] = []
    for question in draft.get("core_questions") or []:
        if not isinstance(question, str) or question.strip() == "":
            raise _invalid("认领的核心题要写成题号字符串")
        if question.strip() not in questions:
            questions.append(question.strip())
    question_map: dict[str, list[str]] = {}
    for question, node_ids in (draft.get("question_map") or {}).items():
        question_map[question.strip()] = id_list(node_ids, f"{question} 映射的机制节点", code=Code.MAP_INVALID)
    return {
        "name": text(draft.get("name"), "子领域名称", code=Code.MAP_INVALID),
        "domain": draft.get("domain"),
        "core_questions": questions,
        "nodes": [_normalise_node(node) for node in draft.get("nodes") or []],
        "question_map": question_map,
        "dependencies": [_normalise_dependency(dependency) for dependency in draft.get("dependencies") or []],
    }


def _revised(curriculum: dict[str, Any]) -> dict[str, Any]:
    new = copy.deepcopy(curriculum)
    new["revision"] += 1
    return new


def put_section(curriculum: dict[str, Any], section_id: str, draft: dict[str, Any]) -> dict[str, Any]:
    """把一个子领域的草稿内容写进地图，返回新地图（修订号加一）。不改动传进来的地图。

    内容不合规抛 ``MAP_INVALID``。机器校验前三条不在这里拦：草稿允许不完整，缺口由 ``section_gaps`` 报。
    """
    section = normalise_section(draft)
    others = {other_id: other for other_id, other in curriculum["sections"].items() if other_id != section_id}
    _validate_section(curriculum, section_id, section, others=others)
    new = _revised(curriculum)
    new["sections"][section_id] = section
    return new


def check_proposal(proposal: object) -> dict[str, Any]:
    """校验一条变更提案的结构并规范化：六类改动各自的形状都要对，节点要过标识规则。"""
    if not isinstance(proposal, dict):
        raise _invalid("变更提案必须是一个对象")
    unknown = sorted(set(proposal) - {"id", "section", "summary", "day", "changes"})
    if unknown:
        raise _invalid(f"变更提案里有不认识的字段：{', '.join(unknown)}", fields=unknown)
    proposal_id = identifier(proposal.get("id"), "变更提案标识", code=Code.MAP_INVALID)
    changes = proposal.get("changes") or {}
    if not isinstance(changes, dict):
        raise _invalid("变更提案的 changes 必须是一个对象", proposal=proposal_id)
    unknown = sorted(set(changes) - set(PROPOSAL_FIELDS))
    if unknown:
        raise _invalid(f"变更提案里有不认识的改动：{', '.join(unknown)}", fields=unknown)
    for field in ("remove_nodes", "unmap", "add_dependencies", "remove_dependencies", "remove_core_questions", "add_core_questions"):
        if field in changes and not isinstance(changes[field], list):
            raise _invalid(f"变更提案的 {field} 必须是一个列表", proposal=proposal_id, field=field)
    if "map" in changes and not isinstance(changes["map"], dict):
        raise _invalid("变更提案的 map 必须是一个对象（题号 → 机制节点列表）", proposal=proposal_id, field="map")
    clean: dict[str, Any] = {}
    if "remove_nodes" in changes:
        clean["remove_nodes"] = id_list(changes["remove_nodes"], "要删的机制节点", code=Code.MAP_INVALID)
    if "remove_core_questions" in changes:
        clean["remove_core_questions"] = id_list(changes["remove_core_questions"], "要取消认领的核心题", code=Code.MAP_INVALID)
    if "add_core_questions" in changes:
        clean["add_core_questions"] = id_list(changes["add_core_questions"], "要认领的核心题", code=Code.MAP_INVALID)
    if "unmap" in changes:
        clean["unmap"] = [text(question, "要解除映射的题号", code=Code.MAP_INVALID) for question in changes["unmap"]]
    if "map" in changes:
        clean["map"] = {
            question.strip(): id_list(node_ids, f"{question} 要映射的机制节点", code=Code.MAP_INVALID)
            for question, node_ids in changes["map"].items()
        }
    if "remove_dependencies" in changes:
        clean["remove_dependencies"] = [_normalise_dependency(item) for item in changes["remove_dependencies"]]
    if "add_dependencies" in changes:
        clean["add_dependencies"] = [_normalise_dependency(item) for item in changes["add_dependencies"]]
    if "add_nodes" in changes:
        clean["add_nodes"] = [_normalise_node(node) for node in changes["add_nodes"]]
    return {
        "id": proposal_id,
        "section": identifier(proposal.get("section"), "变更提案的子领域", code=Code.MAP_INVALID),
        "summary": text(proposal.get("summary"), "变更摘要", code=Code.MAP_INVALID),
        "day": optional_text(proposal.get("day")),
        "changes": clean,
    }


def add_proposal(curriculum: dict[str, Any], proposal: dict[str, Any]) -> dict[str, Any]:
    """加一条待确认的变更提案。提案不动已确认的内容，所以不阻断学习。"""
    clean = check_proposal(proposal)
    proposal_id = clean["id"]
    if clean["section"] not in curriculum["sections"]:
        raise _invalid("变更提案指向不存在的子领域", section=clean["section"], proposal=proposal_id)
    if any(existing["id"] == proposal_id for existing in curriculum["proposals"]):
        raise EngineError(Code.DUPLICATE, f"变更提案 {proposal_id} 已存在", proposal=proposal_id)
    new = _revised(curriculum)
    new["proposals"].append(clean)
    return new


def _apply_changes(section: dict[str, Any], changes: dict[str, Any]) -> dict[str, Any]:
    """把一条提案的改动套到一个子领域上。返回新内容，不改动传入的。

    顺序是先解除、再写入；节点最后才删，而且不能删还被引用着的。
    """
    updated = copy.deepcopy(section)
    for question in changes.get("remove_core_questions") or []:
        if question not in updated["core_questions"]:
            raise _invalid("要取消认领的核心题不存在", question=question)
        updated["core_questions"].remove(question)
    for question in changes.get("add_core_questions") or []:
        if question in updated["core_questions"]:
            raise _invalid("要认领的核心题已存在", question=question)
        updated["core_questions"].append(question)
    for question in changes.get("unmap") or []:
        updated["question_map"].pop(question, None)
    for question, node_ids in (changes.get("map") or {}).items():
        updated["question_map"][question] = list(node_ids)
    for dependency in changes.get("remove_dependencies") or []:
        if dependency in updated["dependencies"]:
            updated["dependencies"].remove(dependency)
        else:
            raise _invalid("要删的依赖不存在", dependency=dependency)
    for dependency in changes.get("add_dependencies") or []:
        if dependency not in updated["dependencies"]:
            updated["dependencies"].append(dependency)

    existing = {node["id"] for node in updated["nodes"]}
    for node in changes.get("add_nodes") or []:
        if node["id"] in existing:
            raise _invalid(f"要加的节点已经存在：{node['id']}", node=node["id"])
        updated["nodes"].append(node)
        existing.add(node["id"])
    removed = set(changes.get("remove_nodes") or [])
    if removed:
        still_mapped = sorted(
            question for question, node_ids in updated["question_map"].items()
            if any(node_id in removed for node_id in node_ids)
        )
        still_used = [
            f"{dependency['node']} → {dependency['prerequisite']}"
            for dependency in updated["dependencies"]
            if dependency["node"] in removed or dependency["prerequisite"] in removed
        ]
        if still_mapped or still_used:
            raise _invalid(
                "这些节点还被引用着，先解除映射和依赖再删",
                questions=still_mapped, dependencies=still_used,
            )
    updated["nodes"] = [node for node in updated["nodes"] if node["id"] not in removed]
    return updated


def apply_proposal(curriculum: dict[str, Any], proposal_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """把一条变更提案并入地图，返回（新地图，这条提案）。提案本身从待确认列表里去掉。

    并入后的内容照样要过 ``_validate_section``；不合规就整条拒绝，地图不变。
    """
    proposal = next((item for item in curriculum["proposals"] if item["id"] == proposal_id), None)
    if proposal is None:
        raise EngineError(Code.NOT_FOUND, f"变更提案 {proposal_id} 不存在", proposal=proposal_id)
    section_id = proposal["section"]
    draft = normalise_section(_apply_changes(curriculum["sections"][section_id], proposal.get("changes") or {}))
    others = {other_id: other for other_id, other in curriculum["sections"].items() if other_id != section_id}
    _validate_section(curriculum, section_id, draft, others=others)
    new = _revised(curriculum)
    new["sections"][section_id] = draft
    new["proposals"] = [item for item in new["proposals"] if item["id"] != proposal_id]
    return new, proposal


def drop_proposal(curriculum: dict[str, Any], proposal_id: str) -> dict[str, Any]:
    """丢弃一条变更提案。"""
    if not any(item["id"] == proposal_id for item in curriculum["proposals"]):
        raise EngineError(Code.NOT_FOUND, f"变更提案 {proposal_id} 不存在", proposal=proposal_id)
    new = _revised(curriculum)
    new["proposals"] = [item for item in new["proposals"] if item["id"] != proposal_id]
    return new


def map_of(state: dict[str, Any]) -> dict[str, Any]:
    """从重放出的状态取出地图。

    地图的内容随事件走，存在状态里；这里只是换成地图字典的形状，给校验函数和 ``map.json`` 用。
    返回的是深拷贝，调用方改了不会影响状态。
    """
    return {
        "schema": MAP_SCHEMA,
        "revision": state.get("map_revision", 0),
        "domains": copy.deepcopy(state.get("map_domains") or []),
        "sections": {
            section_id: {
                "name": section["name"],
                "domain": section["domain"],
                "core_questions": copy.deepcopy(section["core_questions"]),
                "nodes": copy.deepcopy(section["nodes"]),
                "question_map": copy.deepcopy(section["question_map"]),
                "dependencies": copy.deepcopy(section["dependencies"]),
            }
            for section_id, section in state["sections"].items()
        },
        "proposals": copy.deepcopy(state.get("proposals") or []),
    }


def summary(curriculum: dict[str, Any], sections_state: dict[str, Any], core_ids: Iterable[str], question_ids: Iterable[str] | None = None) -> dict[str, Any]:
    """给门禁、今日视图和界面用的地图摘要。"""
    core = set(core_ids)
    nodes = _nodes_of(curriculum)
    gaps = all_gaps(curriculum, sections_state, core, question_ids)
    mapped = {
        question
        for section in curriculum["sections"].values()
        for question, node_ids in section["question_map"].items()
        if any(node_id in nodes for node_id in node_ids)
    }
    domains = []
    for domain in curriculum["domains"]:
        own = [section_id for section_id, section in curriculum["sections"].items() if section["domain"] == domain["id"]]
        sections = [
            {
                "id": section_id,
                "name": curriculum["sections"][section_id]["name"],
                "status": sections_state.get(section_id, {}).get("status", "未提交"),
                "nodes": len(curriculum["sections"][section_id]["nodes"]),
                "core_questions": len(curriculum["sections"][section_id]["core_questions"]),
            }
            for section_id in own
        ]
        domains.append({
            "id": domain["id"],
            "name": domain["name"],
            "sections": sections,
            "confirmed": bool(sections) and all(section["status"] == SectionStatus.CONFIRMED for section in sections),
        })
    return {
        "revision": curriculum["revision"],
        "complete": not gaps,
        "gaps": gaps,
        "domains": domains,
        "counts": {
            "sections": len(curriculum["sections"]),
            "confirmed": sum(1 for record in sections_state.values() if record["status"] == SectionStatus.CONFIRMED),
            "nodes": len(nodes),
            "core_questions": len(core),
            "mapped": len(mapped & core),
        },
        "pending_changes": [
            {"id": item["id"], "section": item["section"], "summary": item.get("summary", ""), "day": item.get("day")}
            for item in curriculum["proposals"]
        ],
    }
