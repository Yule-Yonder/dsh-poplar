import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { createStudyRoutes } from '../lib/routes.js'

test('探索路由校验来源和操作，并使用会话对应的学习库', async () => {
  const calls = []
  const root = resolve('学习库')
  const routes = createStudyRoutes({ connection: { requestRejection: req => req.headers.origin === '可信' ? undefined : 403 }, resolveRoot: () => root, runAt: () => ({ ok: true, data: { studyDir: resolve(root, 'study') } }), runExploration: (root, action, input) => { calls.push({ root, action, input }); return { ok: true, result: [] } } })
  const route = routes.find(r => r.path === '/study/api/exploration')
  async function request(body, origin = '可信') {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]); req.method = 'POST'; req.url = '/study/api/exploration?sessionId=test'; req.headers = { origin, 'content-type': 'application/json' }
    const res = new EventEmitter(); res.writeHead = status => { res.status = status }; res.end = text => { res.body = JSON.parse(text) }
    await route.handler(req, res); return res
  }
  assert.equal((await request({ action: 'save', record: { title: '题目' } }, '外部')).status, 403)
  assert.equal((await request({ action: '非法' })).body.ok, false)
  assert.equal(calls.length, 0)
  assert.equal((await request({ action: 'save', record: { title: '题目' } })).body.ok, true)
  assert.deepEqual(calls, [{ root, action: 'save', input: { record: { title: '题目' } } }])
})

test('题库路由只允许预览和准备，不允许在线提交', async () => {
  const calls = []
  const root = resolve('学习库')
  const routes = createStudyRoutes({ connection: { requestRejection: () => undefined }, resolveRoot: () => root, runAt: () => ({ ok: true, data: { studyDir: resolve(root, 'study') } }), runExpansion: (_root, action) => { calls.push(action); return { ok: true, data: {} } } })
  const route = routes.find(r => r.path === '/study/api/expansion')
  async function request(action) {
    const req = Readable.from([Buffer.from(JSON.stringify({ action }))]); req.method = 'POST'; req.url = '/study/api/expansion?sessionId=test'; req.headers = { 'content-type': 'application/json' }
    const res = new EventEmitter(); res.writeHead = status => { res.status = status }; res.end = text => { res.body = JSON.parse(text) }
    await route.handler(req, res); return res.body
  }
  assert.equal((await request('apply')).ok, false)
  assert.equal((await request('preview')).ok, true)
  assert.equal((await request('prepare')).ok, true)
  assert.equal((await request('preview-domain')).ok, true)
  assert.equal((await request('prepare-domain')).ok, true)
  assert.deepEqual(calls, ['preview', 'prepare', 'preview-domain', 'prepare-domain'])
})
