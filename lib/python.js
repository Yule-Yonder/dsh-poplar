/**
 * 起学习库自己的 Python 跑引擎，标准输入输出走 JSON。
 *
 * 调用约定，与学习库根目录的入口脚本 `tutor` 一致：
 *  - 解释器是学习库的 `.venv`；
 *  - 环境 `PYTHONPATH=<学习库根>/_ai`、`PYTHONIOENCODING=utf-8`；
 *  - 参数从标准输入进（一个 JSON），标准输出是一个 JSON 对象：
 *    `{"ok": true, "data": …}` 或 `{"ok": false, "error": {code, message, details}}`。
 *
 * 正常路径之外的三件事：
 *  - 超时值：`timeoutMs`，默认 30 秒，权威来源是 cordis 行的 `config.timeoutMs`；
 *  - 重试：这里不自动重试。引擎的写操作会追加事件，重试可能写两次，要不要重来由调用方决定；
 *  - 兜底：超时就结束整棵子进程树并返回 `ENGINE_TIMEOUT`；其余失败按原因返回错误码。
 *    失败一律以 `{ok: false, error}` 返回，不抛出。超时的时候事件可能已经写进日志，
 *    引擎下次读取会自动追平，所以先查一次状态再决定要不要重来。
 *    只有调用被取消是例外：取消照原样抛出，让工具尽快以中止结束。
 *  - 环境：不继承宿主的全部环境变量，只放行系统运行必需的那些。宿主的环境里有模型凭据，
 *    引擎用不到，也不该拿到。
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { pythonOf, SessionError, studyRootOf } from './session.js'

/** 标准输出、标准错误各最多留这么多字符，防止异常输出撑爆内存。 */
const OUTPUT_LIMIT = 4 * 1024 * 1024

/** 引擎调用的失败。`code` 会原样进工具结果。 */
export class EngineError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message)
    this.name = 'EngineError'
    this.code = code
  }
}

/**
 * 结束子进程树。Windows 上 `.venv` 的 python.exe 只是转发器，真正干活的解释器是它起的，
 * 只杀转发器会留下孤儿，所以用 taskkill 连树一起结束。
 *
 * @param {import('node:child_process').ChildProcess} child
 */
function killTree(child) {
  if (child.pid === undefined) return
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    // taskkill 起不来，或者结束了却没杀掉（比如目标进程已经不在，退出码是 128）：
    // 都退回去直接结束子进程。只杀转发器可能留下孤儿解释器，但总好过一直挂着。
    const fallback = () => { if (child.exitCode === null) child.kill() }
    killer.on('error', fallback)
    killer.on('exit', (code) => { if (code !== 0) fallback() })
    return
  }
  child.kill('SIGKILL')
}

/** 取文本末尾的若干字符，用来把标准错误带回去。 */
function tail(text, limit) {
  const value = typeof text === 'string' ? text.trim() : ''
  return value.length > limit ? `…${value.slice(-limit)}` : value
}

/**
 * 放行给子进程的环境变量（不区分大小写）。只有系统运行、定位用户目录和临时目录要用的那些。
 * 宿主环境里的其余变量一概不带：那里有模型凭据，也有会干扰解释器的 `PYTHONHOME` 之类。
 */
export const ENV_ALLOW = new Set([
  // Windows 起进程、加载系统库要用
  'systemroot', 'windir', 'comspec', 'pathext', 'path', 'systemdrive', 'os',
  'processor_architecture', 'number_of_processors',
  // 用户目录、临时目录、程序目录
  'userprofile', 'home', 'homedrive', 'homepath', 'appdata', 'localappdata',
  'temp', 'tmp', 'tmpdir', 'programdata', 'programfiles', 'programfiles(x86)',
  'programw6432', 'commonprogramfiles', 'commonprogramfiles(x86)', 'commonprogramw6432',
  'public', 'allusersprofile', 'username', 'logonserver', 'userdomain',
  // 语言与终端
  'lang', 'lc_all', 'lc_ctype', 'term', 'no_color', 'colorterm',
])

/**
 * 子进程的环境：只放行 {@link ENV_ALLOW} 里的变量，再补上入口脚本设的两个。
 *
 * @param {string} studyRoot
 * @param {NodeJS.ProcessEnv} [base]
 * @returns {NodeJS.ProcessEnv}
 */
export function engineEnv(studyRoot, base = process.env) {
  const env = {}
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined || !ENV_ALLOW.has(key.toLowerCase())) continue
    env[key] = value
  }
  env.PYTHONPATH = join(studyRoot, '_ai')
  env.PYTHONIOENCODING = 'utf-8'
  env.PYTHONUTF8 = '1'
  return env
}

/** 测试超时兜底用的脚本：把自己的进程号写进 `sys.argv[1]` 指的文件，然后一直睡。 */
export const SLEEP_SCRIPT = `
import os, sys, time
with open(sys.argv[1], "w") as handle:
    handle.write(str(os.getpid()))
time.sleep(120)
`

/**
 * 起一次 Python，写完标准输入就等它结束。
 *
 * @param {object} options
 * @param {string} options.python - 解释器的绝对路径。
 * @param {string[]} options.argv - 解释器之后的参数。
 * @param {string} options.cwd
 * @param {NodeJS.ProcessEnv} options.env
 * @param {unknown} [options.input] - 写进标准输入的内容；对象会被转成 JSON。
 * @param {AbortSignal} [options.signal]
 * @param {number} options.timeoutMs
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number | null}>}
 * @throws {EngineError} `NO_PYTHON`、`ENGINE_TIMEOUT`、`ENGINE_ABORTED`
 */
export function runPython({ python, argv, cwd, env, input, signal, timeoutMs }) {
  signal?.throwIfAborted?.()
  return new Promise((resolve, reject) => {
    const child = spawn(python, argv, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    const chunks = { stdout: [], stderr: [] }
    const size = { stdout: 0, stderr: 0 }
    let timedOut = false
    let aborted = false
    let settled = false

    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    const settle = (fn) => {
      if (settled) return
      settled = true
      cleanup()
      fn()
    }
    const append = (channel, text) => {
      if (size[channel] >= OUTPUT_LIMIT) return
      chunks[channel].push(text)
      size[channel] += text.length
    }
    const onAbort = () => {
      aborted = true
      killTree(child)
    }

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (text) => append('stdout', text))
    child.stderr.on('data', (text) => append('stderr', text))
    // 子进程先退出时再写标准输入会报 EPIPE；结果以进程退出的原因为准。
    child.stdin.on('error', () => {})

    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, timeoutMs)
    signal?.addEventListener('abort', onAbort, { once: true })

    child.on('error', (error) => {
      settle(() => reject(new EngineError('NO_PYTHON', `起不来 Python（${python}）：${error.message}`)))
    })
    child.on('close', (exitCode) => {
      settle(() => {
        if (aborted) {
          reject(new EngineError('ENGINE_ABORTED', '调用已取消，引擎的进程已结束'))
          return
        }
        if (timedOut) {
          reject(new EngineError('ENGINE_TIMEOUT', `引擎在 ${timeoutMs} 毫秒内没有返回，它的进程已结束。事件可能已经写进日志：先查一次状态，再决定要不要重来`))
          return
        }
        resolve({ stdout: chunks.stdout.join(''), stderr: chunks.stderr.join(''), exitCode })
      })
    })

    const body = typeof input === 'string' ? input : JSON.stringify(input ?? {})
    child.stdin.end(body)
  })
}

/**
 * 解析引擎的标准输出。协议之外的输出算 `ENGINE_BAD_OUTPUT`。
 *
 * @param {string} stdout
 * @returns {{ok: true, data: unknown} | {ok: false, error: {code: string, message: string, details?: unknown}}}
 * @throws {EngineError}
 */
export function parseEngineOutput(stdout) {
  let parsed
  try {
    parsed = JSON.parse(stdout)
  } catch {
    throw new EngineError('ENGINE_BAD_OUTPUT', `引擎的输出不是 JSON：${tail(stdout, 2000)}`)
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) || typeof parsed.ok !== 'boolean') {
    throw new EngineError('ENGINE_BAD_OUTPUT', `引擎的输出不是 {"ok": …} 对象：${tail(stdout, 2000)}`)
  }
  return parsed
}

/**
 * 正式命令行的参数：`python -m tutor engine <命令>`，由学习库的适配层实现。
 * `ping` 是连通性检查：只读不写，报回运行环境（含守卫要保护的文件清单），并把引擎真跑一遍。
 */
export const engineArgv = (command) => ['-m', 'tutor', 'engine', command]
export const PING_ARGV = engineArgv('ping')

/** 把一次失败变成协议里的 `{ok: false, error}`。 */
function failure(error) {
  return { ok: false, error: { code: error.code, message: error.message } }
}

/**
 * 转调引擎的完整流程：会话工作目录 → 学习库根 → 学习库的 Python → 解析输出。
 *
 * @param {object} options
 * @param {string} options.cwd - 会话的绝对工作目录。
 * @param {string[]} options.argv - 解释器之后的参数。
 * @param {unknown} [options.input]
 * @param {AbortSignal} [options.signal]
 * @param {number} options.timeoutMs
 * @returns {Promise<{ok: true, data: unknown} | {ok: false, error: {code: string, message: string, details?: unknown}}>}
 */
export async function callEngine({ cwd, argv, input, signal, timeoutMs }) {
  try {
    signal?.throwIfAborted?.()
    const studyRoot = await studyRootOf(cwd)
    const { stdout, stderr, exitCode } = await runPython({
      python: pythonOf(studyRoot),
      argv,
      cwd: studyRoot,
      input,
      env: engineEnv(studyRoot),
      signal,
      timeoutMs,
    })
    try {
      return parseEngineOutput(stdout)
    } catch (error) {
      // 进程没留下协议内的 JSON：把退出码和标准错误的末尾带回去，方便定位。
      const detail = [exitCode === null ? '' : `退出码 ${exitCode}`, tail(stderr, 2000)].filter(Boolean).join('；')
      throw new EngineError('ENGINE_FAILED', detail === '' ? error.message : `${error.message}（${detail}）`)
    }
  } catch (error) {
    if (signal?.aborted) throw error
    if (error instanceof SessionError || error instanceof EngineError) return failure(error)
    return failure(new EngineError('ENGINE_FAILED', String(error?.message ?? error)))
  }
}
