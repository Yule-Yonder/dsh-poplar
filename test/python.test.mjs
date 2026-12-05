/**
 * 起学习库的 Python：环境、输出解析、超时与取消的兜底，以及对真实学习库的一次转调。
 *
 * 依赖真实学习库的用例需要环境变量 POPLAR_STUDY_ROOT 指向学习库根，没设就跳过。
 */

import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  callEngine,
  engineEnv,
  parseEngineOutput,
  PING_ARGV,
  runPython,
  SLEEP_SCRIPT,
} from '../lib/python.js'
import { pythonOf } from '../lib/session.js'

/** 真实学习库的根。仓库代码里不写它的路径，只认环境变量。 */
const STUDY_ROOT = process.env.POPLAR_STUDY_ROOT
const needsStudy = STUDY_ROOT === undefined && '没有设 POPLAR_STUDY_ROOT，跳过依赖真实学习库的用例'

/** 路径归一：斜杠统一成 `/`，大小写不敏感。 */
const norm = (path) => path.replaceAll('\\', '/').toLowerCase()

/** 造一个放临时文件的目录，测试结束后删掉。不往学习库里写东西。 */
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'poplar-python-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('环境：只放行系统必需的变量，宿主里的凭据与 DSH_、PYTHONHOME 都不带', () => {
  const env = engineEnv('D:/study', {
    PATH: 'x', SystemRoot: 'C:\\Windows', TEMP: 'C:\\tmp',
    DSH_HOME: 'internal', OTHER: 'y', ZHIPU_API_KEY: 'secret', GITHUB_TOKEN: 'secret', PYTHONHOME: 'bad',
  })
  assert.deepEqual(env, {
    PATH: 'x', SystemRoot: 'C:\\Windows', TEMP: 'C:\\tmp',
    PYTHONPATH: join('D:/study', '_ai'), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1',
  })
  for (const name of Object.keys(env)) assert.equal(/KEY|TOKEN|SECRET|PASSWORD/i.test(name), false, name)
})

test('输出解析：只认 {"ok": …} 对象', () => {
  assert.deepEqual(parseEngineOutput('{"ok": true, "data": {"n": 1}}'), { ok: true, data: { n: 1 } })
  assert.deepEqual(parseEngineOutput('{"ok": false, "error": {"code": "x", "message": "缺"}}'), {
    ok: false,
    error: { code: 'x', message: '缺' },
  })
  for (const bad of ['', 'hello', '[1]', '{"data": 1}', 'null', '"ok"']) {
    assert.throws(() => parseEngineOutput(bad), { name: 'EngineError', code: 'ENGINE_BAD_OUTPUT' }, JSON.stringify(bad))
  }
})

test('引擎有输出但不是协议里的 JSON：以 ENGINE_FAILED 返回，带上输出和退出码', { skip: needsStudy }, async () => {
  const noisy = await callEngine({ cwd: STUDY_ROOT, argv: ['-c', 'print("半路打印的调试信息")'], timeoutMs: 15000 })
  assert.equal(noisy.ok, false)
  assert.equal(noisy.error.code, 'ENGINE_FAILED')
  assert.match(noisy.error.message, /半路打印的调试信息/)
  const crashed = await callEngine({ cwd: STUDY_ROOT, argv: ['-c', 'raise SystemExit("适配层出错了")'], timeoutMs: 15000 })
  assert.equal(crashed.error.code, 'ENGINE_FAILED')
  assert.match(crashed.error.message, /退出码 1/)
  assert.match(crashed.error.message, /适配层出错了/)
})

test('会话不在学习库里：以 no-study-root 拒绝', async (t) => {
  const outside = scratch(t)
  const result = await callEngine({ cwd: outside, argv: ['-c', 'print(1)'], timeoutMs: 5000 })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'no-study-root')
  assert.match(result.error.message, /_ai\/tutor/)
})

test('没有工作目录：以 no-session 拒绝', async () => {
  const result = await callEngine({ cwd: '', argv: [], timeoutMs: 5000 })
  assert.deepEqual(result, { ok: false, error: { code: 'no-session', message: '会话没有可用的绝对工作目录' } })
})

test('找不到解释器：以 NO_PYTHON 拒绝', async (t) => {
  const root = scratch(t)
  const { mkdirSync } = await import('node:fs')
  mkdirSync(join(root, '_ai', 'tutor'), { recursive: true })
  const result = await callEngine({ cwd: root, argv: ['-c', 'print(1)'], timeoutMs: 5000 })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NO_PYTHON')
})

test('转调真实学习库：走正式的命令行，中文往返，引擎自检通过', { skip: needsStudy }, async () => {
  // 从学习库的子目录发起：学习库根要能自己向上找到。只读，不往学习库里写东西。
  const result = await callEngine({
    cwd: join(STUDY_ROOT, 'vault'),
    argv: PING_ARGV,
    input: { echo: '判定：部分正确（中文往返）' },
    timeoutMs: 30000,
  })
  assert.equal(result.ok, true, JSON.stringify(result))
  const data = result.data
  assert.equal(data.echo, '判定：部分正确（中文往返）')
  // Windows 上 Python 报回的路径是反斜杠，盘符大小写也不保证，比较前先归一。
  assert.equal(norm(data.studyRoot), norm(STUDY_ROOT))
  assert.equal(norm(data.executable), norm(pythonOf(STUDY_ROOT)))
  assert.equal(data.tutor.ok, true, JSON.stringify(data.tutor))
  // poplar 装进学习库之后才有版本；没装时报 null。
  assert.ok(data.poplar === null || typeof data.poplar === 'string')
  assert.equal(data.engine.ok, true, JSON.stringify(data.engine))
  assert.equal(typeof data.engine.events, 'number')
})

/** 进程是否还活着。 */
function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('超时：结束整棵进程树并返回 ENGINE_TIMEOUT', { skip: needsStudy }, async (t) => {
  const pidFile = join(scratch(t), 'timeout.pid')
  const started = Date.now()
  await assert.rejects(
    runPython({
      python: pythonOf(STUDY_ROOT),
      // 把真正干活的解释器的进程号写出来：.venv 的 python.exe 只是转发器。
      argv: ['-c', SLEEP_SCRIPT, pidFile],
      cwd: STUDY_ROOT,
      env: engineEnv(STUDY_ROOT),
      timeoutMs: 1500,
    }),
    { name: 'EngineError', code: 'ENGINE_TIMEOUT' },
  )
  assert.ok(Date.now() - started < 20000, '超时后应很快返回，而不是等脚本睡醒')

  const deadline = Date.now() + 10000
  while (!readFileSync(pidFile, 'utf8').match(/^\d+$/) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  const realPid = Number(readFileSync(pidFile, 'utf8'))
  assert.ok(Number.isInteger(realPid) && realPid > 0, '脚本应写下自己的进程号')
  while (alive(realPid) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  assert.equal(alive(realPid), false, '超时后真正的解释器也要结束，不能留孤儿')
})

test('取消：返回 ENGINE_ABORTED', { skip: needsStudy }, async (t) => {
  const pidFile = join(scratch(t), 'abort.pid')
  const controller = new AbortController()
  const running = runPython({
    python: pythonOf(STUDY_ROOT),
    argv: ['-c', SLEEP_SCRIPT, pidFile],
    cwd: STUDY_ROOT,
    env: engineEnv(STUDY_ROOT),
    signal: controller.signal,
    timeoutMs: 30000,
  })
  setTimeout(() => controller.abort(), 1500)
  await assert.rejects(running, { name: 'EngineError', code: 'ENGINE_ABORTED' })
})
