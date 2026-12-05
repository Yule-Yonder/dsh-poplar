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

test('学习足迹只记录开始、闭环和复习事件', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'poplar-activity-'))
  try {
    const types = ['question.begin', 'question.verdict', 'question.close', 'question.retest', 'srs.grade']
    await writeFile(join(dir, 'events.jsonl'), types.map(type => JSON.stringify({ day: '2026-12-06', type, data: type === 'question.retest' ? { verdicts: [{ verdict: '正确' }] } : {} })).join('\n') + '\n')
    const result = await readMastery(dir, {})
    assert.deepEqual(result.activity.map(item => item.type), ['question.begin', 'question.close', 'question.retest', 'srs.grade'])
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
