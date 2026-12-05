"""持久化：事件日志是唯一的真相，快照丢了、落后了、坏了都能追平；并发写不丢不乱。

对应主文档第八节「2026-11-28 全面审查」清单第 1 条，以及持久化一路没有跑完的验证。
"""

from __future__ import annotations

import json
import subprocess
import sys
import textwrap
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import pytest

from poplar import jsonio
from poplar.engine import Engine
from poplar.errors import EngineError
from poplar.events import Journal
from poplar.state import replay
from poplar.vocab import EventType as E

DOMAINS = [{"id": "d2", "name": "2 存储与消息中间件"}]
STORAGE = "2 存储与消息中间件"
BANK = {
    "schema": 1,
    "domains": DOMAINS,
    "questions": {
        "DB-06": {"title": "InnoDB 一行记录的存储结构", "tier": "核心", "domain": STORAGE, "domain_id": "d2", "type": "深挖"},
        "DB-08": {"title": "单表数据量到多少要分表", "tier": "核心", "domain": STORAGE, "domain_id": "d2", "type": "场景"},
    },
}
MYSQL = {
    "name": "MySQL 存储引擎", "domain": "d2", "core_questions": ["DB-06", "DB-08"],
    "nodes": [
        {"id": "InnoDB行格式", "name": "InnoDB 行格式", "summary": "一行记录在页里怎么摆", "sources": ["MySQL 官方文档"], "outside_bank": False},
        {"id": "B+树容量与分表", "name": "B+ 树容量与分表", "summary": "层数与行数的关系", "sources": ["MySQL 官方文档"], "outside_bank": False},
    ],
    "question_map": {"DB-06": ["InnoDB行格式"], "DB-08": ["B+树容量与分表"]},
    "dependencies": [],
}
DOUBLEWRITE = {"id": "Doublewrite", "name": "Doublewrite", "summary": "双写缓冲", "sources": ["MySQL 官方文档"], "outside_bank": True}


@pytest.fixture()
def study(tmp_path):
    jsonio.write_json(tmp_path / "bank.json", BANK)
    return tmp_path


def on(study, day: str = "2026-11-28", checkin_days=()) -> Engine:
    moment = datetime.fromisoformat(f"{day}T10:00:00+08:00")
    return Engine(study, today=day, clock=lambda: moment, checkin_days=checkin_days)


def confirmed_map(study) -> Engine:
    """一个子领域走完提交、讨论、复核、确认。"""
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    engine.map_submit("mysql", MYSQL)
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    engine.map_confirm("mysql", {})
    return engine


# ── 快照落后、丢失、损坏 ────────────────────────────────────────────────────


def test_snapshot_and_map_files_are_rebuilt_from_the_event_log(study) -> None:
    """state.json 和 map.json 都是派生物：删掉、写坏，下一次读取都能原样重建。"""
    engine = confirmed_map(study)
    good_state = jsonio.read_json(study / "state.json")
    good_map = jsonio.read_json(study / "map.json")
    (study / "state.json").unlink()
    (study / "map.json").write_text("{ 半截", encoding="utf-8")
    assert engine.snapshot() == good_state
    assert jsonio.read_json(study / "map.json") == good_map
    (study / "state.json").write_text("不是 JSON", encoding="utf-8")
    assert engine.snapshot() == good_state


def test_interrupted_submit_is_completed_by_replay_and_the_section_can_be_confirmed(study) -> None:
    """事件已追加、map.json 没写成：重启后子领域的内容在，后面照常讨论、复核、确认。"""
    engine = on(study, "2026-11-20")
    engine.map_initialize()
    # 模拟「提交草稿」写到一半：事件落盘了，快照没来得及写。
    engine.journal.append("map.submit", {"section": "mysql", "domain": "d2", "name": MYSQL["name"], "draft": MYSQL})
    section = engine.map_section("mysql")
    assert [node["id"] for node in section["content"]["nodes"]] == ["InnoDB行格式", "B+树容量与分表"]
    assert section["review"]["status"] == "草稿"
    engine.map_discuss("mysql")
    engine.map_review("mysql", [], "study/reviews/mysql.md")
    assert engine.map_confirm("mysql", {})["map"]["complete"] is True
    assert jsonio.read_json(study / "map.json")["sections"]["mysql"]["nodes"] == MYSQL["nodes"]


def test_interrupted_change_confirmation_is_not_repeated(study) -> None:
    """变更确认的事件已追加、map.json 没写成：重启后提案已消化，不会被确认第二次。"""
    engine = confirmed_map(study)
    engine.map_propose({"id": "p1", "section": "mysql", "summary": "加 Doublewrite", "changes": {"add_nodes": [DOUBLEWRITE]}})
    engine.journal.append("map.change_confirmed", {"section": "mysql", "proposal": "p1", "summary": "加 Doublewrite"})
    assert engine.status()["map"]["pending_changes"] == []
    assert engine.curriculum_map()["sections"]["mysql"]["nodes"][-1]["id"] == "Doublewrite"
    assert engine.map_section("mysql")["review"]["changes"] == 1
    with pytest.raises(EngineError) as caught:
        engine.map_change_confirm("p1")
    assert caught.value.code == "NOT_FOUND"
    confirmations = [event for event in engine.journal.read() if event.type == E.MAP_CHANGE_CONFIRMED]
    assert len(confirmations) == 1


def test_replaying_the_log_alone_gives_the_same_map_as_the_engine(study) -> None:
    """只凭事件日志重放，得到的地图和引擎导出的 map.json 一致。"""
    engine = confirmed_map(study)
    engine.map_propose({"id": "p1", "section": "mysql", "summary": "加 Doublewrite", "changes": {"add_nodes": [DOUBLEWRITE]}})
    engine.map_change_confirm("p1")
    from poplar import curriculum

    assert curriculum.map_of(replay(engine.journal.read())) == jsonio.read_json(study / "map.json")


def test_fresh_engine_sees_the_latest_state_after_a_crash_before_snapshot(study) -> None:
    """题目的事件已追加、state.json 没写：新起的引擎读到的状态是追平之后的。"""
    engine = confirmed_map(study)
    engine.begin("DB-06")
    engine.journal.append("question.verdict", {"question": "DB-06", "kind": "主问", "verdict": "正确", "point": "", "reason": ""})
    fresh = on(study)
    assert len(fresh.question("DB-06")["attempt"]["verdicts"]) == 1
    assert fresh.snapshot()["questions"]["DB-06"]["attempts"][-1]["verdicts"][0]["verdict"] == "正确"


def test_snapshot_is_refreshed_when_the_bank_or_checkin_days_change(study) -> None:
    """题库重新生成过、或者今天刚打了卡：快照里的领域汇总和学习日要跟着变。"""
    engine = on(study, checkin_days=["2026-11-26"])
    engine.wrap_up(note="收尾")
    assert engine.snapshot()["days"] == ["2026-11-26", "2026-11-28"]
    import datetime as _dt
    fixed = lambda: _dt.datetime.fromisoformat("2026-11-28T10:00:00+08:00")
    later = Engine(study, today="2026-11-28", clock=fixed, checkin_days=["2026-11-26", "2026-11-27"])
    assert later.snapshot()["days"] == ["2026-11-26", "2026-11-27", "2026-11-28"]
    bank = {**BANK, "questions": {**BANK["questions"], "DB-10": {"title": "新题", "tier": "核心", "domain": STORAGE, "domain_id": "d2"}}}
    jsonio.write_json(study / "bank.json", bank)
    assert later.snapshot()["domains"][0]["core"] == 3


# ── 并发写 ──────────────────────────────────────────────────────────────────


def test_only_one_process_can_resume_different_paused_tasks(study) -> None:
    engine = confirmed_map(study)
    for question in ("DB-06", "DB-08"):
        engine.begin(question)
        engine.question_pause(question, mode="learn", next_point="从主问继续。")
    script = textwrap.dedent(
        """
        import sys
        from poplar.engine import Engine
        from poplar.errors import EngineError
        try:
            Engine(sys.argv[1]).question_resume(sys.argv[2], mode="learn")
        except EngineError as error:
            print(error.code)
        else:
            print("ok")
        """
    )

    def resume(question: str) -> str:
        return subprocess.run(
            [sys.executable, "-c", script, str(study), question], capture_output=True, text=True, encoding="utf-8", check=True,
        ).stdout.strip()

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(resume, ("DB-06", "DB-08")))

    assert sorted(outcomes) == ["TASK_IN_PROGRESS", "ok"]
    resumed = [event for event in engine.journal.read() if event.type == E.QUESTION_RESUME]
    assert len(resumed) == 1
    status = engine.status()
    assert [item["question"] for item in status["active"]] == [resumed[0].data["question"]]
    assert len(status["paused"]) == 1


def test_concurrent_writers_do_not_lose_or_interleave_events(study) -> None:
    """三个进程同时对同一个学习库各写 8 条：事件一条不少、序号连续、重放得出的状态完整。"""
    engine = confirmed_map(study)
    engine.begin("DB-06")
    script = textwrap.dedent(
        """
        import sys
        from poplar.engine import Engine
        engine = Engine(sys.argv[1])
        for index in range(int(sys.argv[2])):
            engine.verdict(sys.argv[3], "追问", "正确", point=f"{sys.argv[4]} 第 {index} 问")
        print("ok")
        """
    )
    workers = [
        subprocess.run([sys.executable, "-c", script, str(study), "8", "DB-06", f"进程{index}"], capture_output=True, text=True, encoding="utf-8")
        for index in range(3)
    ]
    assert [worker.stdout.strip() for worker in workers] == ["ok"] * 3, [worker.stderr for worker in workers]
    events = Journal(study / "events.jsonl").read()
    assert [event.seq for event in events] == list(range(1, len(events) + 1))
    points = sorted(record["point"] for record in (event.data for event in events if event.type == E.QUESTION_VERDICT))
    assert len(points) == 24 and len(set(points)) == 24
    state = replay(events)
    assert len(state["questions"]["DB-06"]["attempts"][-1]["verdicts"]) == 24
    assert engine.snapshot()["seq"] == len(events)
