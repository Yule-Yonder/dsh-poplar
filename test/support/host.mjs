/**
 * 最小宿主：用本机 dsh 安装包里真实的 cordis 与 dsh-tools，搭一个刚好够用的宿主，
 * 用来在 dsh 之外验证薄壳的接线。
 *
 * 验的是接线与工具管线：插件能不能装载、工具能不能注册、守卫在真实管线上拦不拦得住、
 * 事件经真实事件总线能不能到监听器。验不了的是提示词组装和真实的轮次，那要在 dsh 界面里实测。
 *
 * 只能在 dsh 自带的运行时里加载（Electron 的 Node 模式），由 scripts/test-host.mjs 启动。
 * 不起界面、不调模型、不碰任何 profile。
 */

import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * 起一个最小宿主并装载插件。
 *
 * @param {object} options
 * @param {string} options.modulesDir - dsh 安装包内的 `dsh/node_modules`（在 app.asar 里）。
 * @param {string} options.poplarDir - 本插件的目录（仓库根）。
 * @param {string} options.studyDir - 会话的工作目录，指向一个学习库。
 * @param {number} [options.timeoutMs]
 */
export async function startHost({ modulesDir, poplarDir, studyDir, timeoutMs = 30000 }) {
  const asarUrl = pathToFileURL(modulesDir).href.replace(/\/?$/, '/')
  // 插件目录里的 `@deepseek-ai/*` 是裸导入：本机的 profile 里没有这些包的副本，
  // dsh 自己是按「导入者位于安装目录内」把它们解析到安装目录的，这里照做。
  const ANCHOR = `${asarUrl}@deepseek-ai/__.mjs`
  let redirected = 0
  registerHooks({
    resolve(specifier, context, defaultResolve) {
      if (specifier.startsWith('@deepseek-ai/') && context.parentURL && !context.parentURL.startsWith(asarUrl)) {
        redirected += 1
        return defaultResolve(specifier, { ...context, parentURL: ANCHOR })
      }
      return defaultResolve(specifier, context)
    },
  })

  const load = (relative) => import(asarUrl + relative)
  const { Context, Service } = await load('@deepseek-ai/cordis/lib/index.js')
  const { ToolsService } = await load('@deepseek-ai/dsh-tools/lib/index.js')
  const { scopeTarget } = await load('@deepseek-ai/dsh-scope/lib/index.js')
  const nativeExecutor = await load('@deepseek-ai/dsh-tool-executor-native/lib/index.js')

  /** dsh-tools 的工具服务依赖提示词服务来登记工具清单；这里只要它存在。 */
  class FakeSystemPrompt extends Service {
    constructor(ctx) { super(ctx, 'systemPrompt') }
    tools() { return () => {} }
    section() { return () => {} }
  }

  /** 会话表：插件用它把会话 id 换成会话对象。 */
  class FakeSessions extends Service {
    table = new Map()
    constructor(ctx) { super(ctx, 'sessions') }
    get(id) { return this.table.get(id) }
  }

  const ctx = new Context()
  await ctx.plugin(FakeSystemPrompt).await()
  await ctx.plugin(FakeSessions).await()
  await ctx.plugin(ToolsService).await()
  await ctx.plugin(nativeExecutor).await()

  // 替身 write 工具：模拟 dsh-tool-fs 的 write，只用来触发守卫。它只记一笔，不真的写文件。
  let writeRuns = 0
  ctx.plugin({
    name: 'poplar-fake-write',
    inject: ['tools'],
    apply(c) {
      c.effect(() => c.tools.register({
        name: 'write',
        description: '替身：模拟 dsh-tool-fs 的 write',
        parameters: {
          type: 'object',
          properties: { file_path: { type: 'string' }, content: { type: 'string' } },
          required: ['file_path', 'content'],
          additionalProperties: false,
        },
        output: {
          schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
        },
        async execute() { writeRuns += 1; return { ok: true } },
      }), 'poplar: fake write')
    },
  })

  const poplar = await import(pathToFileURL(path.join(poplarDir, 'index.js')).href)
  const fiber = ctx.plugin(poplar, { timeoutMs })
  await fiber.await()

  const session = { id: 'poplar-wiring', header: { cwd: studyDir } }
  const agent = { id: session.id, session }
  const injections = []
  agent.inject = (message) => injections.push(message)
  const carrier = scopeTarget(agent, agent)

  /** 经真实管线派发一次工具调用。 */
  const call = async (name, args) => {
    const batch = await ctx.tools.execute({
      calls: [{ id: 'call-1', name, arguments: args }], signal: new AbortController().signal, agent,
    })
    const result = batch.results[0].result
    return {
      isError: result.isError === true,
      text: (result.content ?? []).map((block) => block?.text ?? '').join(''),
      value: result.value,
    }
  }

  return {
    ctx,
    fiber,
    agent,
    session,
    injections,
    redirected: () => redirected,
    writeRuns: () => writeRuns,
    call,
    emitSessionEvent: (event) => ctx.emit(carrier, 'session/event', session, event),
    /** 与 dsh-agent 的 agentEvents().serial 一致：载荷里带 agent。 */
    serial: (event, payload) => ctx.serial(carrier, event, { signal: new AbortController().signal, ...payload, agent }),
    preStep: (messages) => ctx.waterfall(
      carrier, 'agent/pre-step', { signal: new AbortController().signal, agent, messages },
      () => ({ kind: 'enter', messages }),
    ),
    toolNames: () => [...ctx.tools.view().knownNames].sort(),
  }
}
