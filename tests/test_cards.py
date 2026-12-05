"""cards 模块测试：题目预算、全天上限、停发阈值、改写不算新卡。"""

import pytest

from poplar import cards
from poplar.errors import EngineError
from poplar.vocab import EventType as E
from support import Script, d, replayed

ROW = "InnoDB行格式"


def with_cards(tier: str, count: int, day: str = d(1)) -> dict:
    script = Script()
    script.begin("DB-06", d(0), tier=tier)
    script.cards([f"节点{index}" for index in range(count)], day)
    return replayed(script.events)


@pytest.mark.parametrize("tier, count, expected", [
    ("核心", 8, None),
    ("核心", 12, None),
    ("核心", 7, "还差 1"),
    ("核心", 0, "还差 8"),
    ("核心", 13, "已超 1"),
    ("普通", 1, None),
    ("普通", 2, None),
    ("普通", 0, "还差 1"),
    ("普通", 3, "已超 1"),
])
def test_close_budget_gap(tier, count, expected) -> None:
    state = with_cards(tier, count)
    gap = cards.close_budget_gap(state, state["questions"]["DB-06"])
    if expected is None:
        assert gap is None
        return
    assert gap["item"] == "卡片数"
    assert gap["missing"][0].startswith(f"DB-06 现有 {count} 张，预算 ")
    assert expected in gap["missing"][0]


def test_budget_constants_match_the_design() -> None:
    assert cards.BUDGET == {"核心": (8, 12), "普通": (1, 2), "自查": (0, 0)}
    assert cards.DAILY_NEW_LIMIT == 20
    assert cards.DUE_PILEUP == 60, "超过 60 才停发，不是达到 60"


def test_cards_are_counted_per_question() -> None:
    script = Script()
    script.begin("DB-06", d(0))
    script.begin("DB-08", d(0))
    script.cards(["A", "B", "C"], d(1), question="DB-06")
    script.cards(["A", "D"], d(1), question="DB-08")
    state = replayed(script.events)
    assert len(cards.cards_of(state, "DB-06")) == 3
    assert len(cards.cards_of(state, "DB-08")) == 2
    assert cards.new_cards_on(state, d(1)) == 5
    assert cards.new_cards_on(state, d(2)) == 0


def test_check_add_respects_the_question_budget() -> None:
    state = with_cards("核心", 12)
    with pytest.raises(EngineError) as caught:
        cards.check_add(state, node_id="新节点", tier="核心", today=d(2), due_count=0, question_id="DB-06")
    assert caught.value.code == "CARD_BUDGET"
    assert "到预算上限 12 张" in caught.value.message
    assert cards.check_add(with_cards("核心", 11), node_id="新节点", tier="核心", today=d(2), due_count=0, question_id="DB-06") == "新节点-1"


def test_self_check_questions_get_no_cards() -> None:
    with pytest.raises(EngineError) as caught:
        cards.check_add(replayed([]), node_id="X", tier="自查", today=d(0), due_count=None, question_id="OS-03")
    assert caught.value.code == "CARD_BUDGET"
    assert "自查题不出卡" in caught.value.message


def test_daily_limit_counts_every_new_card_of_the_day() -> None:
    script = Script()
    script.cards([f"节点{index}" for index in range(20)], d(3), question=None)
    state = replayed(script.events)
    with pytest.raises(EngineError) as caught:
        cards.check_add(state, node_id="新节点", tier=None, today=d(3), due_count=None)
    assert caught.value.code == "CARD_BUDGET"
    assert "到全天上限 20 张" in caught.value.message
    assert cards.check_add(state, node_id="新节点", tier=None, today=d(4), due_count=None) == "新节点-1", "第二天重新计数"


def test_due_pileup_stops_new_cards_only_above_sixty() -> None:
    state = replayed([])
    assert cards.check_add(state, node_id="X", tier=None, today=d(0), due_count=60) == "X-1"
    assert cards.check_add(state, node_id="X", tier=None, today=d(0), due_count=None) == "X-1", "不知道到期数就不查"
    with pytest.raises(EngineError) as caught:
        cards.check_add(state, node_id="X", tier=None, today=d(0), due_count=61)
    assert "停发新卡" in caught.value.message


def test_revising_a_card_is_not_a_new_card() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.card(ROW, day=d(1), question=None)
    script.add(E.CARD_REVISE, d(2), id=f"{ROW}-1", back="改写后的答案")
    state = replayed(script.events)
    assert cards.new_cards_on(state, d(2)) == 0
    assert cards.new_cards_on(state, d(1)) == 1
    assert state["cards"][f"{ROW}-1"]["revisions"] == 1


def test_next_card_id_skips_used_numbers() -> None:
    script = Script()
    script.node(ROW, d(0))
    script.card(ROW, f"{ROW}-2", d(1), question=None)
    assert cards.check_add(replayed(script.events), node_id=ROW, tier=None, today=d(1), due_count=None) == f"{ROW}-1"


def test_card_data_validates_content() -> None:
    good = cards.card_data(replayed([]), {"source": "误区", "front": " 记录头几字节？ ", "back": " 5 字节 "})
    assert good == {"source": "误区", "front": "记录头几字节？", "back": "5 字节"}
    for bad in ({"source": "随便", "front": "q", "back": "a"}, {"source": "误区", "front": "", "back": "a"}, {"source": "误区", "front": "q"}):
        with pytest.raises(EngineError):
            cards.card_data(replayed([]), bad)
