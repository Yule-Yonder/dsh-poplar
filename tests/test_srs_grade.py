"""srs_grade 测试：复习评分只记事件、不动状态；参数类型与卡片必须在册。

调度注释本身的计算与写回在学习库的适配层（srs_write），引擎这一半只做留痕：
评分前后各是什么注释，原样记进事件日志，将来对账、一致性检查都有据可查。
"""

import json
from datetime import datetime

import pytest

from poplar import jsonio
from poplar.engine import Engine
from poplar.errors import EngineError
from poplar.vocab import EventType as E
from support import d

from test_engine import BANK, CHECKS_OK, complete_map, on

NOTE = "vault/10-笔记/知识图谱/InnoDB行格式.md"


def study(tmp_path):
    jsonio.write_json(tmp_path / "bank.json", BANK)
    return tmp_path


def engine_with_card(tmp_path) -> Engine:
    """地图完整、一道题进行中、带一张已登记的卡。评分要评的卡必须在册。"""
    complete_map(study(tmp_path))
    engine = on(tmp_path, d(2))
    engine.begin("DB-06")
    engine.node_create({"id": "InnoDB行格式", "name": "InnoDB行格式", "domain": "2 存储与消息中间件"})
    engine.card_add("InnoDB行格式", source="误区", front="记录头有几个字节？", back="5 字节", question_id="DB-06")
    return engine


def grade(engine: Engine, **overrides):
    args = {
        "card_id": "InnoDB行格式-1",
        "file": NOTE,
        "line": 62,
        "rating": "记得",
        "before_due": "2026-11-25",
        "before_interval": 1,
        "before_ease": 250,
        "after_due": "2026-11-27",
        "after_interval": 3,
        "after_ease": 250,
    }
    args.update(overrides)
    return engine.srs_grade(**args)


def test_grade_records_the_event_and_leaves_the_state_alone(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    before_state = engine.state()

    result = grade(engine)

    assert result["recorded"] is True
    assert result["today"] == d(2)
    assert result["rating"] == "记得"
    events = jsonio.read_jsonl(tmp_path / "events.jsonl")
    last = events[-1]
    assert last["type"] == E.SRS_GRADE.value
    assert last["data"] == {
        "card_id": "InnoDB行格式-1",
        "file": NOTE,
        "line": 62,
        "rating": "记得",
        "before": {"due": "2026-11-25", "interval": 1, "ease": 250},
        "after": {"due": "2026-11-27", "interval": 3, "ease": 250},
    }
    after_state = engine.state()
    assert after_state["cards"] == before_state["cards"], "评分不改卡片状态"
    assert after_state["seq"] == before_state["seq"] + 1


def test_grade_accepts_a_new_card_without_before(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    grade(engine, before_due=None, before_interval=None, before_ease=None)
    last = jsonio.read_jsonl(tmp_path / "events.jsonl")[-1]
    assert last["data"]["before"] is None


def test_operation_id_is_idempotent_and_rejects_conflicting_event(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    grade(engine, operation_id="review-op-1")
    count = len(engine.journal.read())
    grade(engine, operation_id="review-op-1")
    assert len(engine.journal.read()) == count
    with pytest.raises(EngineError):
        grade(engine, operation_id="review-op-1", rating="较难")
    assert len(engine.journal.read()) == count


def test_vault_card_event_does_not_register_card_and_replays(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    original = engine.state()["cards"]
    card_id = "vault-" + "a" * 64
    grade(engine, card_id=card_id, source="vault")
    assert jsonio.read_jsonl(tmp_path / "events.jsonl")[-1]["data"]["source"] == "vault"
    assert on(tmp_path, d(2)).state()["cards"] == original
    with pytest.raises(EngineError):
        grade(engine, card_id="wrong", source="vault")


def test_grade_rejects_a_partial_before(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    with pytest.raises(EngineError) as caught:
        grade(engine, before_interval=None)
    assert caught.value.code == "BAD_EVENT"


def test_grade_rejects_an_unknown_rating(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    with pytest.raises(EngineError) as caught:
        grade(engine, rating="还行")
    assert caught.value.code == "VOCAB"


def test_grade_rejects_a_card_the_engine_does_not_know(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    with pytest.raises(EngineError) as caught:
        grade(engine, card_id="聚簇索引与二级索引-1")
    assert caught.value.code == "NOT_FOUND"


def test_grade_rejects_bad_dates(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    with pytest.raises(EngineError) as caught:
        grade(engine, after_due="2026-13-45")
    assert caught.value.code == "BAD_EVENT"


def test_grade_rejects_non_numeric_line_interval_ease(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    for key, value in (
        ("line", "62"),
        ("after_interval", "3"),
        ("after_ease", "250.5张"),
        ("before_interval", True),  # 布尔不是数字：isinstance(True, int) 是真，要单独排除
    ):
        with pytest.raises(EngineError) as caught:
            grade(engine, **{key: value})
        assert caught.value.code == "BAD_EVENT", key


def test_grade_rejects_a_negative_interval(tmp_path) -> None:
    engine = engine_with_card(tmp_path)
    with pytest.raises(EngineError) as caught:
        grade(engine, after_interval=-1)
    assert caught.value.code == "BAD_EVENT"
