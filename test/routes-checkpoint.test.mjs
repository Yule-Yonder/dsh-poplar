import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'

import { createStudyRoutes } from '../lib/routes.js'

const origin = 'https://dsh.example'
const checkpointPath = '/study/api/checkpoint'
const workspaces = new Map([['甲会话', resolve('甲学习库')], ['乙会话', resolve('乙学习库')]])
const pause = { action: 'pause', question_id: 'DB-06', mode: 'learn', next_point: '从记录头的追问继续。' }

function fixture(onCommand = (_root, command, input) => ({ ok: true, data: { command, ...input } })) {
  const calls = []
  const authorizedRequests = []
  const resolvedSessions = []
  const routes = createStudyRoutes({
    connection: {
      requestRejection(request) {
        authorizedRequests.push(request)
        if (request.headers.origin !== origin) return 403
        return request.headers.cookie === '授权=测试会话' ? undefined : 401
      },
    },
    resolveRoot(sessionId) {
      resolvedSessions.push(sessionId)
      if (!workspaces.has(sessionId)) throw Object.assign(new Error('没有工作目录'), { name: 'SessionError' })
      return workspaces.get(sessionId)
    },
    runAt(root, command, input, signal) {
      calls.push({ root, command, input, signal })
      if (command === 'ping') return { ok: true, data: { studyDir: resolve(root, 'study') } }
      return onCommand(root, command, input, signal)
    },
  })
  const route = routes.find((entry) => entry.path === checkpointPath)
  assert.equal(route.kind, 'exact')

  function request({ method = 'POST', session = '甲会话', headers = {}, body = pause, chunks } = {}) {
    const stream = Readable.from(chunks ?? [Buffer.from(JSON.stringify(body))], { objectMode: false })
    stream.method = method
    stream.url = session === null ? checkpointPath : `${checkpointPath}?sessionId=${encodeURIComponent(session)}`
    stream.headers = { origin, cookie: '授权=测试会话', 'content-type': 'application/json', ...headers }
    const response = new EventEmitter()
    response.writeHead = (status, responseHeaders) => Object.assign(response, { status, headers: responseHeaders })
    response.end = (content) => { response.payload = JSON.parse(content) }
    const done = route.handler(stream, response).then(() => response)
    return { stream, response, done }
  }

  return { request, resolvedSessions, authorizedRequests, calls, commands: () => calls.filter(({ command }) => command !== 'ping') }
}

test('请求先按 dsh 来源校验，未授权请求不会解析会话或执行命令', async () => {
  const { request, authorizedRequests, resolvedSessions, calls } = fixture()
  const otherOrigin = request({ headers: { origin: 'https://another.example' } })
  const noCookie = request({ headers: { cookie: undefined } })
  for (const sent of [otherOrigin, noCookie]) {
    const response = await sent.done
    assert.ok([401, 403].includes(response.status))
    assert.equal(response.payload.error.code, 'FORBIDDEN')
  }
  assert.deepEqual(authorizedRequests, [otherOrigin.stream, noCookie.stream])
  assert.deepEqual(resolvedSessions, [])
  assert.deepEqual(calls, [])
})

test('暂存路由只接受 POST，会话缺失或未知时无写入', async () => {
  const { request, resolvedSessions, calls } = fixture()
  for (const method of ['GET', 'PUT', 'OPTIONS']) {
    const response = await request({ method }).done
    assert.equal(response.status, 405)
    assert.equal(response.payload.error.code, 'METHOD')
  }
  const missing = await request({ session: null }).done
  assert.equal(missing.status, 400)
  assert.equal(missing.payload.error.code, 'SESSION_REQUIRED')
  const unknown = await request({ session: '未知会话' }).done
  assert.equal(unknown.status, 404)
  assert.equal(unknown.payload.error.code, 'STUDY_SESSION')
  assert.deepEqual(resolvedSessions, ['未知会话'])
  assert.deepEqual(calls, [])
})

test('严格校验 JSON 媒体类型、请求字节数和字段形状', async () => {
  const { request, commands } = fixture()
  const invalid = [
    { headers: { 'content-type': undefined } },
    { headers: { 'content-type': 'text/plain' } },
    { headers: { 'content-type': 'application/jsonl' } },
    { chunks: [Buffer.from('{')] },
    { body: null },
    { body: { ...pause, action: 'unsupported' } },
    { body: { ...pause, mode: 'other' } },
    { body: { ...pause, question_id: 6 } },
    { body: { ...pause, question_id: '   ' } },
    { body: { ...pause, question_id: 'D'.repeat(81) } },
    { body: { ...pause, next_point: false } },
    { body: { ...pause, next_point: '   ' } },
    { body: { ...pause, next_point: '字'.repeat(301) } },
    { body: { ...pause, extra: '字'.repeat(1500) } },
  ]
  for (const input of invalid) {
    const response = await request(input).done
    assert.ok(response.status >= 400)
    assert.equal(response.payload.error.code, 'BAD_REQUEST')
  }
  assert.deepEqual(commands(), [])
})

test('按请求会话隔离暂存和恢复，只下发固定命令和允许字段', async () => {
  const { request, resolvedSessions, commands } = fixture()
  const raw = Buffer.from(JSON.stringify({ ...pause, command: 'unsupported', cwd: workspaces.get('乙会话') }))
  const pointOffset = raw.indexOf(Buffer.from('从')) + 1
  const saved = await request({
    chunks: [raw.subarray(0, pointOffset), raw.subarray(pointOffset)],
    headers: { 'content-type': 'Application/JSON; charset=utf-8' },
  }).done
  const restored = await request({
    session: '乙会话',
    body: { action: 'resume', question_id: 'DB-08', mode: 'retest', next_point: '非恢复参数', sessionId: '甲会话' },
  }).done
  assert.equal(saved.status, 200)
  assert.equal(saved.headers['Cache-Control'], 'no-store')
  assert.equal(saved.payload.data.next_point, pause.next_point)
  assert.equal(restored.status, 200)
  assert.deepEqual(resolvedSessions, ['甲会话', '乙会话'])
  assert.deepEqual(commands().map(({ root, command, input }) => ({ root, command, input })), [
    { root: workspaces.get('甲会话'), command: 'question_pause', input: { question_id: 'DB-06', mode: 'learn', next_point: pause.next_point } },
    { root: workspaces.get('乙会话'), command: 'question_resume', input: { question_id: 'DB-08', mode: 'retest' } },
  ])
})

test('引擎超时结果原样返回，只调用一次写命令', async () => {
  const timeout = { ok: false, error: { code: 'ENGINE_TIMEOUT', message: '先查状态，再决定是否重试。' } }
  const { request, commands } = fixture(() => timeout)
  const response = await request().done
  assert.ok(response.status >= 400)
  assert.deepEqual(response.payload, timeout)
  assert.deepEqual(commands().map(({ command }) => command), ['question_pause'])
})

test('浏览器断开后取消正在执行的命令，不再写回响应或重试', { timeout: 4000 }, async () => {
  const pending = Promise.withResolvers()
  const { request, commands } = fixture((_root, _command, _input, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    pending.resolve(signal)
  }))
  const sent = request()
  const signal = await pending.promise
  sent.response.destroyed = true
  sent.response.emit('close')
  const response = await sent.done
  assert.equal(signal.aborted, true)
  assert.equal(response.payload, undefined)
  assert.equal(response.listenerCount('close'), 0)
  assert.deepEqual(commands().map(({ command }) => command), ['question_pause'])
})

test('学习库引擎故障与非学习库会话可区分', async () => {
  const routes = createStudyRoutes({
    connection: { requestRejection: () => undefined },
    resolveRoot: (session) => { if (session === 'other') throw Object.assign(new Error(), { name: 'SessionError' }); return resolve('学习库') },
    runAt: () => ({ ok: false, error: { code: 'ENGINE_TIMEOUT', message: '引擎超时' } }),
  })
  const route = routes.find(item => item.path === '/study/api/rev')
  async function query(session) {
    const request = new EventEmitter()
    request.method = 'GET'; request.url = `/study/api/rev?sessionId=${session}`
    const response = new EventEmitter()
    response.writeHead = status => { response.status = status }
    response.end = body => { response.payload = JSON.parse(body) }
    await route.handler(request, response)
    return response.payload
  }
  assert.equal((await query('study')).studySession, true)
  const other = await query('other')
  assert.equal(other.error.code, 'STUDY_SESSION')
  assert.notEqual(other.studySession, true)
})
