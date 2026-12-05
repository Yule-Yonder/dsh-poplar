/**
 * 接线：在最小宿主上装载本插件，经 dsh 真实的工具管线与事件总线验证注册、参数校验、守卫、提醒、卸载。
 *
 * 只能在 dsh 自带的运行时里跑（Electron 的 Node 模式），用 `npm run test:host` 启动；
 * 平时 `npm test` 跑到这个文件时整体跳过。
 * 依赖真实学习库的用例另需环境变量 POPLAR_STUDY_ROOT，没设就跳过。它们只调只读的命令；
 * 唯一会走到写命令的那一条用的是题库里没有的题号，门面和引擎都会拒绝，一条事件都不会写。
 *
 * 仍然要在 dsh 界面里实测的：开场注入是否进入第一步、提醒是本轮生效还是留到下一轮、
 * `apply_patch` 是否注册、恢复会话时工作目录的实际返回值。
 */

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { TOOL_NAMES } from '../lib/tools.js'
import { startHost } from './support/host.mjs'

/** 只有 dsh 自带的运行时才设了这两个变量。 */
const inHostRuntime = process.versions.electron !== undefined
  && process.env.ELECTRON_RUN_AS_NODE === '1'
  && typeof process.env.POPLAR_DSH_MODULES === 'string'
const skip = inHostRuntime ? false : '只能在 dsh 自带的运行时里跑：npm run test:host'

const POPLAR_DIR = process.env.POPLAR_HOME
const MODULES_DIR = process.env.POPLAR_DSH_MODULES
const STUDY_ROOT = process.env.POPLAR_STUDY_ROOT
const needsStudy = STUDY_ROOT === undefined && '没有设 POPLAR_STUDY_ROOT，跳过依赖真实学习库的用例'
const onStudy = skip || needsStudy

/** 造一个只有目录骨架的假学习库：够守卫判断，但没有 Python。 */
function fakeStudy(t) {
  const root = mkdtempSync(join(tmpdir(), 'poplar-wiring-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const dir of ['_ai/tutor', 'vault/00-纲领/study']) mkdirSync(join(root, dir), { recursive: true })
  writeFileSync(join(root, 'vault', '00-纲领', 'progress.md'), '# 进度\n')
  writeFileSync(join(root, 'README.md'), '# 说明\n')
  return root
}

async function boot(t, studyDir) {
  const host = await startHost({ modulesDir: MODULES_DIR, poplarDir: POPLAR_DIR, studyDir })
  t.after(() => host.fiber.dispose())
  return host
}

/** 经真实管线调一个工具，把模型看到的内容当 JSON 解开。 */
async function callJson(host, name, args) {
  const result = await host.call(name, args)
  return { ...result, parsed: result.isError ? undefined : JSON.parse(result.text) }
}

test('装载：插件激活，全部工具的定义都过了真实 defineTool 的校验、注册在真实的工具服务上', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t))
  assert.equal(host.fiber.state, 2, '2 表示已激活')
  const names = host.toolNames()
  for (const name of TOOL_NAMES) assert.ok(names.includes(name), `没注册上：${name}`)
  assert.ok(names.includes('write'), '替身工具也在，说明它们挂在同一个工具服务上')
  assert.ok(host.redirected() > 0, '插件里的 @deepseek-ai/* 被解析到了 dsh 的安装目录')
})

test('参数校验：缺必填、枚举外的动作、类型不对都被拦下，模型看得到原因；这时还没轮到 Python', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t)) // 没有 Python：校验要是没拦，报出来的会是 NO_PYTHON
  const missing = await host.call('study_begin', {})
  assert.equal(missing.isError, true)
  assert.match(missing.text, /missing required property "question_id"/)
  const outside = await host.call('study_edge', { action: 'nope', source: '甲', target: '乙', edge_type: '因果' })
  assert.equal(outside.isError, true)
  assert.match(outside.text, /must be one of/)
  const mistyped = await host.call('study_retest', { question_id: 'DB-06', verdicts: '不是列表' })
  assert.equal(mistyped.isError, true)
  assert.match(mistyped.text, /must be an array/)
  // 嵌套里的必填也拦。
  const nested = await host.call('study_map_confirm', { action: 'review', section_id: 'mysql', items: [{ id: 'r1' }], report: 'x' })
  assert.equal(nested.isError, true)
  assert.match(nested.text, /items\[0\]\.text/)
})

test('守卫：在真实的工具管线上拦住对引擎生成文件的写入，其余放行', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t))
  const denied = await host.call('write', { file_path: 'vault/00-纲领/progress.md', content: '直接改进度' })
  assert.equal(denied.isError, true)
  assert.match(denied.text, /^Error: .*学习引擎/)
  assert.match(denied.text, /study_verdict/, '理由里说清楚该改用哪个工具')
  const index = await host.call('write', { file_path: 'vault/00-纲领/study/events.jsonl', content: '{}' })
  assert.equal(index.isError, true)
  const allowed = await host.call('write', { file_path: 'README.md', content: '随便写' })
  assert.equal(allowed.isError, false)
  assert.equal(host.writeRuns(), 1, '被拦下的调用没有执行到工具体')
})

test('工具：拿不到学习库时也返回协议里的失败，不抛裸异常', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t)) // 假学习库里没有 .venv
  for (const [name, args] of [['study_ping', { echo: '你好' }], ['study_status', {}]]) {
    const result = await host.call(name, args)
    assert.equal(result.isError, false, result.text)
    const parsed = JSON.parse(result.text)
    assert.equal(parsed.ok, false)
    assert.equal(parsed.error.code, 'NO_PYTHON')
  }
})

test('工具：转调真实学习库的 Python，中文原样往返', { skip: onStudy }, async (t) => {
  const host = await boot(t, STUDY_ROOT)
  const result = await host.call('study_ping', { echo: '你好，引擎' })
  assert.equal(result.isError, false, result.text)
  const parsed = JSON.parse(result.text)
  assert.equal(parsed.ok, true, result.text)
  assert.equal(parsed.data.echo, '你好，引擎')
  assert.equal(typeof parsed.data.python, 'string')
})

test('工具：只读的命令在真实学习库上跑得通，返回的就是引擎协议', { skip: onStudy }, async (t) => {
  const host = await boot(t, STUDY_ROOT)
  const status = await callJson(host, 'study_status', {})
  assert.equal(status.parsed?.ok, true, status.text)
  assert.equal(typeof status.parsed.data.ongoing, 'boolean')
  assert.match(status.parsed.data.summary, /学科地图/)
  for (const [name, args, probe] of [
    ['study_pick', {}, (data) => typeof data.question === 'string'],
    ['study_question', { question_id: 'DB-06' }, (data) => data.question === 'DB-06'],
    ['study_graph_check', {}, (data) => Array.isArray(data.gaps)],
    ['study_map_check', {}, (data) => 'complete' in data],
  ]) {
    const result = await callJson(host, name, args)
    assert.equal(result.parsed?.ok, true, `${name}：${result.text}`)
    assert.ok(probe(result.parsed.data), `${name} 的返回不对：${result.text.slice(0, 200)}`)
  }
  // 引擎拒绝的命令也原样回来：错误码与说明都在，模型读得到。
  const missing = await callJson(host, 'study_map_section', { section_id: 'mysql' })
  assert.equal(missing.parsed?.ok, false)
  assert.equal(missing.parsed.error.code, 'NOT_FOUND')
})

test('工具：根上多出来的参数会到达门面、由门面拒绝；题号不在题库里，引擎一条事件都不会写', { skip: onStudy }, async (t) => {
  const host = await boot(t, STUDY_ROOT)
  const result = await callJson(host, 'study_pass_noncore', { question_id: 'XX-99', zzz: 1 })
  assert.equal(result.parsed?.ok, false)
  assert.equal(result.parsed.error.code, 'BAD_EVENT')
  assert.deepEqual(result.parsed.error.details.unknown, ['zzz'])
})

test('提醒：学习库里没有 Python，问不到「有没有题在进行中」，就不提醒，也不出错', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t))
  host.emitSessionEvent({ type: 'turn/start', data: { turn: 7 } })
  host.emitSessionEvent({
    type: 'user/message',
    data: { source: { kind: 'user' }, content: [{ type: 'text', text: '这道题我答完了' }] },
  })
  await new Promise((resolve) => setTimeout(resolve, 200))
  await host.serial('agent/turn-stopping', { turn: 7 })
  assert.equal(host.injections.length, 0)
})

test('提醒：按引擎的真实状态决定提不提醒；提醒的文字指向正式的工具', { skip: onStudy }, async (t) => {
  const host = await boot(t, STUDY_ROOT)
  const { ongoing } = (await callJson(host, 'study_status', {})).parsed.data
  host.emitSessionEvent({ type: 'turn/start', data: { turn: 7 } })
  host.emitSessionEvent({
    type: 'user/message',
    data: { source: { kind: 'user' }, content: [{ type: 'text', text: '这道题我答完了' }] },
  })
  await new Promise((resolve) => setTimeout(resolve, 2000)) // 问引擎要起一次 Python
  await host.serial('agent/turn-stopping', { turn: 7 })
  assert.equal(host.injections.length, ongoing ? 1 : 0)
  if (ongoing) {
    assert.equal(host.injections[0].source?.kind, 'plugin:dsh-poplar')
    assert.match(host.injections[0].content[0].text, /study_verdict/)
    // 同一轮不再提第二次。
    await host.serial('agent/turn-stopping', { turn: 7 })
    assert.equal(host.injections.length, 1)
  }
})

test('开场：会话创建时监听器被调到；学习库里没有 Python 时不注入，也不让创建失败', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t))
  await host.serial('agent/created', { source: 'startup' })
  assert.equal(host.injections.length, 0)
})

test('开场：真实学习库上注入状态摘要，现状和下一步由适配层给', { skip: onStudy }, async (t) => {
  const host = await boot(t, STUDY_ROOT)
  await host.serial('agent/created', { source: 'startup' })
  assert.equal(host.injections.length, 1)
  const text = host.injections[0].content[0].text
  assert.match(text, /【白杨 Poplar · 学习引擎】/)
  assert.match(text, /study_\* 工具记录，不要手改 progress\.md/)
  assert.match(text, /学科地图/)
  assert.equal(host.injections[0].source?.kind, 'plugin:dsh-poplar')
})

test('卸载：工具、守卫、监听器都注销干净', { skip }, async (t) => {
  const host = await boot(t, fakeStudy(t))
  t.after(() => {})
  await host.fiber.dispose()
  assert.equal(host.toolNames().some((name) => TOOL_NAMES.includes(name)), false)
  assert.equal(host.ctx.tools.guards.global.isEmpty(), true)
  const before = host.injections.length
  await host.serial('agent/turn-stopping', { turn: 99 })
  assert.equal(host.injections.length, before)
})
