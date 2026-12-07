import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'

import { createStudyRoutes } from '../lib/routes.js'

const calendar = '/study/api/calendar'
const origin = 'https://dsh.example'

function fixture(engineResult = { ok: true, data: { today: '2026-12-06', days: [] } }) {
  const commands = []
  const routes = createStudyRoutes({
    connection: { requestRejection: (request) => request.headers.origin === origin && request.headers.cookie === 'session=unit-test' ? undefined : 403 },
    resolveRoot(sessionId) {
      if (sessionId !== '甲') throw Object.assign(new Error('未知会话'), { name: 'SessionError' })
      return resolve('甲学习库')
    },
    runAt(root, command, input) {
      if (command === 'ping') return { ok: true, data: { studyDir: resolve(root, 'study') } }
      commands.push({ root, command, input })
      return engineResult
    },
  })

  async function request({ path = calendar, method = 'GET', session = '甲', headers, params } = {}) {
    const route = routes.find((entry) => entry.path === path)
    assert.equal(route.kind, 'exact')
    const url = new URL(path, origin)
    if (session !== null) url.searchParams.set('sessionId', session)
    for (const [name, value] of Object.entries(params ?? {})) url.searchParams.set(name, value)
    const stream = Readable.from([])
    stream.method = method
    stream.url = url.pathname + url.search
    stream.headers = { origin, cookie: 'session=unit-test', 'content-type': 'application/json', ...headers }
    const response = new EventEmitter()
    response.writeHead = (status, responseHeaders) => Object.assign(response, { status, headers: responseHeaders })
    response.end = (payload) => { response.payload = payload ? JSON.parse(payload) : undefined }
    await route.handler(stream, response)
    return response
  }

  return { request, commands }
}

test('日历接口按 dsh 来源与会话隔离，只接受 GET 且只调只读的 calendar 命令', async () => {
  const { request, commands } = fixture()
  assert.equal((await request({ headers: { origin: 'https://untrusted.example' } })).status, 403)
  assert.equal((await request({ session: null })).payload.error.code, 'SESSION_REQUIRED')
  assert.equal((await request({ session: '失效会话' })).status, 404)
  assert.equal((await request({ method: 'POST' })).status, 405)
  assert.deepEqual(commands, [])
  const okResponse = await request()
  assert.equal(okResponse.status, 200)
  assert.deepEqual(commands, [{ root: resolve('甲学习库'), command: 'calendar', input: {} }])
})

test('日历接口透传引擎的按天聚合结果', async () => {
  const data = { today: '2026-12-06', days: [
    { day: '2026-11-25', learning: 0, review: 0 },
    { day: '2026-12-06', learning: 10, review: 2 },
  ] }
  const { request } = fixture({ ok: true, data })
  const response = await request()
  assert.deepEqual(response.payload, { ok: true, data })
})

test('日历接口透传引擎错误，不自行兜底', async () => {
  const failure = { ok: false, error: { code: 'ENGINE_TIMEOUT', message: '引擎超时' } }
  const { request } = fixture(failure)
  const response = await request()
  assert.deepEqual(response.payload, failure)
})

test('当天概要接口校验 day 格式并透传 calendar_day 命令', async () => {
  const dayPath = '/study/api/calendar/day'
  const data = { day: '2026-12-06', events: [{ time: '09:30', type: 'question.begin', question: 'DB-06' }],
    extras: { cards: 8, graph: 40 }, archives: [{ question: 'DB-06', archive: 'history/DB-06-行格式', review: '# 回顾', canvas_svg: '<svg/>' }] }
  const { request, commands } = fixture({ ok: true, data })
  const bad = await request({ path: dayPath, params: { day: '2026/12/06' } })
  assert.equal(bad.payload.error.code, 'BAD_REQUEST')
  const missing = await request({ path: dayPath, params: {} })
  assert.equal(missing.payload.error.code, 'BAD_REQUEST')
  const response = await request({ path: dayPath, params: { day: '2026-12-06' } })
  assert.equal(response.status, 200)
  assert.deepEqual(commands.at(-1), { root: resolve('甲学习库'), command: 'calendar_day', input: { day: '2026-12-06' } })
  assert.deepEqual(response.payload, { ok: true, data })
})
