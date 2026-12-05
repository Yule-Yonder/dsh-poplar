import assert from 'node:assert/strict'
import test from 'node:test'
import { createStudySelection } from '../lib/selection.js'

function fixture({ nodes = [], sections = {}, active = [], paused = [], queue = [], delayed = [], gates = [], questions = {} } = {}) {
  const calls = []
  const root = '隔离学习库'
  const signal = new AbortController().signal
  const select = createStudySelection({
    async runAt(cwd, command, input, abortSignal) {
      assert.equal(cwd, root)
      assert.equal(abortSignal, signal)
      calls.push({ command, input })
      switch (command) {
        case 'status':
          return { ok: true, data: { active, paused, queue: { queue, blocked: delayed }, gates: { ok: gates.length === 0, gaps: gates } } }
        case 'graph_check':
          return { ok: true, data: { nodes } }
        case 'curriculum_map':
          return { ok: true, data: { sections } }
        case 'question': {
          const question = input.question_id
          const details = questions[question]
          if (!details) return { ok: false, error: { code: 'NOT_FOUND', message: '题目不存在。' } }
          if (details.ok === false) return details
          return { ok: true, data: { question, title: `${question} 题目`, tier: '核心', domain: '存储', ...details } }
        }
        default:
          assert.fail(`选择流程不允许执行 ${command}`)
      }
    },
  })
  return { select: (nodeIds) => select({ root, nodeIds, signal }), calls }
}

test('暂存中的重学仍阻止本领域开始新题', async () => {
  const { select } = fixture({
    nodes: [{ id: '节点', name: '节点', questions: ['DB-01'] }],
    paused: [{ question: 'DB-06', mode: 'learn', relearning: true, domain: '存储' }],
    questions: { 'DB-01': { status: '未学' } },
  })
  const result = await select(['节点'])
  assert.equal(result.ok, true)
  assert.equal(result.data.blocked[0].code, 'RELEARN_BLOCKS_DOMAIN')
  assert.deepEqual(result.data.candidates.learn, [])
})

test('空选择、超限和非法节点标识在请求引擎前被拒绝', async () => {
  const { select, calls } = fixture()
  for (const ids of [null, [], [''], [5], ['节'.repeat(81)], Array(13).fill('行格式')]) {
    assert.equal((await select(ids)).error.code, 'BAD_NODE_SELECTION')
  }
  assert.deepEqual(calls, [])
})

test('任何正在学习或复测的题都会阻止切换', async () => {
  for (const { active, queue, kind, question } of [
    { active: [{ question: 'DB-06' }], queue: [], kind: '学习', question: 'DB-06' },
    { active: [], queue: [{ question: 'DB-08', kind: '进行中' }], kind: '复测', question: 'DB-08' },
  ]) {
    const { select, calls } = fixture({ active, queue })
    const result = await select(['另一个机制'])
    assert.equal(result.error.code, 'STUDY_IN_PROGRESS')
    assert.match(result.error.message, new RegExp(question))
    assert.deepEqual(result.error.details.tasks, [{ question, kind }])
    assert.deepEqual(calls.map(({ command }) => command), ['status'])
  }
})

test('合并地图映射和图谱既有绑定，并给出可学习、可复测和可回顾的候选', async () => {
  const { select, calls } = fixture({
    nodes: [
      { id: '行格式', name: 'InnoDB 行格式', questions: ['DB-06', 'DB-08'] },
      { id: '回表', name: '回表', questions: ['DB-08', 'DB-10'] },
    ],
    sections: { mysql: { nodes: [{ id: '分表', name: '分表' }], question_map: { 'DB-14': ['分表'], 'DB-08': ['行格式', '分表'] } } },
    queue: [{ question: 'DB-08', kind: '必测' }],
    questions: {
      'DB-06': { status: '已通过' },
      'DB-08': { status: '待复测' },
      'DB-10': { status: '需重学', attribution: { analysis: '已归因' } },
      'DB-14': { status: '未学' },
    },
  })
  const { data } = await select([' 行格式 ', '回表', '分表', '行格式'])
  assert.deepEqual(data.nodes.map(({ id, questionIds }) => [id, questionIds]), [
    ['行格式', ['DB-08', 'DB-06']], ['回表', ['DB-08', 'DB-10']], ['分表', ['DB-14', 'DB-08']],
  ])
  assert.deepEqual(data.candidates.learn.map(({ question, action }) => [question, action]), [['DB-10', 'relearn'], ['DB-14', 'begin']])
  assert.deepEqual(data.candidates.review.map(({ question, action }) => [question, action]), [['DB-08', 'retest'], ['DB-06', 'recall']])
  assert.deepEqual(data.candidates.review[0].nodeIds, ['行格式', '回表', '分表'])
  assert.equal(data.candidates.review[0].title, 'DB-08 题目')
  assert.equal(data.candidates.review[0].queueKind, '必测')
  assert.deepEqual(data.blocked, [])
  assert.equal(calls.filter(({ command, input }) => command === 'question' && input.question_id === 'DB-08').length, 1)
})

test('给出门禁、间隔、归因、普通题和失效映射的具体原因', async () => {
  const { select } = fixture({
    nodes: [{ id: '机制', name: '机制', questions: ['DB-06', 'DB-08', 'DB-10', 'DB-14', 'DB-17'] }],
    gates: [{ gate: '学科地图' }, { gate: '知识体系' }],
    delayed: [{ question: 'DB-08', why: '跳过下一个学习日再测。' }],
    questions: {
      'DB-06': { status: '未学' },
      'DB-08': { status: '待复测' },
      'DB-10': { status: '需重学', attribution: null },
      'DB-14': { status: '未学', tier: '普通' },
    },
  })
  const { data } = await select(['机制'])
  assert.deepEqual(data.candidates, { learn: [], review: [] })
  assert.deepEqual(data.blocked.map(({ code }) => code), ['BEGIN_GATE', 'RETEST_UNAVAILABLE', 'ATTRIBUTION_REQUIRED', 'NON_CORE', 'QUESTION_NOT_FOUND'])
  assert.match(data.blocked[0].reason, /学科地图、知识体系/)
  assert.equal(data.blocked[1].reason, '跳过下一个学习日再测。')
})

test('明确区分不存在的节点和暂未关联题号的节点', async () => {
  const { select, calls } = fixture({ nodes: [{ id: '覆盖索引', name: '覆盖索引', questions: [] }] })
  const missing = await select(['覆盖索引', '未知节点'])
  assert.equal(missing.error.code, 'NODE_NOT_FOUND')
  assert.deepEqual(missing.error.details.nodeIds, ['未知节点'])
  const { data } = await select(['覆盖索引'])
  assert.deepEqual(data.unmappedNodeIds, ['覆盖索引'])
  assert.deepEqual(data.candidates, { learn: [], review: [] })
  assert.equal(calls.some(({ command }) => command === 'question'), false)
})

test('关联题目超限时不逐题请求，引擎失败时保留原错误', async () => {
  const tooMany = fixture({ nodes: [{ id: '机制', name: '机制', questions: Array.from({ length: 25 }, (_, index) => `Q-${index}`) }] })
  assert.equal((await tooMany.select(['机制'])).error.code, 'TOO_MANY_MAPPED_QUESTIONS')
  assert.equal(tooMany.calls.some(({ command }) => command === 'question'), false)

  const timeout = { ok: false, error: { code: 'ENGINE_TIMEOUT', message: '引擎超时。' } }
  const failed = fixture({ nodes: [{ id: '机制', name: '机制', questions: ['DB-06'] }], questions: { 'DB-06': timeout } })
  assert.equal(await failed.select(['机制']), timeout)
})
