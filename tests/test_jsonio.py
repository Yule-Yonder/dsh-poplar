"""jsonio 模块测试：原子替换、可重入的锁、并发的追加、落盘格式的确定性。"""

import json
import subprocess
import sys
from pathlib import Path

import pytest

from poplar import jsonio

REPO_ROOT = Path(__file__).resolve().parent.parent

# 并发测试用的子进程脚本：每个进程往同一个文件追加一批记录。
_WORKER = (
    "import sys\n"
    "from poplar import jsonio\n"
    "path, tag, count = sys.argv[1], sys.argv[2], int(sys.argv[3])\n"
    'jsonio.append_jsonl(path, [{"进程": tag, "序号": index} for index in range(count)])\n'
)


def test_roundtrip_keeps_chinese_and_trailing_newline(tmp_path):
    """写出去的中文原样可读，换行是 LF，末尾带换行，内容和 dumps 完全一致。"""
    path = tmp_path / "state.json"
    data = {"题目": {"DB-06": {"状态": "待复测"}}, "数字": [1, 2.5, None]}
    jsonio.write_json(path, data)
    assert jsonio.read_json(path) == data
    raw = path.read_bytes()
    assert raw.startswith(b"{\n")
    assert raw.endswith(b"\n")
    assert b"\r" not in raw
    assert "题目".encode("utf-8") in raw
    assert b"\\u" not in raw
    assert raw == jsonio.dumps(data).encode("utf-8")


def test_missing_file_returns_copy_of_default(tmp_path):
    """文件不存在时返回默认值；调用方改了它，不能污染传进来的那个对象。"""
    missing = tmp_path / "nope.json"
    assert jsonio.read_json(missing) is None
    sentinel = {"a": [1]}
    got = jsonio.read_json(missing, sentinel)
    assert got == sentinel
    got["a"].append(2)
    assert sentinel == {"a": [1]}


def test_same_data_writes_identical_bytes(tmp_path):
    """同样的数据写两次，字节完全一样。state.json 要进 git，不能每次重写都有无谓的差异。"""
    first = tmp_path / "a.json"
    second = tmp_path / "b.json"
    for target in (first, second):
        jsonio.write_json(
            target,
            {"题目": {"DB-06": ["判定", "闭环"], "DB-08": ["开始"]}, "学习日": ["2026-11-25", "2026-11-26"]},
        )
    assert first.read_bytes() == second.read_bytes()


def test_corrupt_file_raises_instead_of_reading_as_empty(tmp_path):
    """文件在但内容坏了，直接报错：这说明有人手改过，不能悄悄当成空的。"""
    path = tmp_path / "state.json"
    path.write_text("{ 半截", encoding="utf-8")
    with pytest.raises(json.JSONDecodeError):
        jsonio.read_json(path)


def test_unserializable_data_changes_nothing(tmp_path):
    path = tmp_path / "state.json"
    jsonio.write_json(path, {"旧": 1})
    before = path.read_bytes()
    with pytest.raises(TypeError):
        jsonio.write_json(path, {"坏": object()})
    assert path.read_bytes() == before
    assert [entry.name for entry in tmp_path.iterdir() if entry.suffix == ".tmp"] == []


def test_failed_replace_keeps_original_and_cleans_up(tmp_path, monkeypatch):
    """替换这一步失败：原文件原样保留，临时文件被删掉。"""

    def refuse(source, target):
        raise PermissionError("被占用")

    path = tmp_path / "state.json"
    jsonio.write_json(path, {"旧": 1})
    before = path.read_bytes()
    monkeypatch.setattr(jsonio, "_replace", refuse)
    with pytest.raises(PermissionError):
        jsonio.write_json(path, {"新": 2})
    assert path.read_bytes() == before
    assert [entry.name for entry in tmp_path.iterdir() if entry.suffix == ".tmp"] == []


def test_replace_retries_before_giving_up(tmp_path, monkeypatch):
    """目标被短暂占用时重试几次，占用消失后写入成功。"""
    attempts = []
    real_replace = jsonio.os.replace

    def flaky(source, target):
        attempts.append(target)
        if len(attempts) < 3:
            raise PermissionError("被占用")
        real_replace(source, target)

    monkeypatch.setattr(jsonio.os, "replace", flaky)
    monkeypatch.setattr(jsonio.time, "sleep", lambda seconds: None)
    path = tmp_path / "state.json"
    jsonio.write_json(path, {"新": 2})
    assert len(attempts) == 3
    assert jsonio.read_json(path) == {"新": 2}


def test_lock_is_reentrant_in_one_process(tmp_path):
    """事务里拿了锁，里面再调写入函数（它会再拿同一把锁），不会把自己锁死。"""
    path = tmp_path / "state.json"
    with jsonio.file_lock(path):
        with jsonio.file_lock(path):
            jsonio.write_json(path, {"嵌套": True})
    assert jsonio.read_json(path) == {"嵌套": True}
    assert jsonio.lock_path_of(path).name == "state.json.lock"


def test_locks_of_different_files_do_not_block_each_other(tmp_path):
    with jsonio.file_lock(tmp_path / "a.json"):
        with jsonio.file_lock(tmp_path / "b.json"):
            pass


def test_append_jsonl_one_record_per_line(tmp_path):
    path = tmp_path / "events.jsonl"
    jsonio.append_jsonl(path, [{"序号": 1, "类型": "开始"}, {"序号": 2, "类型": "判定", "理由": "含 中文 与,\n换行"}])
    jsonio.append_jsonl(path, [{"序号": 3}])
    jsonio.append_jsonl(path, [])
    raw = path.read_bytes()
    assert raw.count(b"\n") == 3
    assert b"\r" not in raw
    records = jsonio.read_jsonl(path)
    assert [record["序号"] for record in records] == [1, 2, 3]
    assert records[1]["理由"] == "含 中文 与,\n换行"


def test_read_jsonl_missing_and_broken(tmp_path):
    assert jsonio.read_jsonl(tmp_path / "nope.jsonl") == []
    assert jsonio.lines_of(tmp_path / "nope.jsonl") == []
    path = tmp_path / "events.jsonl"
    path.write_text('{"a": 1}\n\n不是json\n', encoding="utf-8")
    assert jsonio.lines_of(path) == ['{"a": 1}', "不是json"]
    with pytest.raises(json.JSONDecodeError):
        jsonio.read_jsonl(path)


def test_concurrent_appends_do_not_interleave(tmp_path):
    """四个进程同时往一个日志追加，最后每条记录都是完整的一行。"""
    path = tmp_path / "events.jsonl"
    workers = [
        subprocess.Popen([sys.executable, "-c", _WORKER, str(path), f"p{index}", "200"], cwd=REPO_ROOT)
        for index in range(4)
    ]
    for worker in workers:
        assert worker.wait(timeout=120) == 0
    records = jsonio.read_jsonl(path)
    assert len(records) == 800
    assert all(set(record) == {"进程", "序号"} for record in records)
    assert len(path.read_text(encoding="utf-8").splitlines()) == 800
