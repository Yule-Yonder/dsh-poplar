import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'

import { createStudyRoutes } from '../lib/routes.js'

const review = '/study/api/review'
const answer = review + '/answer'
const grade = review + '/grade'
const origin = 'https://dsh.example'
const query = { card_id: '行格式-1', revision: 'a'.repeat(64) }
const score = { ...query, rating: '记得' }
const roots = new Map([['甲', resolve('甲学习库')], ['乙', resolve('乙学习库')]])

function fixture(engineResult = { ok: true, data: {} }) {
  const commands = []
  const resolved = []
  const routes = createStudyRoutes({
    connection: { requestRejection: (request) => request.headers.origin === origin && request.headers.cookie === 'session=unit-test' ? undefined : 403 },
    resolveRoot(sessionId) {
      resolved.push(sessionId)
      if (!roots.has(sessionId)) throw Object.assign(new Error('未知会话'), { name: 'SessionError' })
      return roots.get(sessionId)
    },
    runAt(root, command, input) {
      if (command === 'ping') return { ok: true, data: { studyDir: resolve(root, 'study') } }
      commands.push({ root, command, input })
      return engineResult
    },
  })

  async function request(path, { method = 'GET', session = '甲', params, headers, body, chunks } = {}) {
    const route = routes.find((entry) => entry.path === path)
    assert.equal(route.kind, 'exact')
    const url = new URL(path, origin)
    if (session !== null) url.searchParams.set('sessionId', session)
    for (const [name, value] of Object.entries(params ?? {})) url.searchParams.set(name, value)
    const stream = Readable.from(chunks ?? (body === undefined ? [] : [Buffer.from(JSON.stringify(body))]))
    stream.method = method
    stream.url = url.pathname + url.search
    stream.headers = { origin, cookie: 'session=unit-test', 'content-type': 'application/json', ...headers }
    const response = new EventEmitter()
    response.writeHead = (status, headers) => Object.assign(response, { status, headers })
    response.end = (payload) => { response.payload = JSON.parse(payload) }
    await route.handler(stream, response)
    return response
  }

  return { request, commands, resolved }
}

test('复习接口先按 dsh 来源及会话隔离，评分仅接受 POST', async () => {
  const { request, commands, resolved } = fixture()
  for (const [path, method] of [[review, 'GET'], [answer, 'GET'], [grade, 'POST']]) {
    const forbidden = await request(path, { method, headers: { origin: 'https://untrusted.example' }, params: query, body: score })
    assert.equal(forbidden.status, 403)
    const noSession = await request(path, { method, session: null, params: query, body: score })
    assert.equal(noSession.payload.error.code, 'SESSION_REQUIRED')
  }
  assert.equal((await request(grade, { method: 'GET' })).status, 405)
  assert.equal((await request(review, { session: '失效会话' })).status, 404)
  assert.deepEqual(resolved, ['失效会话'])
  assert.deepEqual(commands, [])
})

test('恢复评分只接受可信会话的 POST 空对象，并限定引擎命令', async () => {
  const path = review + '/recover'
  const { request, commands } = fixture()
  assert.equal((await request(path, { method: 'POST', body: {}, headers: { origin: 'https://untrusted.example' } })).status, 403)
  assert.equal((await request(path, { method: 'POST', body: {}, headers: { cookie: '' } })).status, 403)
  assert.equal((await request(path, { method: 'POST', body: {}, session: null })).payload.error.code, 'SESSION_REQUIRED')
  assert.equal((await request(path, { method: 'GET' })).status, 405)
  for (const invalid of [
    { body: { card_id: '任意卡片' } },
    { body: [] },
    { body: null },
    { body: {} , headers: { 'content-type': 'text/plain' } },
    { chunks: [Buffer.from('{')] },
    {},
  ]) {
    assert.equal((await request(path, { method: 'POST', ...invalid })).payload.error.code, 'BAD_REQUEST')
  }
  assert.deepEqual(commands, [])
  const response = await request(path, { method: 'POST', session: '乙', body: {}, params: { cwd: roots.get('甲') } })
  assert.equal(response.status, 200)
  assert.deepEqual(commands, [{ root: roots.get('乙'), command: 'srs_recover', input: {} }])
})

test('恢复评分失败时透传错误且只调用一次引擎', async () => {
  const failure = { ok: false, error: { code: 'SRS_RECOVERY_CONFLICT', message: '请人工核对' } }
  const { request, commands } = fixture(failure)
  assert.deepEqual((await request(review + '/recover', { method: 'POST', body: {} })).payload, failure)
  assert.deepEqual(commands, [{ root: roots.get('甲'), command: 'srs_recover', input: {} }])
})

test('版本路由读取插件清单，沿用来源、会话与只读方法校验', async () => {
  const { request, commands } = fixture()
  const path = '/study/api/version'
  const metadata = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const result = await request(path)
  assert.deepEqual(result.payload, { ok: true, data: { version: metadata.version } })
  assert.equal(result.headers['Cache-Control'], 'no-store')
  assert.equal((await request(path, { method: 'POST' })).status, 405)
  assert.equal((await request(path, { session: null })).payload.error.code, 'SESSION_REQUIRED')
  assert.equal((await request(path, { headers: { origin: 'https://untrusted.example' } })).status, 403)
  assert.deepEqual(commands, [])
})

test('掌握度路由只读取会话对应的引擎状态，失败时透传', async () => {
  const engine = { ok: true, data: { domains: [{ id: 'DB', core: 1 }], relearn: [] } }
  const { request, commands } = fixture(engine)
  const result = await request('/study/api/mastery', { session: '乙' })
  assert.equal(result.status, 200)
  assert.deepEqual(result.payload.data.domains, engine.data.domains)
  assert.deepEqual(commands, [{ root: roots.get('乙'), command: 'status', input: {} }])
  const failed = fixture({ ok: false, error: { code: 'ENGINE_TIMEOUT', message: '超时' } })
  assert.equal((await failed.request('/study/api/mastery')).payload.error.code, 'ENGINE_TIMEOUT')
  assert.equal((await request('/study/api/mastery', { session: null })).status, 400)
})

test('复习队列与翻面是只读命令，评分只下发锁定的命令与字段', async () => {
  const { request, commands } = fixture()
  const list = await request(review, { params: { cwd: roots.get('乙'), command: 'srs_grade' } })
  assert.equal(list.status, 200)
  assert.equal(list.headers['Cache-Control'], 'no-store')
  await request(answer, { session: '乙', params: { ...query, root: roots.get('甲') } })
  const raw = Buffer.from(JSON.stringify(score))
  const cut = raw.indexOf(Buffer.from('行')) + 1
  const sent = await request(grade, { method: 'POST', session: '乙', chunks: [raw.subarray(0, cut), raw.subarray(cut)] })
  assert.equal(sent.status, 200)
  assert.deepEqual(commands, [
    { root: roots.get('甲'), command: 'srs_review', input: {} },
    { root: roots.get('乙'), command: 'srs_review', input: query },
    { root: roots.get('乙'), command: 'srs_grade', input: score },
  ])
})

test('拒绝无效卡片、修订、评分、越界字段和过量请求', async () => {
  const { request, commands } = fixture()
  for (const invalid of [
    { body: { ...score, rating: '很好' } },
    { body: { ...score, card_id: ' \n' } },
    { body: { ...score, revision: 'invalid' } },
    { body: { ...score, today: '2100-01-01' } },
    { body: { ...score, cwd: roots.get('乙') } },
    { body: score, headers: { 'content-type': 'text/plain' } },
    { chunks: [Buffer.from('{')] },
    { body: { ...score, card_id: '字'.repeat(1500) } },
  ]) {
    assert.equal((await request(grade, { method: 'POST', ...invalid })).payload.error.code, 'BAD_REQUEST')
  }
  assert.equal((await request(answer, { params: { card_id: query.card_id } })).payload.error.code, 'BAD_REQUEST')
  assert.deepEqual(commands, [])
})

test('评分失败或超时返回引擎结果，只调用一次写命令', async () => {
  for (const code of ['SRS_DISABLED', 'SRS_STALE', 'ENGINE_TIMEOUT']) {
    const failure = { ok: false, error: { code, message: '请重新读取学习状态' } }
    const { request, commands } = fixture(failure)
    const response = await request(grade, { method: 'POST', body: score })
    assert.deepEqual(response.payload, failure)
    assert.deepEqual(commands, [{ root: roots.get('甲'), command: 'srs_grade', input: score }])
  }
})
