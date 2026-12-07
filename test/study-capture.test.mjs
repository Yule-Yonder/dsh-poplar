import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createStudyCapture } from '../lib/study-capture.js'

const DAY = '2026-12-07'
const time = new Date(2026, 11, 7, 12).getTime()
const session = (id, header = {}) => ({ id, header })
const text = (value) => ({ type: 'text', text: value })
const user = (id, value, kind = 'user') => ({ id, content: [text(value)], source: { kind } })

async function setup(t) {
  const temp = await mkdtemp(join(tmpdir(), 'poplar-capture-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, 'library')
  const otherRoot = join(temp, 'other-library')
  const home = join(temp, 'local')
  await Promise.all([mkdir(root), mkdir(otherRoot)])
  const reviewing = new Set()
  const config = {
    home,
    resolveRoot: ({ header }) => header.outside ? undefined : root,
    isReviewing: (_root, sessionId) => reviewing.has(sessionId),
  }
  return { capture: createStudyCapture(config), config, root, otherRoot, home, reviewing }
}

function round(capture, session, { turn = 1, first = 1 } = {}) {
  const emit = (type, seq, data) => capture.observe(session, { type, time: time + seq, seq, data })
  emit('turn/start', first, { turn })
  emit('user/message', first + 1, user(`user-${turn}`, '我会先说明约束，再给结论。'))
  emit('user/message', first + 2, user(`user-${turn}`, '重复广播的文本不覆盖原文'))
  emit('user/message', first + 3, user('injected', '仅宿主可见的摘要', 'plugin:dsh-poplar'))
  emit('assistant/message', first + 4, {
    turn, interrupted: true, message: { id: 'interrupted', content: [text('中断中的草稿')] },
  })
  emit('assistant/message', first + 5, {
    turn,
    message: { id: `assistant-${turn}`, content: [{ type: 'reasoning', text: '隐藏思考' }, text('请补充一个反例。')] },
  })
  return () => emit('turn/end', first + 6, { turn, reason: { kind: 'completed' } })
}

test('归档真实学员与辅导文本，隔离学习库，重启或重复派发保留同一组证据', async (t) => {
  const { capture, config, root, otherRoot, home } = await setup(t)
  const main = session('study-1')
  await round(capture, main)()
  const [record] = await capture.read(root, [DAY, '..', DAY])
  assert.equal(record.learner, '我会先说明约束，再给结论。')
  assert.equal(record.tutor, '请补充一个反例。')
  assert.deepEqual(record.sources.map(({ role, seq }) => [role, seq]), [['learner', 2], ['tutor', 6]])
  assert.equal(new Set(record.sources.map(({ id }) => id)).size, 2)
  assert.deepEqual(await capture.readOne(root, DAY, record.id), {
    ...record,
    messages: [
      { ...record.sources[0], text: record.learner },
      { ...record.sources[1], text: record.tutor },
    ],
  })
  assert.equal(await capture.readOne(root, '..', record.id), undefined)
  assert.equal(await capture.readOne(root, DAY, '../anything'), undefined)
  assert.equal(await capture.readOne(otherRoot, DAY, record.id), undefined)
  assert.deepEqual(await capture.read(otherRoot, [DAY]), [])
  assert.deepEqual(await capture.read(root, ['2026-12-06']), [])

  const restarted = createStudyCapture(config)
  await round(restarted, main)()
  assert.deepEqual(await restarted.read(root, [DAY]), [record])
  const directory = join(home, 'study', (await readdir(join(home, 'study')))[0], DAY)
  assert.deepEqual(await readdir(directory), [`${record.id}.json`])
  const raw = await readFile(join(directory, `${record.id}.json`), 'utf8')
  assert.doesNotMatch(raw, /隐藏思考|仅宿主可见|中断中的草稿|重复广播/)
})

test('暂停按会话持久化，暂停时已进行的对话不会在恢复后补写', async (t) => {
  const { capture, config, root } = await setup(t)
  const paused = session('paused')
  const other = session('other')
  const finish = round(capture, paused)
  await capture.setPaused(root, paused.id, true)
  const restarted = createStudyCapture(config)
  assert.deepEqual(await restarted.status(root, paused.id), { paused: true })
  assert.deepEqual(await restarted.status(root, other.id), { paused: false })
  await round(restarted, paused, { turn: 2, first: 10 })()
  await round(restarted, other)()
  await capture.setPaused(root, paused.id, false)
  await finish()
  assert.deepEqual((await restarted.read(root, [DAY])).map(({ sessionId }) => sessionId), [other.id])
  await round(restarted, paused, { turn: 3, first: 20 })()
  assert.equal((await restarted.read(root, [DAY])).length, 2)
})

test('未进入学习库、子代理、分叉、复盘中的对话均无档案', async (t) => {
  const { capture, root, reviewing } = await setup(t)
  for (const ignored of [session('outside', { outside: true }), session('child', { origin: 'subagent' }),
    session('fork', { parentSession: 'parent' }), session('seeded', { isSeeded: true })]) {
    await round(capture, ignored)()
  }
  const main = session('study')
  reviewing.add(main.id)
  await round(capture, main)()
  reviewing.delete(main.id)
  const finish = round(capture, main, { turn: 2, first: 10 })
  capture.exclude(main.id)
  await finish()
  assert.deepEqual(await capture.read(root, [DAY]), [])
})

test('复盘材料能带出同一会话上一轮的辅导问题与对应原文索引', async (t) => {
  const { capture, root } = await setup(t)
  const main = session('main')
  const another = session('another')
  await round(capture, main)()
  await round(capture, another, { turn: 2, first: 10 })()
  await round(capture, main, { turn: 2, first: 20 })()
  const [first, unrelated, last] = await capture.read(root, [DAY])
  assert.equal(first.previousTutor, undefined)
  assert.equal(unrelated.previousTutor, undefined)
  assert.equal(last.previousTutor, first.tutor)
  assert.deepEqual(last.previousTutorSource, {
    day: DAY, evidenceId: first.id, id: first.sources[1].id, seq: first.sources[1].seq,
  })
})
