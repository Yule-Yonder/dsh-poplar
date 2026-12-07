import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { createCoaching, retestTasks, reviewWindows } from '../lib/coaching.js'
import { createStudyRoutes } from '../lib/routes.js'

const days = Array.from({ length: 10 }, (_, i) => `2026-12-${String(i * 2 + 1).padStart(2, '0')}`)
const cycle = { id: '本学习周期', days }
const sample = days.map((day, index) => ({
  id: createHash('sha256').update(day).digest('hex'), day, sessionId: '原学习会话', learner: '先说缓存，再说明写入。'.repeat(40),
  tutor: '写入和读取之间有哪些顺序约束？', previousTutor: '能用你自己的话说一遍过程吗？',
  sources: [{ id: String(index), role: 'learner', seq: index * 10 }],
}))
const observation = { finding: '回答里有时省略读写的先后顺序', advice: '先说谁先更新，再补缓存失效的条件', evidenceIds: [sample[0].id, sample[1].id], recurring: true }
const rule = { action: 'add', scope: '提问', condition: '回答缓存更新题时', instruction: '先让学员补全读写顺序，再换一个场景追问', observation: 0 }
const report = { summary: '优先练习把顺序和触发条件说清楚。', observations: [observation], rules: [rule] }

async function fixture(t, readArchive = async (_root, selected) => sample.filter(row => selected.includes(row.day))) {
  const root = await mkdtemp(join(tmpdir(), 'poplar-coaching-'))
  const service = createCoaching({ home: join(root, 'profile'), readArchive })
  t.after(async () => { service.close(); await rm(root, { recursive: true, force: true }) })
  return { service, root }
}

test('五个不连续的学习日生成一期，周期和期数区分待办', () => {
  assert.deepEqual(reviewWindows({ ...cycle, days: days.slice(0, 4) }), { windows: [], daysUntilReview: 1 })
  const first = reviewWindows({ ...cycle, days: days.slice(0, 5) })
  const two = reviewWindows(cycle)
  assert.deepEqual(two.windows.map(row => row.days), [days.slice(0, 5), days.slice(5)])
  assert.equal(first.windows[0].id, two.windows[0].id)
  assert.notEqual(first.windows[0].id, reviewWindows({ ...cycle, id: '下一周期' }).windows[0].id)
})

test('统一待办保留等待、顺延及超过上限的复测，原队列优先且去重', () => {
  assert.deepEqual(retestTasks({
    queue: [{ question: 'A', kind: '必测', why: '到期' }],
    blocked: [{ question: 'B', why: '冷却中' }],
    postponed: [{ question: 'C', kind: '已顺延', why: '学员已顺延' }],
    capped: [{ question: 'A' }, { question: 'D', why: '旧题上限' }],
  }).map(({ question, state }) => [question, state]), [['A', 'ready'], ['B', 'waiting'], ['C', 'waiting'], ['D', 'deferred']])
})

test('复盘可跨会话续接，草案和确认由不同入口处理，生效规则可再撤回', async (t) => {
  const { service, root } = await fixture(t)
  const [first, next] = service.list(root, '甲', cycle).reviews
  const change = (session, action, reviewId, extra) => service.changeReview(root, session, cycle, { action, reviewId, ...extra })
  assert.equal((await service.modelAction(root, '甲', 'evidence', {})).error.code, 'REVIEW_SESSION')
  assert.equal(change('甲', 'start', first.id).ok, true)
  assert.match(service.instructions(root, '甲'), /当前模式/)
  assert.equal((await service.modelAction(root, '甲', 'draft', { reviewId: first.id, report })).error.code, 'REVIEW_SAMPLE')
  const evidence = (await service.modelAction(root, '甲', 'evidence', {})).data
  assert.deepEqual(evidence.evidence.map(row => row.day), days.slice(0, 5))
  assert.match(evidence.evidence[0].learner, /中间省略/)
  assert.equal(evidence.evidence[0].sources[0].seq, 0)
  assert.equal((await service.modelAction(root, '甲', 'draft', {
    reviewId: first.id, report: { ...report, observations: [{ ...observation, evidenceIds: [sample[0].id, sample[9].id] }] },
  })).error.code, 'REVIEW_REPORT')
  assert.equal((await service.modelAction(root, '甲', 'draft', { reviewId: first.id, report })).ok, true)
  assert.deepEqual(service.list(root, '甲', cycle, true).rules, [])
  assert.equal(change('甲', 'suspend', first.id).ok, true)
  service.close()
  assert.equal(change('乙', 'start', first.id).ok, true)
  const saved = service.list(root, '乙', cycle, true).reviews[0]
  const selected = [saved.report.rules[0].id]
  assert.equal(change('甲', 'confirm', first.id, { draftVersion: saved.draftVersion, acceptedRuleIds: selected }).ok, false)
  assert.equal(change('乙', 'confirm', first.id, { draftVersion: '旧版本', acceptedRuleIds: selected }).ok, false)
  assert.equal(change('乙', 'confirm', first.id, { draftVersion: saved.draftVersion, acceptedRuleIds: selected, feedback: '我想先练顺序。' }).ok, true)
  assert.match(service.instructions(root, '以后开的学习会话'), /先让学员补全读写顺序/)
  assert.equal(service.list(root, '乙', cycle).reviews.length, 1)
  assert.equal(service.citedSource(root, first.id, sample[0].id).day, days[0])
  assert.equal(service.citedSource(root, first.id, sample[9].id), undefined)

  assert.equal(change('乙', 'start', next.id).ok, true)
  await service.modelAction(root, '乙', 'evidence', {})
  assert.equal((await service.modelAction(root, '乙', 'draft', {
    reviewId: next.id, report: { ...report, observations: [{ ...observation, evidenceIds: [sample[5].id, sample[6].id] }],
      rules: [{ action: 'remove', targetId: selected[0], observation: 0 }] },
  })).ok, true)
  const later = service.list(root, '乙', cycle, true).reviews[1]
  assert.equal(change('乙', 'confirm', next.id, { draftVersion: later.draftVersion, acceptedRuleIds: [later.report.rules[0].id] }).ok, true)
  assert.match(service.instructions(root, '以后开的学习会话'), /当前没有额外的辅导规则/)
  assert.equal(service.list(root, '乙', { id: '下一周期', days: [] }, true).reviews[0].decision.feedback, '我想先练顺序。')
})

test('复盘接口校验会话和来源，只有已引用证据可取全文，可明确维持现有规则', async (t) => {
  const { service, root } = await fixture(t)
  const path = '/study/api/coaching'
  let paused = false
  const routes = createStudyRoutes({
    connection: { requestRejection: request => request.headers.origin !== 'http://dsh.test' ? 'forbidden' : undefined },
    resolveRoot: () => root, coaching: service, isCoachingSession: id => id === '主会话',
    capture: {
      exclude() {},
      status: async () => ({ paused }),
      setPaused: async (_root, _id, value) => { paused = value },
      readOne: async (_root, day, id) => sample.find(row => row.day === day && row.id === id),
    },
    runAt: async (_root, command) => ({ ok: true, data: command === 'ping' ? { studyDir: root } : { learning_cycle: cycle } }),
  })
  async function request({ endpoint = path, payload, id = '主会话', origin = 'http://dsh.test', params = {} } = {}) {
    const url = new URL(endpoint, 'http://dsh.test')
    for (const [key, value] of Object.entries({ sessionId: id, ...params })) url.searchParams.set(key, value)
    const req = Readable.from(payload ? [JSON.stringify(payload)] : [])
    Object.assign(req, { method: payload ? 'POST' : 'GET', headers: { origin, 'content-type': 'application/json' }, url: url.href })
    const res = new EventEmitter()
    res.writeHead = status => { res.status = status }
    res.end = body => { res.body = JSON.parse(body) }
    await routes.find(route => route.path === endpoint).handler(req, res)
    return res
  }
  assert.equal((await request({ origin: 'http://elsewhere.test' })).status, 403)
  assert.equal((await request({ id: '子会话' })).body.error.code, 'REVIEW_SESSION')
  assert.equal((await request({ payload: { action: 'capture', paused: true } })).body.data.capture.paused, true)
  const [first] = (await request()).body.data.reviews
  await request({ payload: { action: 'start', reviewId: first.id } })
  const source = (id) => request({ endpoint: `${path}/source`, params: { reviewId: first.id, evidenceId: id } })
  assert.equal((await source(sample[0].id)).body.error.code, 'REVIEW_SOURCE')
  await service.modelAction(root, '主会话', 'evidence', {})
  await service.modelAction(root, '主会话', 'draft', { reviewId: first.id, report })
  assert.equal((await source(sample[0].id)).body.data.learner, sample[0].learner)
  assert.equal((await source(sample[9].id)).body.error.code, 'REVIEW_SOURCE')
  const draft = (await request()).body.data.reviews[0]
  const decision = (await request({ payload: { action: 'confirm', reviewId: first.id, draftVersion: draft.draftVersion, acceptedRuleIds: [] } })).body.data
  assert.equal(decision.reviews[0].state, 'done')
  assert.deepEqual(decision.rules, [])
})

test('未留存原文时可保存证据不足的草案，排除凭空引用和规则', async (t) => {
  const { service, root } = await fixture(t, async () => [])
  const [first] = service.list(root, '甲', cycle).reviews
  service.changeReview(root, '甲', cycle, { action: 'start', reviewId: first.id })
  assert.deepEqual((await service.modelAction(root, '甲', 'evidence', {})).data.evidence, [])
  assert.equal((await service.modelAction(root, '甲', 'draft', { reviewId: first.id, report })).error.code, 'REVIEW_REPORT')
  const empty = { summary: '本期缺少足够的学习对话，暂时不能判断是否需要改变辅导方式。', observations: [], rules: [] }
  assert.equal((await service.modelAction(root, '甲', 'draft', { reviewId: first.id, report: empty })).ok, true)
  assert.equal(service.list(root, '甲', cycle, true).reviews[0].report.sampleCount, 0)
})
