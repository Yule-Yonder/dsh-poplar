import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCandidates } from '../src/candidate-import.js'

test('候选题导入保留审核信息并补全可选字段', () => {
  const result = parseCandidates(JSON.stringify([{ section_id: ' 1-1 ', title: '题目', tier: '核心', type: '深挖', reason: '高频', source: '官方' }]))
  assert.deepEqual(result, [{ section_id: '1-1', title: '题目', tier: '核心', type: '深挖', followups: '', tags: '', reason: '高频', source: '官方' }])
})
test('候选题导入拒绝错误格式，且不接受无效层级或破坏表格的字段', () => {
  for (const input of ['非 JSON', '{}', '[]', JSON.stringify([{ section_id:'1-1', title:'题目', tier:'高', type:'深挖' }]), JSON.stringify([{ section_id:'1-1', title:'题|目', tier:'核心', type:'深挖' }])]) assert.throws(() => parseCandidates(input))
})
