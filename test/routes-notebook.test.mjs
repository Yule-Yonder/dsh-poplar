/** 笔记本接口：按 dsh 来源与会话隔离、两条只读接口的筛选条件与题号的整理和校验、标注接口（打标记、隐藏、改文字）的字段白名单与转调、
 * 引擎结果与错误的透传。不依赖 dsh，也不依赖真实学习库。 */

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'

import { createStudyRoutes } from '../lib/routes.js'

const listing = '/study/api/notebook'
const entry = '/study/api/notebook/entry'
const edit = '/study/api/notebook/edit'
const origin = 'https://dsh.example'
const root = resolve('甲学习库')

function fixture(engineResult = { ok: true, data: { total: 0, facets: { domains: [], sections: [] }, entries: [] } }) {
  const commands = []
  const routes = createStudyRoutes({
    connection: { requestRejection: (request) => request.headers.origin === origin && request.headers.cookie === 'session=unit-test' ? undefined : 403 },
    resolveRoot(sessionId) {
      if (sessionId !== '甲') throw Object.assign(new Error('未知会话'), { name: 'SessionError' })
      return root
    },
    runAt(at, command, input) {
      if (command === 'ping') return { ok: true, data: { studyDir: resolve(at, 'study') } }
      commands.push({ root: at, command, input })
      return engineResult
    },
  })

  async function request({ path = listing, method = 'GET', session = '甲', headers, params, body } = {}) {
    const route = routes.find((item) => item.path === path)
    assert.equal(route.kind, 'exact')
    const url = new URL(path, origin)
    if (session !== null) url.searchParams.set('sessionId', session)
    for (const [name, value] of Object.entries(params ?? {})) url.searchParams.set(name, value)
    const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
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

test('两个笔记本接口都按 dsh 来源与会话隔离，只接受 GET', async () => {
  for (const path of [listing, entry]) {
    const { request, commands } = fixture()
    assert.equal((await request({ path, headers: { origin: 'https://untrusted.example' } })).status, 403, path)
    assert.equal((await request({ path, session: null })).payload.error.code, 'SESSION_REQUIRED', path)
    assert.equal((await request({ path, session: '失效会话' })).status, 404, path)
    assert.equal((await request({ path, method: 'POST' })).status, 405, path)
    assert.deepEqual(commands, [], path)
  }
})

test('清单接口只调只读的 notebook 命令：不带筛选就不传，带了只传非空的，超长的拦在门外', async () => {
  const { request, commands } = fixture()
  assert.equal((await request()).status, 200)
  assert.deepEqual(commands.at(-1), { root, command: 'notebook', input: {} })
  await request({ params: { query: '  分表 口径 ', domain: 'd2', section: ' ' } })
  assert.deepEqual(commands.at(-1).input, { query: '分表 口径', domain: 'd2' }, '空白的不传，前后的空白去掉')
  for (const params of [{ query: 'x'.repeat(201) }, { domain: 'x'.repeat(81) }, { section: 'x'.repeat(81) }, { mark: 'x'.repeat(81) }]) {
    const before = commands.length
    const refused = await request({ params })
    assert.equal(refused.payload.error.code, 'BAD_REQUEST', Object.keys(params)[0])
    assert.equal(commands.length, before, '超长的筛选不出门，省一次引擎')
  }
})

test('清单接口按标记筛、显示已隐藏，都只是多传一个参数', async () => {
  const { request, commands } = fixture()
  await request({ params: { mark: ' 重点 ', show_hidden: '1' } })
  assert.deepEqual(commands.at(-1).input, { mark: '重点', show_hidden: true })
  await request({ params: { show_hidden: 'true' } })
  assert.deepEqual(commands.at(-1).input, { show_hidden: true })
  await request({ params: { show_hidden: 'yes', mark: ' ' } })
  assert.deepEqual(commands.at(-1).input, {}, 'show_hidden 只认 1 或 true，别的不传')
})

test('标注接口先按 dsh 来源与会话隔离，只接受 POST', async () => {
  const { request, commands } = fixture()
  assert.equal((await request({ path: edit, method: 'POST', headers: { origin: 'https://untrusted.example' } })).status, 403)
  assert.equal((await request({ path: edit, method: 'POST', session: null })).payload.error.code, 'SESSION_REQUIRED')
  assert.equal((await request({ path: edit, method: 'POST', session: '失效会话' })).status, 404)
  for (const method of ['GET', 'PUT', 'DELETE']) {
    assert.equal((await request({ path: edit, method })).payload.error.code, 'METHOD', method)
  }
  assert.deepEqual(commands, [])
})

test('标注接口只下发三种命令和允许的字段：整道题带题号，一条记录带事件序号', async () => {
  const { request, commands } = fixture()
  for (const body of [
    { action: 'mark', question_id: 'DB-06', marks: [' 重点 ', ''] },
    { action: 'mark', question_id: 'DB-06', target: 242, marks: ['易错'] },
    { action: 'hide', question_id: 'DB-06', target: 243, hidden: false },
    { action: 'hide', question_id: 'DB-08' },
    { action: 'revise', question_id: 'DB-06', target: 244, index: 1, field: 'answer', text: '改过的回答' },
    { action: 'revise', target: 245, field: 'note', text: '改过的备注' },
    { action: 'revise', question_id: 'DB-06', target: 244, field: 'corrections.0.note' },
  ]) {
    const response = await request({ path: edit, method: 'POST', body })
    assert.equal(response.status, 200, body.action)
  }
  assert.deepEqual(commands, [
    { root, command: 'notebook_mark', input: { question_id: 'DB-06', marks: ['重点'] } },
    { root, command: 'notebook_mark', input: { question_id: 'DB-06', target: 242, marks: ['易错'] } },
    { root, command: 'notebook_hide', input: { question_id: 'DB-06', target: 243, hidden: false } },
    { root, command: 'notebook_hide', input: { question_id: 'DB-08' } },
    { root, command: 'notebook_revise', input: { question_id: 'DB-06', target: 244, index: 1, field: 'answer', text: '改过的回答' } },
    { root, command: 'notebook_revise', input: { target: 245, field: 'note', text: '改过的备注' } },
    { root, command: 'notebook_revise', input: { question_id: 'DB-06', target: 244, field: 'corrections.0.note' } },
  ], '标记去空白去空项；改文字不带 text 是恢复原文；当天收尾备注不属于某道题，只带事件序号')
})

test('标注接口拦住形状不对的请求：操作名、多余参数、对象指不清、标记和文字超限', async () => {
  const { request, commands } = fixture()
  const sent = (body) => request({ path: edit, method: 'POST', body })
  for (const body of [null, [], 'mark', { action: 'delete' }, { action: 'MARK' }]) {
    const response = await sent(body)
    assert.equal(response.payload.error.code, 'BAD_ACTION', JSON.stringify(body))
  }
  assert.equal((await sent(undefined)).payload.error.code, 'BAD_REQUEST', '没有正文')
  for (const body of [
    { action: 'mark', extra: 1 }, { action: 'hide', marks: ['重点'] }, { action: 'revise', hidden: true, target: 1, field: 'note' },
    { action: 'mark' },                                                        // 整道题和单条记录都没指明
    { action: 'mark', question_id: '   ' }, { action: 'mark', question_id: 6 }, { action: 'mark', question_id: 'D'.repeat(81) },
    { action: 'mark', question_id: 'DB-06', target: 0 }, { action: 'mark', question_id: 'DB-06', target: '242' },
    { action: 'mark', question_id: 'DB-06', target: 1.5 }, { action: 'mark', question_id: 'DB-06', target: Number.MAX_SAFE_INTEGER + 2 },
    { action: 'mark', question_id: 'DB-06', index: 0 },                         // 第几条判定离不开事件序号
    { action: 'mark', question_id: 'DB-06', marks: '重点' }, { action: 'mark', question_id: 'DB-06', marks: [1] },
    { action: 'mark', question_id: 'DB-06', marks: ['一二三四五六七八九十十一十三'] },
    { action: 'mark', question_id: 'DB-06', marks: ['一', '二', '三', '四', '五', '六', '七'] },
    { action: 'hide', question_id: 'DB-06', hidden: 'yes' },
    { action: 'revise', question_id: 'DB-06', field: 'answer', text: '改' },    // 改文字必须指明哪条记录
    { action: 'revise', target: 242, field: 'Answer' }, { action: 'revise', target: 242, field: 'corrections.note' },
    { action: 'revise', target: 242, field: '', text: 'x' }, { action: 'revise', target: 242, field: 'answer', text: 1 },
    { action: 'revise', target: 242, field: 'answer', text: '字'.repeat(20001) },
    { action: 'revise', target: 242, index: -1, field: 'answer', text: 'x' },
  ]) {
    const before = commands.length
    const response = await sent(body)
    assert.equal(response.payload.error.code, 'BAD_REQUEST', JSON.stringify(body))
    assert.equal(commands.length, before, '不合规的请求不出门')
  }
  const plain = await request({ path: edit, method: 'POST', body: { action: 'hide', question_id: 'DB-06' }, headers: { 'content-type': 'text/plain' } })
  assert.equal(plain.payload.error.code, 'BAD_REQUEST')
  assert.deepEqual(commands, [])
})

test('标注对象和文字合不合规由引擎把关：引擎的拒绝原样返回，路由不自己放行也不重试', async () => {
  const refusal = { ok: false, error: { code: 'NOT_FOUND', message: '第 999999 条事件不是能标注的学习记录' } }
  const { request, commands } = fixture(refusal)
  const response = await request({ path: edit, method: 'POST', body: { action: 'hide', question_id: 'DB-06', target: 999999 } })
  assert.equal(response.status, 503)
  assert.deepEqual(response.payload, refusal)
  assert.deepEqual(commands.map(({ command }) => command), ['notebook_hide'])
})

test('题目全文接口只调只读的 notebook_entry 命令：题号必填，过长的拦住', async () => {
  const { request, commands } = fixture()
  for (const params of [{}, { question_id: '   ' }, { question_id: 'x'.repeat(81) }]) {
    const before = commands.length
    const refused = await request({ path: entry, params })
    assert.equal(refused.payload.error.code, 'BAD_REQUEST')
    assert.equal(commands.length, before, '题号不合规不出门')
  }
  const response = await request({ path: entry, params: { question_id: ' DB-06 ' } })
  assert.equal(response.status, 200)
  assert.deepEqual(commands, [{ root, command: 'notebook_entry', input: { question_id: 'DB-06' } }])
})

test('引擎的结果与错误原样透传，不自行兜底', async () => {
  const data = {
    total: 1, facets: { domains: [{ id: 'd2', name: '存储与消息中间件', count: 1 }], sections: [] },
    entries: [{ question: 'DB-06', title: 'InnoDB 一行记录的存储结构', snippet: { field: 'answer', label: '我的回答', hit: '记录头' } }],
  }
  const listed = await fixture({ ok: true, data }).request()
  assert.deepEqual(listed.payload, { ok: true, data })

  const failure = { ok: false, error: { code: 'NOT_FOUND', message: '这道题还没有学习记录' } }
  const missing = await fixture(failure).request({ path: entry, params: { question_id: 'DB-05' } })
  assert.deepEqual(missing.payload, failure)
  assert.equal(missing.status, 503)
})
