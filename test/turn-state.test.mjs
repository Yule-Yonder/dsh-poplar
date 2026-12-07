/** 轮次状态：什么时候该提醒，以及同一轮只提醒一次。 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTurnTracker, isControlMessage, textOfContent } from '../lib/turn-state.js'

test('取文本块：只取 type 为 text 的，用换行拼接', () => {
  assert.equal(textOfContent([{ type: 'text', text: '判定：正确' }]), '判定：正确')
  assert.equal(textOfContent([{ type: 'text', text: 'a' }, { type: 'reasoning', text: 'r' }, { type: 'text', text: 'b' }]), 'a\nb')
  assert.equal(textOfContent([{ type: 'tool-call', id: 'x' }, null, '字符串']), '')
  assert.equal(textOfContent(undefined), '')
  assert.equal(textOfContent('就是一段文字'), '')
})

test('四个条件都满足才提醒：进行中、有学员消息、没有记录、本轮没提醒过', () => {
  const cases = [
    { active: true, user: true, recorded: false, remind: true },
    { active: false, user: true, recorded: false, remind: false },
    { active: true, user: false, recorded: false, remind: false },
    { active: true, user: true, recorded: true, remind: false },
  ]
  for (const [index, scenario] of cases.entries()) {
    const tracker = createTurnTracker()
    const id = `s${index}`
    tracker.startTurn(id, 1)
    if (scenario.active) tracker.noteActive(id)
    if (scenario.user) tracker.noteUser(id)
    if (scenario.recorded) tracker.noteRecorded(id)
    assert.equal(tracker.claimReminder(id, 1), scenario.remind, JSON.stringify(scenario))
  }
})

test('同一轮只提醒一次；换了轮次状态清空', () => {
  const tracker = createTurnTracker()
  tracker.startTurn('s', 1)
  tracker.noteUser('s')
  tracker.noteActive('s')
  assert.equal(tracker.claimReminder('s', 1), true)
  assert.equal(tracker.claimReminder('s', 1), false, '本轮已经提醒过')
  assert.equal(tracker.claimReminder('s', 1), false)

  tracker.startTurn('s', 2)
  assert.equal(tracker.claimReminder('s', 2), false, '新的一轮还没有学员消息')
  tracker.noteUser('s')
  assert.equal(tracker.claimReminder('s', 2), false, '新的一轮还不知道是否进行中')
  tracker.noteActive('s')
  assert.equal(tracker.claimReminder('s', 2), true)
})

test('轮次号按字符串比较：数字 2 和字符串 "2" 是同一轮', () => {
  const tracker = createTurnTracker()
  tracker.startTurn('s', 2)
  tracker.noteUser('s')
  tracker.noteActive('s')
  assert.equal(tracker.claimReminder('s', '2'), true)
  assert.equal(tracker.stateOf('s').turn, '2')
})

test('不知道轮次号的记录记到当前轮次，不清空', () => {
  const tracker = createTurnTracker()
  tracker.startTurn('s', 7)
  tracker.noteUser('s')
  tracker.noteActive('s')
  tracker.noteRecorded('s')
  tracker.noteAssistant('s', '7', '好的')
  const state = tracker.stateOf('s')
  assert.equal(state.turn, '7')
  assert.equal(state.userSeen, true)
  assert.equal(state.recorded, true)
  assert.equal(state.text, '好的')
  assert.equal(tracker.claimReminder('s', 7), false)
})

test('各会话互不影响；销毁后忘掉', () => {
  const tracker = createTurnTracker()
  tracker.startTurn('a', 1)
  tracker.noteUser('a')
  tracker.noteActive('a')
  assert.equal(tracker.claimReminder('b', 1), false, 'b 会话什么都没发生')
  assert.equal(tracker.size(), 2)
  tracker.forget('a')
  tracker.forget('b')
  assert.equal(tracker.size(), 0)
  assert.equal(tracker.stateOf('a'), undefined)
})

test('推进口令：整句是「继续」「开始」才算，带内容的照常算学员消息', () => {
  for (const text of ['继续', '继续吧', '继续吧。', '开始', '开始！', '开始学习', '下一问', '下一题', '没有了', '好的', '嗯', 'OK', 'ok～', '好']) {
    assert.equal(isControlMessage(text), true, JSON.stringify(text))
  }
  for (const text of ['继续学习一下锁升级', '我不会', '给点提示', '65535', '记录头 5 个字节', '为什么？', '', '   ']) {
    assert.equal(isControlMessage(text), false, JSON.stringify(text))
  }
})
