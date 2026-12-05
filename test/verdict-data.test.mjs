import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readVerdictResult, verdictCards } from '../src/verdict-data.js'

const block = (name, data) => ({ name, content: [{ type: 'text', text: JSON.stringify(data) }] })
const record = (verdict, reason) => ({ verdict, kind: '追问', point: '溢出', reason })

test('判定卡只展示学习调用最后一条真实判定', () => {
  const result = readVerdictResult(block('study_verdict', { ok: true, data: { question: { question: 'DB-06', attempt: { verdicts: [record('正确', '前一条'), record('部分正确', '本条理由')] } } } }))
  assert.deepEqual(result.records, [record('部分正确', '本条理由')])
})

test('复测展示累计判定，失败或未判定结果不展示', () => {
  const input = block('study_retest', { ok: true, data: { question: { question: 'DB-06', retest: { main: record('错误', '主问'), followups: [record('正确', '追问')] } } } })
  assert.equal(readVerdictResult(input).records.length, 2)
  assert.equal(readVerdictResult({ ...input, isError: true }), null)
  assert.equal(readVerdictResult(block('study_retest', { ok: true, data: { question: { retest: null } } })), null)
  assert.equal(readVerdictResult(block('study_verdict', { ok: false })), null)
})

test('缺少批次标识时保留同题不同复测及不同题结果', () => {
  const retest = (question, verdict) => block('study_retest', { ok: true, data: { question: { question, retest: { main: record(verdict, '理由'), followups: [] } } } })
  const cards = verdictCards([retest('DB-06', '错误'), retest('DB-06', '正确'), retest('DB-08', '正确')])
  assert.deepEqual(cards.map(({ result }) => [result.question, result.records[0].verdict]), [
    ['DB-06', '错误'], ['DB-06', '正确'], ['DB-08', '正确'],
  ])
})
