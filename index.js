/**
 * dsh-poplar（白杨 Poplar）— 宿主半区，也叫薄壳。
 *
 * 职责只有几样：注册工具、守卫、事件和路由；转调学习库的引擎；给界面提供数据。
 * 具体的学习规则都在 Python 引擎和学习库适配层，这里不写学习库路径，也不写学习逻辑。
 * 实现逻辑都在 `lib/`；本文件只负责拼装，并通过 `ctx.effect` 注册，
 * 这样禁用插件或重新组合时能干净地注销。写法照本机 dsh-excalidraw。
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import zImport from '@deepseek-ai/schemastery'
import { createConfigSchema, resolveConfig } from './lib/config.js'
import { createGuard, createLayoutCache, protectedCall } from './lib/guard.js'
import { createHooks } from './lib/hooks.js'
import { createCoaching } from './lib/coaching.js'
import { engineArgv, callEngine } from './lib/python.js'
import { createStudyRoutes } from './lib/routes.js'
import { createPersistedCwd, createSessionResolver, SessionError, sessionCwdOf, studyRootOf } from './lib/session.js'
import { createStudyCapture } from './lib/study-capture.js'
import { createTools, RECORDING_TOOLS } from './lib/tools.js'

/** dsh 的 schemastery 默认导出是可调用的；容忍命名空间外包装。 */
const z = typeof zImport === 'function' ? zImport : zImport?.default ?? zImport

/** 送给模型的消息，来源标成本插件。 */
const notice = (text) =>
  createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'plugin:dsh-poplar' } })

const isMain = (session) => Boolean(session && session.header?.origin !== 'subagent'
  && session.header?.parentSession === undefined && session.header?.isSeeded !== true)

/** cordis 行的插件名。 */
export const name = 'dsh-poplar'

/** 挂载前必须就绪的服务：会话、工具。工作目录服务是可选的，用 `ctx.get` 取。 */
export const inject = ['sessions', 'tools']

/** cordis 行的 schema：坏行要在激活时就报错，而不是等到第一次调用。 */
export const Config = createConfigSchema(z)

/** 开场注入的框架说明：告诉模型这段是什么、该怎么对待。现状和下一步由适配层给（`status` 的 `summary`）。 */
const OPENING_HEAD =
  '【白杨 Poplar · 学习引擎】这是开场自动注入的状态摘要，不需要回复，直接按学员的要求做事。'
  + '学习状态（判定、提示、复测、闭环、图谱、卡片、地图）一律用 study_* 工具记录，不要手改 progress.md。'
  + '讲解或总结需要展示知识图谱时，调用 study_graph_check 生成对话内图谱快照；闭卷作答期间不要展开图谱或透露答案。'
  + '学员要求暂存时，先和学员确认具体的下次继续位置，再用 study_pause 保存；恢复时用 study_resume。'

/** 轮次结束前的提醒。提醒的时机（本轮立刻生效还是留到下一轮）要在 dsh 界面里实测后由学员定。 */
const REMINDER = [
  '【白杨 Poplar · 学习引擎】本轮学员发来了消息，但学习引擎没有收到任何判定、提示或收尾复述的记录。',
  '学员刚才如果是在作答（试答、回答引导提问、复测）：先给出明确判定，再用 study_verdict（复测用 study_retest）'
    + '把逐问判定、理由和问答的原话（ask、answer）记进引擎，然后才能继续讲解。',
  '学员如果是在做收尾复述（用自己的话口述作答骨架）：用 study_recite 记下口述的完整原话和逐句批改。',
  '学员如果只是在追问概念、闲聊，或者还没开始作答：不用记录，照常回答。',
].join('\n')

/** 守卫要用的保护清单：手里没有时最多这么久补拉一次自检；补拉用短超时，拉不到就用兜底的那份。 */
const LAYOUT_REFETCH_MS = 60_000
const LAYOUT_FETCH_TIMEOUT_MS = 3_000

/**
 * 挂载宿主半区。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} [config] - cordis 行的 config，Loader 已校验过。
 */
export function apply(ctx, config) {
  const logger = ctx.logger
  const resolved = resolveConfig(config)

  const sessionResolver = createSessionResolver({
    getSession: (sessionId) => ctx.sessions.get(sessionId),
    getWorkingDirectory: () => ctx.get('workingDirectory'),
    persistedCwd: createPersistedCwd(),
  })
  const resolveRoot = async (session) => studyRootOf((await sessionResolver.resolve(session)).cwd)
  const coaching = createCoaching({ readArchive: (root, days) => capture.read(root, days) })
  const capture = createStudyCapture({
    resolveRoot: async session => {
      try { return await resolveRoot(session) } catch (error) {
        if (error?.name !== 'SessionError') throw error
        return undefined
      }
    },
    isReviewing: (root, sessionId) => Boolean(coaching.active(root, sessionId)),
    logger,
  })
  ctx.effect(() => () => coaching.close(), 'dsh-poplar: 复盘本地存储')

  /** 守卫的保护清单，按学习库根缓存；权威在学习库的适配层，由自检（`ping`）带回来。 */
  const layouts = createLayoutCache()
  const layoutOf = (studyRoot) => layouts.get(studyRoot)

  /** 在指定的学习库根下跑一条命令行命令。失败以协议里的 `{ok: false, error}` 返回，不抛；取消照原样抛。 */
  const runAt = (cwd, command, input, signal, timeoutMs = resolved.timeoutMs) =>
    callEngine({ cwd, argv: engineArgv(command), input, signal, timeoutMs })

  /**
   * 工具与事件共用的入口：会话 → 学习库根 → 命令。
   *
   * 解析会话失败（没有会话、会话不在学习库里）也返回协议里的 `{ok: false, error}`，不抛：
   * 工具抛出去的裸异常到了模型那里只剩一行文字，没有结构化的错误码。
   */
  const call = async (command, session, input, signal) => {
    try {
      signal?.throwIfAborted?.()
      if (command === 'learning_review_evidence' || command === 'learning_review_draft') {
        if (!isMain(session) || !session.id) throw new SessionError('请在主学习会话中使用复盘')
        const root = await resolveRoot(session)
        const action = command === 'learning_review_evidence' ? 'evidence' : 'draft'
        signal?.throwIfAborted?.()
        try {
          return await coaching.modelAction(root, String(session.id), action, input, signal)
        } catch (error) {
          if (signal?.aborted) throw error
          logger?.warn?.('dsh-poplar: 读取或保存学习方式复盘失败')
          return { ok: false, error: { code: 'REVIEW_STORAGE', message: '本地复盘数据暂时无法读取或保存，请稍后重试' } }
        }
      }
      const { cwd } = await sessionResolver.resolve(session)
      const result = await runAt(cwd, command, input, signal)
      if (command === 'ping' && result.ok === true) layouts.remember(result.data?.studyRoot, result.data?.protected)
      return result
    } catch (error) {
      if (signal?.aborted) throw error
      if (typeof error?.code !== 'string') throw error
      return { ok: false, error: { code: error.code, message: String(error?.message ?? error) } }
    }
  }

  // 桌面与 Web 宿主就绪后注册路由。
  ctx.inject(['webServer', 'connection'], (web) => {
    const routes = createStudyRoutes({
      connection: web.connection,
      resolveRoot,
      runAt,
      coaching,
      capture,
      isCoachingSession: (sessionId) => isMain(ctx.sessions.get(sessionId)),
      runExploration: (root, action, input, signal) => callEngine({ cwd: root, argv: ['-m', 'tutor.explorations', '--root', root, action], input, signal, timeoutMs: resolved.timeoutMs }),
      runExpansion: (root, action, input, signal) => callEngine({ cwd: root, argv: ['-m', 'tutor.expansion_cli', action], input: { ...input, root }, signal, timeoutMs: ['prepare', 'prepare-domain'].includes(action) ? 110000 : resolved.timeoutMs }),
      logger,
    })
    for (const route of routes) {
      web.effect(() => web.webServer.register(route), `dsh-poplar: ${route.path}`)
    }
  })

  // ── 工具 ───────────────────────────────────────────────────────────────
  for (const definition of createTools({ call, define: defineTool }).definitions) {
    ctx.effect(() => ctx.tools.register(definition), `dsh-poplar: tool ${definition.name}`)
  }

  // ── 守卫：拦住对引擎生成文件的直接修改 ─────────────────────────────────
  if (typeof ctx.tools.guard === 'function') {
    const guard = createGuard({
      sessionCwdOf: (exec) => {
        const session = exec?.agent?.session
        return session === undefined || session === null ? undefined : sessionCwdOf(session, ctx.get('workingDirectory'))
      },
      onDeny: (detail) => logger?.info?.('dsh-poplar: 守卫拦截了 %s', detail),
      layoutOf,
    })
    ctx.effect(() => ctx.tools.guard(guard), 'dsh-poplar: guard')
  } else {
    logger?.warn?.('dsh-poplar: 这个版本的 dsh 没有 ctx.tools.guard，守卫改走 tools/pre-execute')
  }

  /** 手里还没有这个学习库的保护清单时补拉一次自检。会话恢复时开场自检不一定跑过，所以在这里兜一层。 */
  let layoutFetchedAt = -Infinity
  const layoutFor = async (cwd) => {
    if (Date.now() - layoutFetchedAt < LAYOUT_REFETCH_MS) return
    let studyRoot
    try {
      studyRoot = await studyRootOf(cwd)
    } catch {
      return // 会话不在学习库里。
    }
    if (layouts.get(studyRoot) !== undefined) return
    layoutFetchedAt = Date.now()
    const result = await runAt(studyRoot, 'ping', {}, undefined, LAYOUT_FETCH_TIMEOUT_MS)
    if (result.ok === true) layouts.remember(result.data?.studyRoot, result.data?.protected)
  }

  // 守卫的补充：`tools/pre-execute` 能异步拿到会话当前的工作目录，守卫是同步的、只能用近似值。
  // 不拦的时候必须把决定交回给后面的监听器（`next()` 只能调一次）；这里抛错会让这次工具调用失败，所以全部兜住。
  ctx.effect(() => ctx.on('tools/pre-execute', async (exec, next) => {
    try {
      const workingDirectory = ctx.get('workingDirectory')
      const cwd = exec?.agent && workingDirectory?.ensure ? await workingDirectory.ensure(exec.agent, exec?.signal) : undefined
      await layoutFor(cwd)
      const hit = protectedCall(exec?.name, exec?.arguments, cwd, layoutOf)
      if (hit === undefined) return await next()
      logger?.info?.('dsh-poplar: 守卫（pre-execute）拦截了 %s → %s', exec?.name, hit.file)
      return { kind: 'deny', reason: hit.reason }
    } catch {
      return await next()
    }
  }), 'dsh-poplar: guard (pre-execute)')

  // 只在真实学员消息入模时追加当前快照。确认、修改或撤销后，正在使用的会话也能读到最新规则。
  ctx.effect(() => ctx.on('agent/pre-step', async ({ agent, messages, signal }, next) => {
    const decision = await next()
    const session = agent?.session
    if (decision.kind !== 'enter' || !isMain(session) || !messages?.some(message => message.source?.kind === 'user') || signal?.aborted) return decision
    try {
      const root = await resolveRoot(session)
      const instructions = coaching.instructions(root, String(session.id))
      if (!instructions || signal?.aborted) return decision
      return { ...decision, messages: [...decision.messages, notice(instructions)] }
    } catch (error) {
      if (error?.name !== 'SessionError') logger?.warn?.('dsh-poplar: 本轮无法读取复盘或辅导规则')
      return decision
    }
  }, { global: true }), 'dsh-poplar: 辅导规则')

  // ── 两处事件：开场注入、轮次结束前提醒 ─────────────────────────────────
  createHooks({
    ctx,
    // 开场摘要的文字由适配层给（学习规则不写在这里）；取不到就不注入，不让会话创建失败。
    openingText: async (agent) => {
      const result = await call('status', agent?.session, {})
      if (result.ok !== true) {
        logger?.warn?.(`dsh-poplar: 开场取不到引擎状态：${result.error?.code} ${result.error?.message ?? ''}`)
        return undefined
      }
      const summary = typeof result.data?.summary === 'string' ? result.data.summary.trim() : ''
      let reviewNotice = ''
      try {
        const root = await resolveRoot(agent.session)
        const { reviews } = coaching.list(root, String(agent.session.id), result.data.learning_cycle)
        if (reviews.length) reviewNotice = `有 ${reviews.length} 项学习方式复盘待办。开场简短提醒一次，学员可以继续正常学习；由学员在白杨待办中打开复盘。`
      } catch {
        logger?.warn?.('dsh-poplar: 开场无法读取学习方式复盘待办')
      }
      return [OPENING_HEAD, summary, reviewNotice].filter(Boolean).join('\n')
    },
    // 有题闭环进行中、或有复测没做完，本轮就要留意有没有漏记判定。取不到状态按「没有」处理。
    isActive: async (session) => {
      try {
        const root = await resolveRoot(session)
        if (coaching.active(root, String(session.id))) return false
      } catch (error) {
        if (error?.name === 'SessionError') return false
      }
      const result = await call('status', session, {})
      return result.ok === true && result.data?.ongoing === true
    },
    reminderText: () => REMINDER,
    isRecordingTool: (toolName) => RECORDING_TOOLS.has(toolName),
    logger,
    createMessage: notice,
    capture,
  })

  logger?.info?.('dsh-poplar: 宿主半区已挂载（引擎调用超时 %s 毫秒）', resolved.timeoutMs)
}
