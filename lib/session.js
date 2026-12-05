/**
 * 会话定位：把一次工具调用（或一个路由请求）的会话，变成学习库根目录。
 *
 * 本模块要守的规则：
 *  - 绝不回退到 `process.cwd()`：会话没有可用的工作目录就是拒绝，不猜；
 *  - 工作目录先取宿主的实时值（`workingDirectory.get(session)`），再取会话头里
 *    不可变的 `header.cwd`，写法照本机 dsh-excalidraw。但会话头里没有工作目录时，
 *    宿主答的是它的默认目录，也就是进程目录，这种时候不能要；
 *  - 学习库根从会话工作目录向上找：第一个含 `_ai/tutor` 的目录。薄壳里不写学习库路径。
 */
import { statSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

/** 会话没有可用的工作目录，或工作目录不在学习库里。 */
export class SessionError extends Error {
  /**
   * @param {string} [message]
   * @param {'no-session' | 'no-study-root'} [code]
   */
  constructor(message = '没有会话：这次调用没有指明是哪个会话', code = 'no-session') {
    super(message)
    this.name = 'SessionError'
    this.code = code
  }
}

/**
 * 会话已落实的工作目录：宿主的实时值优先，其次是不可变的会话头。
 *
 * 宿主的 `get` 在会话头没有工作目录时，返回的是它的默认目录，也就是 `process.cwd()`。
 * 那等于回退到进程目录，所以只有会话头里有工作目录时才采用宿主的实时值。
 *
 * @param {{ header?: { cwd?: string } } | undefined | null} session
 * @param {{ get?: (session: unknown) => string } | undefined} workingDirectory
 * @returns {string | undefined}
 */
export function sessionCwdOf(session, workingDirectory) {
  if (session === undefined || session === null) return undefined
  const header = session.header?.cwd
  if (typeof header !== 'string' || header === '') return undefined
  try {
    const committed = workingDirectory?.get?.(session)
    if (typeof committed === 'string' && committed !== '') return committed
  } catch {
    // workingDirectory 服务抛错算「没有实时值」，退回会话头。
  }
  return header
}

/** 向上最多找这么多层，防止一路走到盘符根还没完。 */
const MAX_ANCESTORS = 16

/** 工作目录必须是非空的绝对路径，否则直接拒绝。 */
function assertAbsoluteCwd(cwd) {
  if (typeof cwd !== 'string' || cwd === '' || !isAbsolute(cwd)) {
    throw new SessionError('会话没有可用的绝对工作目录')
  }
}

/** 从工作目录本身起逐级向上的目录，最多 MAX_ANCESTORS + 1 个。 */
function* ancestorsOf(cwd) {
  let dir = cwd
  for (let depth = 0; depth <= MAX_ANCESTORS; depth += 1) {
    yield dir
    const parent = dirname(dir)
    if (parent === dir) return
    dir = parent
  }
}

const noStudyRoot = (cwd) =>
  new SessionError(`从 ${cwd} 向上找不到学习库：没有目录含 _ai/tutor`, 'no-study-root')

/**
 * 会话工作目录所在的学习库根：从它向上找第一个含 `_ai/tutor` 的目录。
 *
 * @param {string} cwd - 会话的绝对工作目录。
 * @returns {Promise<string>}
 * @throws {SessionError} 工作目录不可用，或向上找不到学习库。
 */
export async function studyRootOf(cwd) {
  assertAbsoluteCwd(cwd)
  for (const dir of ancestorsOf(cwd)) {
    try {
      if ((await stat(join(dir, '_ai', 'tutor'))).isDirectory()) return dir
    } catch {
      // 这一层没有 _ai/tutor：继续向上。
    }
  }
  throw noStudyRoot(cwd)
}

/**
 * 同 {@link studyRootOf}，给守卫用：守卫是同步的，等不了异步的 stat。
 *
 * @param {string} cwd
 * @returns {string}
 * @throws {SessionError}
 */
export function studyRootOfSync(cwd) {
  assertAbsoluteCwd(cwd)
  for (const dir of ancestorsOf(cwd)) {
    try {
      if (statSync(join(dir, '_ai', 'tutor')).isDirectory()) return dir
    } catch {
      // 这一层没有 _ai/tutor：继续向上。
    }
  }
  throw noStudyRoot(cwd)
}

/**
 * 学习库自己的解释器：Windows 是 `.venv\Scripts\python.exe`，其余是 `.venv/bin/python`。
 *
 * @param {string} studyRoot
 * @returns {string}
 */
export function pythonOf(studyRoot) {
  return process.platform === 'win32'
    ? join(studyRoot, '.venv', 'Scripts', 'python.exe')
    : join(studyRoot, '.venv', 'bin', 'python')
}

/**
 * dsh 持久化的工作区表。会话从磁盘恢复、不再活动时，工作目录服务答不上来，
 * 只能从 `~/.dsh/storages/workspace.json` 拿。只读，短暂缓存，永不致命。
 *
 * @param {object} [options]
 * @param {string} [options.home] - dsh 的用户目录，默认 `$DSH_HOME` 或 `~/.dsh`。
 * @param {number} [options.cacheMs]
 * @param {(path: string, encoding: string) => Promise<string>} [options.readFileImpl]
 * @returns {(sessionId: string) => Promise<string | undefined>}
 */
export function createPersistedCwd({
  home = process.env.DSH_HOME ?? join(homedir(), '.dsh'),
  cacheMs = 5000,
  readFileImpl = readFile,
} = {}) {
  let cache = { at: 0, byId: new Map() }
  return async function persistedCwd(sessionId) {
    const now = Date.now()
    if (now - cache.at > cacheMs) {
      const byId = new Map()
      try {
        const table = JSON.parse(await readFileImpl(join(home, 'storages', 'workspace.json'), 'utf8'))
        const workspaces = table?.tables?.workspaces ?? {}
        for (const workspace of Object.values(workspaces)) {
          const path = workspace?.path
          if (typeof path !== 'string' || path === '') continue
          const sessionIds = Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : []
          for (const id of sessionIds) {
            if (typeof id === 'string' && id !== '') byId.set(id, path)
          }
        }
      } catch {
        // 没有持久化的工作区表：就没有回退。
      }
      cache = { at: now, byId }
    }
    return cache.byId.get(sessionId)
  }
}

/**
 * 造路由和工具共用的会话解析器。没有会话可解析就是拒绝，绝不猜。
 *
 * @param {object} [services]
 * @param {(id: string) => ({ header?: { cwd?: string } } | undefined)} [services.getSession] - `ctx.sessions.get`。
 * @param {() => unknown} [services.getWorkingDirectory] - `ctx.get('workingDirectory')`。
 * @param {(sessionId: string) => Promise<string | undefined>} [services.persistedCwd]
 * @returns {{ resolve: (target: unknown) => Promise<{sessionId: string | undefined, cwd: string}>, lastSessionId: () => string | undefined }}
 */
export function createSessionResolver(services = {}) {
  let lastSessionId

  function cwdOf(session) {
    let workingDirectory
    try {
      workingDirectory = services.getWorkingDirectory?.()
    } catch {
      workingDirectory = undefined
    }
    return sessionCwdOf(session, workingDirectory)
  }

  /**
   * 把会话对象（或会话 id）解析成 `{ sessionId, cwd }`。
   *
   * @param {unknown} target - 会话对象，或会话 id。
   * @returns {Promise<{sessionId: string | undefined, cwd: string}>}
   */
  async function resolve(target) {
    const explicitId = typeof target === 'string' && target.trim() !== '' ? target.trim() : undefined
    let session = typeof target === 'object' && target !== null ? target : undefined
    if (session === undefined && explicitId !== undefined) {
      try {
        session = services.getSession?.(explicitId)
      } catch {
        session = undefined
      }
    }
    const sessionId = explicitId
      ?? (typeof session?.header?.id === 'string' ? session.header.id : session?.id)

    if (session !== undefined && session !== null) {
      const cwd = cwdOf(session)
      if (cwd !== undefined) {
        if (typeof sessionId === 'string' && sessionId !== '') lastSessionId = sessionId
        return { sessionId, cwd }
      }
    }
    if (typeof sessionId === 'string' && sessionId !== '') {
      let persisted
      try {
        persisted = await services.persistedCwd?.(sessionId)
      } catch {
        persisted = undefined
      }
      if (typeof persisted === 'string' && persisted !== '' && isAbsolute(persisted)) {
        lastSessionId = sessionId
        return { sessionId, cwd: persisted }
      }
      throw new SessionError(`会话 ${JSON.stringify(sessionId)} 没有可用的工作目录`)
    }
    throw new SessionError()
  }

  return { resolve, lastSessionId: () => lastSessionId }
}
