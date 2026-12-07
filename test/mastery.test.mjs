import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readMastery } from '../lib/mastery.js'

test('掌握度投影只列判定并保留领域及归因', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-mastery-'))
  try {
    const events = [
      { day: '2026-11-30', type: 'question.verdict', data: { question: 'DB-06', kind: '主问', verdict: '正确', reason: '理解正确' } },
      { day: '2026-12-01', type: 'question.retest', data: { question: 'DB-06', verdicts: [{ kind: '追问', verdict: '错误' }] } },
      { type: 'other', data: { secret: '不应输出' } },
    ]
    await writeFile(join(dir, 'events.jsonl'), events.map(JSON.stringify).join('\n') + '\n')
    const value = await readMastery(dir, { domains: [{ id: 'DB', passed: 1 }], relearn: [{ question: 'DB-06', attribution: { analysis: '遗漏' } }] })
    assert.deepEqual(value.history.map(item => item.mode), ['复测', '学习'])
    assert.equal(value.relearn[0].attribution.analysis, '遗漏')
    assert.equal(JSON.stringify(value).includes('不应输出'), false)
    assert.equal(value.historyTruncated, false)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('限制历史数量并在日志损坏时提示', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-mastery-'))
  try {
    const line = JSON.stringify({ type: 'question.verdict', day: '2026-12-01', data: { question: 'DB-06', kind: '主问', verdict: '正确' } })
    await writeFile(join(dir, 'events.jsonl'), (line + '\n').repeat(201))
    const result = await readMastery(dir, {})
    assert.equal(result.history.length, 200)
    assert.equal(result.historyTruncated, true)
    await writeFile(join(dir, 'events.jsonl'), line + '\n' + '{"type":"question.ver')
    const partial = await readMastery(dir, {})
    assert.equal(partial.history.length, 1)
    assert.equal(partial.historyTruncated, true)
    assert.equal(partial.historyError, null)
    await writeFile(join(dir, 'events.jsonl'), '{bad\n')
    assert.ok((await readMastery(dir, {})).historyError)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('学习足迹带时间戳记录全部学习事件，供时长估算', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-activity-'))
  try {
    const events = [
      { day: '2026-12-06', type: 'question.begin', at: '2026-12-06T09:30:00+08:00', data: {} },
      { day: '2026-12-06', type: 'question.verdict', at: '2026-12-06T09:43:00+08:00', data: { verdict: '部分正确' } },
      { day: '2026-12-06', type: 'question.hint', at: '2026-12-06T10:09:00+08:00', data: {} },
      { day: '2026-12-06', type: 'question.close', at: '2026-12-06T10:56:00+08:00', data: {} },
      { day: '2026-12-06', type: 'session.wrap_up', at: '2026-12-06T11:01:00+08:00', data: {} },
      { day: '2026-12-05', type: 'question.begin', at: '2026-12-05T09:00:00+08:00', data: {} },
    ]
    await writeFile(join(dir, 'events.jsonl'), events.map(JSON.stringify).join('\n') + '\n')
    const result = await readMastery(dir, {})
    assert.deepEqual(result.activity.map(item => item.type),
      ['question.begin', 'question.verdict', 'question.hint', 'question.close', 'session.wrap_up', 'question.begin'])
    assert.equal(result.activity[1].verdict, '部分正确')
    assert.equal(result.activity[0].at, '2026-12-06T09:30:00+08:00')
  } finally { await rm(dir, { recursive: true, force: true }) }
})


test('复测顺延或空操作不算复习', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-activity-defer-'))
  try {
    const events = [{ defer: true, verdicts: [] }, { verdicts: [] }, { done: true, verdicts: [] }, { verdicts: [{ verdict: '正确' }] }]
    await writeFile(join(dir, 'events.jsonl'), events.map(data => JSON.stringify({ day: '2026-12-06', type: 'question.retest', data })).join('\n') + '\n')
    assert.equal((await readMastery(dir, {})).activity.length, 2)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('收尾复述算学习足迹，补录的不算', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-activity-recite-'))
  try {
    const events = [
      { day: '2026-12-06', at: '2026-12-06T10:30:00+08:00', data: { verdict: '部分正确', passed: false } },
      { day: '2026-12-06', at: '2026-12-06T10:41:00+08:00', data: { verdict: '正确', passed: true } },
      // 往已闭环的学习里追记的复述：记在当时那一天，不算今天新发生的学习。
      { day: '2026-11-25', at: '2026-11-25T10:40:00+08:00', data: { verdict: '正确', passed: true, backfill: true } },
    ]
    await writeFile(join(dir, 'events.jsonl'), events.map((event) => JSON.stringify({ type: 'question.recite', ...event })).join('\n') + '\n')
    const result = await readMastery(dir, {})
    assert.deepEqual(result.activity.map((item) => [item.day, item.verdict]), [['2026-12-06', '部分正确'], ['2026-12-06', '正确']])
    assert.deepEqual(result.history, [], '收尾复述不进判定历史：那里只列逐问的判定')
  } finally { await rm(dir, { recursive: true, force: true }) }
})
