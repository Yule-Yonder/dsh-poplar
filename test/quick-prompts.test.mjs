import test from 'node:test'
import assert from 'node:assert/strict'
import { quickOptions, quickPrompt } from '../src/quick-prompts.js'

test('快捷指令按学习和复测状态切换', () => {
  assert.equal(quickOptions({ active: [], queue: [] }).primary[0][1], '开始学习')
  assert.equal(quickOptions({ active: [{ question: 'DB-01' }], queue: [] }).learning.length, 3)
  assert.equal(quickOptions({ active: [], queue: [{ kind: '进行中' }] }).primary[0][1], '继续学习')
  assert.equal(quickOptions({ active: [{ question: 'DB-01' }], queue: [{ kind: '进行中' }] }).learning.length, 0)
  assert.match(quickPrompt('hint', {}), /真实尝试/)
})
