"""events 模块测试：追加、序号连续、时钟注入、日志被动过时的报错。"""

import json
from datetime import datetime, timedelta, timezone

import pytest

from poplar import events, jsonio
from poplar.events import Event, Journal, JournalError
from poplar.vocab import EventType, VocabError

TZ = timezone(timedelta(hours=8))
NOON = datetime(2026, 11, 28, 12, 0, 0, tzinfo=TZ)


def fixed_clock(*moments: datetime):
    """造一个每次调用都往前走一格的时钟。"""
    iterator = iter(moments)
    return lambda: next(iterator, moments[-1])


def test_append_assigns_consecutive_seq_and_local_day(tmp_path):
    journal = Journal(tmp_path / "events.jsonl", clock=fixed_clock(NOON))
    first = journal.append(EventType.QUESTION_BEGIN, {"题号": "DB-06"})
    second = journal.append(EventType.QUESTION_VERDICT, {"题号": "DB-06", "判定": "正确"})

    assert first.seq == 1
    assert first.at == "2026-11-28T12:00:00+08:00"
    assert first.day == "2026-11-28"
    assert second.seq == 2
    assert second.type == "question.verdict"

    records = [json.loads(line) for line in (tmp_path / "events.jsonl").read_text(encoding="utf-8").splitlines()]
    assert records[0] == {"seq": 1, "at": "2026-11-28T12:00:00+08:00", "day": "2026-11-28", "type": "question.begin", "data": {"题号": "DB-06"}}
    assert "题号" in (tmp_path / "events.jsonl").read_text(encoding="utf-8"), "中文要原样落盘"
    assert journal.read() == [first, second]


def test_day_is_the_local_date_of_at(tmp_path):
    """23:30 之后过了两小时：学习日跟着本地日期走。"""
    journal = Journal(tmp_path / "events.jsonl", clock=fixed_clock(datetime(2026, 11, 27, 23, 30, tzinfo=TZ), datetime(2026, 11, 28, 1, 30, tzinfo=TZ)))
    assert journal.append(EventType.SESSION_WRAP_UP, {}).day == "2026-11-27"
    assert journal.append(EventType.SESSION_WRAP_UP, {}).day == "2026-11-28"


def test_historical_events_can_specify_at_and_day(tmp_path):
    """迁移历史数据时，时间和学习日由迁移脚本指定。"""
    journal = Journal(tmp_path / "events.jsonl", clock=fixed_clock(NOON))
    old = journal.append(EventType.QUESTION_CLOSE, {"题号": "DB-06"}, at=datetime(2026, 11, 25, 20, 0, tzinfo=TZ))
    assert old.seq == 1
    assert old.at == "2026-11-25T20:00:00+08:00"
    assert old.day == "2026-11-25"
    pinned = journal.append(EventType.QUESTION_RETEST, {"题号": "DB-06"}, at=datetime(2026, 11, 26, 9, 0, tzinfo=TZ), day="2026-11-25")
    assert pinned.day == "2026-11-25", "学习日可以和 at 的日期不同"
    assert journal.append(EventType.SESSION_WRAP_UP, {}).seq == 3


def test_append_batch_is_contiguous_and_atomic(tmp_path):
    journal = Journal(tmp_path / "events.jsonl", clock=fixed_clock(NOON))
    batch = journal.append_batch([
        (EventType.QUESTION_BEGIN, {"题号": "DB-08"}),
        (EventType.QUESTION_CLOSE, {"题号": "DB-08"}, datetime(2026, 11, 26, 21, 0, tzinfo=TZ)),
    ])
    assert [event.seq for event in batch] == [1, 2]
    assert [event.day for event in batch] == ["2026-11-28", "2026-11-26"]
    with pytest.raises(TypeError):
        journal.append_batch([(EventType.QUESTION_BEGIN, "不是对象")])
    assert journal.last_seq() == 2, "整批都没写进去"
    assert len(journal.read()) == 2


def test_invalid_events_are_refused_before_writing(tmp_path):
    journal = Journal(tmp_path / "events.jsonl", clock=fixed_clock(NOON))
    with pytest.raises(VocabError):
        journal.append("question.unknown", {})
    with pytest.raises(TypeError):
        journal.append(EventType.QUESTION_BEGIN, None)
    with pytest.raises(ValueError):
        journal.append(EventType.QUESTION_BEGIN, {}, at=datetime(2026, 11, 28, 12, 0))
    assert journal.last_seq() == 0
    assert not (tmp_path / "events.jsonl").exists()


def test_two_journals_on_one_log_keep_seq_contiguous(tmp_path):
    """两个实例（相当于两个进程）交替追加，序号仍然连续。"""
    path = tmp_path / "events.jsonl"
    first, second = Journal(path, clock=fixed_clock(NOON)), Journal(path, clock=fixed_clock(NOON))
    assert first.append(EventType.SESSION_WRAP_UP, {"谁": 1}).seq == 1
    assert second.append(EventType.SESSION_WRAP_UP, {"谁": 2}).seq == 2
    assert second.append(EventType.SESSION_WRAP_UP, {"谁": 3}).seq == 3
    assert first.append(EventType.SESSION_WRAP_UP, {"谁": 4}).seq == 4
    assert [event.data["谁"] for event in first.read()] == [1, 2, 3, 4]


def test_empty_or_missing_log(tmp_path):
    path = tmp_path / "events.jsonl"
    journal = Journal(path, clock=fixed_clock(NOON))
    assert journal.read() == []
    assert journal.last_seq() == 0
    path.write_text("", encoding="utf-8")
    assert journal.read() == []
    assert journal.last_seq() == 0


def _write(path, records):
    path.write_text("".join(json.dumps(record, ensure_ascii=False) + "\n" for record in records), encoding="utf-8")


def _good(seq):
    return {"seq": seq, "at": "2026-11-28T12:00:00+08:00", "day": "2026-11-28", "type": "question.begin", "data": {}}


@pytest.mark.parametrize(
    "records, reason",
    [
        ([_good(2)], "序号"),
        ([_good(1), _good(3)], "序号"),
        ([_good(1), _good(1)], "序号"),
        ([_good(1), _good(2), _good(2)], "序号"),
        ([{**_good(1), "seq": "1"}], "序号"),
        ([{**_good(1), "seq": True}], "序号"),
        ([{**_good(1), "type": "question.unknown"}], "事件类型"),
        ([{**_good(1), "at": "昨天中午"}], "时间格式"),
        ([{**_good(1), "at": "2026-11-28 12:00"}], "时区"),
        ([{**_good(1), "at": "2026-11-28T12:00:00"}], "时区"),
        ([{**_good(1), "day": "2026/11/28"}], "学习日"),
        ([{**_good(1), "day": "2026-13-40"}], "学习日"),
        ([{**_good(1), "data": []}], "data"),
        ([{key: value for key, value in _good(1).items() if key != "day"}], "缺字段"),
        (["不是对象"], "不是一个对象"),
        ([None], "不是一个对象"),
    ],
)
def test_tampered_log_is_reported_not_guessed(tmp_path, records, reason):
    """日志被动过就报错，并指出是哪一行、什么问题。"""
    path = tmp_path / "events.jsonl"
    _write(path, records)
    with pytest.raises(JournalError) as caught:
        Journal(path).read()
    assert reason in str(caught.value)
    assert "details" in dir(caught.value)


def test_read_reports_the_offending_line_number(tmp_path):
    path = tmp_path / "events.jsonl"
    _write(path, [_good(1), _good(2), _good(4)])
    with pytest.raises(JournalError) as caught:
        Journal(path).read()
    assert caught.value.details["line"] == 3
    assert caught.value.details["expected"] == 3
    assert "第 3 行" in str(caught.value)


def test_non_json_line(tmp_path):
    path = tmp_path / "events.jsonl"
    path.write_text(json.dumps(_good(1)) + "\n断掉的一行\n", encoding="utf-8")
    with pytest.raises(JournalError):
        Journal(path).read()


def test_last_seq_reads_only_the_last_line(tmp_path):
    path = tmp_path / "events.jsonl"
    _write(path, [_good(index) for index in range(1, 2000)])
    assert Journal(path).last_seq() == 1999
    path.write_text(json.dumps(_good(1)) + "\n" + "不是json", encoding="utf-8")
    assert Journal(path).last_seq() == 1, "末尾的残行不算数，看最后一行完整的记录"
    assert len(Journal(path).read()) == 1


def test_partial_last_line_is_ignored_and_cut_before_the_next_append(tmp_path):
    """追加写到一半中断，末尾留下残行：读的时候不认它，下次追加之前把它截掉，日志照常可用。"""
    path = tmp_path / "events.jsonl"
    journal = Journal(path, clock=fixed_clock(NOON))
    journal.append("session.wrap_up", {"note": "第一条"})
    journal.append("session.wrap_up", {"note": "第二条"})
    with path.open("ab") as handle:
        handle.write('{"seq":3,"at":"2026-11-28T12:0'.encode("utf-8"))  # 模拟写到一半
    assert [event.seq for event in journal.read()] == [1, 2]
    assert journal.last_seq() == 2
    third = journal.append("session.wrap_up", {"note": "第三条"})
    assert third.seq == 3
    assert [event.seq for event in journal.read()] == [1, 2, 3]
    assert journal.last_seq() == 3
    # 整个文件只有一行残行
    path.write_bytes('{"seq":1,"at":"20'.encode("utf-8"))
    assert Journal(path).read() == [] and Journal(path).last_seq() == 0


def test_last_line_handles_crlf_and_no_trailing_newline(tmp_path):
    path = tmp_path / "events.jsonl"
    path.write_bytes(json.dumps(_good(7)).encode("utf-8"))
    assert Journal(path).last_seq() == 7
    path.write_bytes((json.dumps(_good(7)) + "\r\n").encode("utf-8"))
    assert Journal(path).last_seq() == 7


def test_event_record_roundtrip(tmp_path):
    event = Event(seq=1, at="2026-11-28T12:00:00+08:00", day="2026-11-28", type="question.begin", data={"题号": "DB-06"})
    assert jsonio.dumps(event.as_record()).startswith("{\n")
    assert Event(**event.as_record()) == event
    assert events.day_of(NOON) == "2026-11-28"
    assert events.now_local().utcoffset() is not None
