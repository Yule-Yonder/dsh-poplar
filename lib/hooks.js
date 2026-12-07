/**
 * 两处事件：会话创建或恢复时注入状态摘要；轮次结束前提醒漏掉的判定。
 *
 * 事件怎么接，照本机 dsh-genui 与 dsh-skills-manager 的写法：
 *  - `session/event` 一个监听器看全部会话事件，不带 global 选项；
 *  - `agent/created`、`agent/turn-stopping` 在插件根 ctx 上监听，同样不带 global。
 * 轮次状态的判断逻辑在 lib/turn-state.js，这里只做接线。
 * 本模块不 import 任何 dsh 包：造消息的函数由入口传进来，这样在 dsh 之外也能测接线。
 *
 * 提醒的时机：在 `agent/turn-stopping` 里用 `inject`。宿主在轮次结束前会再看一次「下一步」的收件箱，
 * 有消息就继续下一步，所以提醒多半是本轮立刻生效，而不是留到下一轮。这一点要等 dsh 里实测，
 * 由学员定要不要改成「等会话空闲后再注入」。
 */
import { createTurnTracker, isControlMessage, textOfContent } from './turn-state.js'

const sessionIdOf = (agent) => String(agent?.session?.id ?? agent?.id ?? '')

/** 子代理（探索、复核用的）不注入也不提醒。普通的 fork 也可能带 parentSession，所以以 origin 为准，两个都看。 */
const isSubagent = (agent) =>
  agent?.session?.header?.origin === 'subagent' || agent?.session?.header?.parentSession !== undefined

/**
 * 挂上两处事件。
 *
 * @param {object} deps
 * @param {import('@deepseek-ai/cordis').Context} deps.ctx
 * @param {(agent: object) => Promise<string | undefined>} deps.openingText - 开场注入的文字；
 *   返回 undefined 或空串就不注入。
 * @param {(session: unknown, userText: string) => boolean | Promise<boolean>} deps.isActive - 本轮是否有题目进行中。
 *   第一个参数是会话对象：「有没有题在进行中」要问引擎，靠它找到学习库。
 * @param {(turn: unknown) => string} deps.reminderText - 提醒的文字。
 * @param {(toolName: unknown) => boolean} deps.isRecordingTool - 哪些工具算「引擎收到了判定或提示记录」。
 * @param {(text: string) => unknown} deps.createMessage - 造送给模型的消息。入口传入 dsh 的 `createUserMessage`；测试时换成替身。
 * @param {ReturnType<import('./study-capture.js').createStudyCapture>} [deps.capture] - 主学习会话的本地留档。
 * @param {{info?: Function, warn?: Function}} [deps.logger]
 */
export function createHooks({ ctx, openingText, isActive, reminderText, isRecordingTool, logger, createMessage, capture }) {
  if (typeof createMessage !== 'function') throw new TypeError('createHooks：要传入造消息的函数 createMessage')
  const tracker = createTurnTracker()

  const listen = (event, handler, label) => ctx.effect(() => ctx.on(event, handler), `dsh-poplar: ${label}`)

  // 本轮是否有题目进行中要问引擎，是异步的；学员消息到了再异步去问，问完记到当前轮次。
  const onUserMessage = (session, text) => {
    const sessionId = String(session?.id ?? '')
    tracker.noteUser(sessionId)
    Promise.resolve()
      .then(() => isActive(session, text))
      .then((active) => {
        if (active === true) tracker.noteActive(sessionId)
      })
      .catch((error) => {
        logger?.warn?.(`dsh-poplar: 判断不了是否有题目进行中，本轮不提醒：${error instanceof Error ? error.message : String(error)}`)
      })
  }

  listen('session/event', (session, event) => {
    const sessionId = String(session?.id ?? '')
    if (sessionId === '' || event === undefined || event === null) return
    if (isSubagent({ session })) return
    capture?.observe(session, event)
    const data = event.data ?? {}
    switch (event.type) {
      case 'turn/start':
        tracker.startTurn(sessionId, data.turn)
        return
      case 'user/message': {
        // data 就是用户消息本身。整句只是推进口令时不算学员作答，不触发轮末提醒。
        if (data.source?.kind === 'user') {
          const text = textOfContent(data.content)
          if (!isControlMessage(text)) onUserMessage(session, text)
        }
        return
      }
      case 'assistant/message':
        tracker.noteAssistant(sessionId, data.turn, textOfContent(data.message?.content))
        return
      case 'tool/call':
        if (isRecordingTool(data.name)) tracker.noteRecorded(sessionId)
        return
      default:
    }
  }, 'session/event')

  // 轮次结束前：进行中、有学员消息、却没有判定或提示记录，就注入一次提醒。inject 不唤醒，
  // 提醒会留到下一轮；claimReminder 保证同一轮只提一次。
  listen('agent/turn-stopping', ({ agent, turn }) => {
    const sessionId = sessionIdOf(agent)
    if (sessionId === '' || isSubagent(agent)) return
    if (!tracker.claimReminder(sessionId, turn)) return
    try {
      agent.inject(createMessage(reminderText(turn)))
      logger?.info?.('dsh-poplar: 本轮没有判定或提示记录，已注入提醒（会话 %s，轮次 %s）', sessionId, turn)
    } catch (error) {
      logger?.warn?.(`dsh-poplar: 提醒注入失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }, 'agent/turn-stopping')

  // 会话创建或恢复：注入开场摘要。监听器被串行 await，这里的 inject 会进入第一步。
  // 抛出会让 agent 创建失败，所以全部兜住。
  listen('agent/created', async ({ agent }) => {
    const sessionId = sessionIdOf(agent)
    if (sessionId === '' || isSubagent(agent)) return
    try {
      const text = await openingText(agent)
      if (typeof text !== 'string' || text === '') return
      agent.inject(createMessage(text))
      logger?.info?.('dsh-poplar: 开场摘要已注入（会话 %s）', sessionId)
    } catch (error) {
      logger?.warn?.(`dsh-poplar: 开场摘要注入失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }, 'agent/created')

  listen('agent/disposed', ({ agent }) => {
    const sessionId = sessionIdOf(agent)
    if (sessionId !== '') {
      tracker.forget(sessionId)
      capture?.forget(sessionId)
    }
  }, 'agent/disposed')

  return { tracker }
}
