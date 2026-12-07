/**
 * 轮次状态：每个会话本轮有没有学员消息、是否进行中、引擎有没有收到记录、提没提醒过。
 *
 * 只有数据逻辑，不 import 任何 dsh 包。事件怎么接见 lib/hooks.js。
 */

/** 照本机 dsh-genui 的取法：只取文本块，用换行拼接。 */
export function textOfContent(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text)
    }
  }
  return parts.join('\n')
}

/**
 * 学员的原话如果整句只是「继续」「开始」这类推进口令，就不算作答：
 * 它不该触发轮末提醒（提醒只该在看漏了判定时出现）。
 * 只认整句——「继续学习一下锁升级」这种带内容的照常算学员消息。
 */
const CONTROL_WORDS = new Set([
  '继续', '继续学习', '开始', '开始学习', '下一问', '下一题', '下一道', '下一个',
  '没有了', '没了', '好的', '好', '嗯', '行', '可以', 'ok',
])

/** 整句是不是推进口令。去掉句末标点和语气词后再认，`继续吧。`「OK~」都算。 */
export function isControlMessage(text) {
  if (typeof text !== 'string') return false
  const trimTail = (value) => value.replace(/[\s。！？!?~～，,、；;：:]+$/g, '')
  const normalized = trimTail(trimTail(text.trim().toLowerCase()).replace(/(吧|啊|呀|嘛|哈|哒|哦|咯)+$/g, ''))
  return normalized !== '' && CONTROL_WORDS.has(normalized)
}

/**
 * 造轮次状态的跟踪器。状态的键是会话 id；每个会话只保留「当前轮次」的一份状态，
 * 换了轮次就清空。
 *
 * @returns {ReturnType<typeof createTurnTracker>}
 */
export function createTurnTracker() {
  /** @type {Map<string, {turn: string | undefined, userSeen: boolean, active: boolean, text: string, recorded: boolean, reminded: boolean}>} */
  const sessions = new Map()

  const fresh = () => ({ userSeen: false, active: false, text: '', recorded: false, reminded: false })

  /** 取该会话的状态，并保证它属于指定的轮次。轮次号统一按字符串比较。 */
  function current(sessionId, turn) {
    const key = turn === undefined || turn === null ? undefined : String(turn)
    let state = sessions.get(sessionId)
    if (state === undefined) {
      state = { turn: key, ...fresh() }
      sessions.set(sessionId, state)
    } else if (key !== undefined && state.turn !== key) {
      // 换了轮次：清空。不知道轮次号时沿用当前这份，不清空。
      Object.assign(state, fresh(), { turn: key })
    }
    return state
  }

  return {
    /** 轮次开始：清空本轮状态。 */
    startTurn(sessionId, turn) {
      current(sessionId, turn)
    },
    /** 本轮有学员消息。 */
    noteUser(sessionId) {
      current(sessionId, undefined).userSeen = true
    },
    /** 本轮有题目进行中（由引擎状态决定，判断是异步的，所以和学员消息分开记）。 */
    noteActive(sessionId) {
      current(sessionId, undefined).active = true
    },
    /** 本轮助手说过的最后一段话。 */
    noteAssistant(sessionId, turn, text) {
      current(sessionId, turn).text = typeof text === 'string' ? text : ''
    },
    /** 本轮引擎收到了判定或提示记录。 */
    noteRecorded(sessionId) {
      current(sessionId, undefined).recorded = true
    },
    /**
     * 轮次结束前要不要提醒：进行中、本轮有学员消息、引擎没收到记录、本轮还没提醒过。
     * 返回 true 的同时记下「已提醒」，同一轮不会再提第二次。
     */
    claimReminder(sessionId, turn) {
      const state = current(sessionId, turn)
      if (!state.active || !state.userSeen || state.recorded || state.reminded) return false
      state.reminded = true
      return true
    },
    /** 只读快照，给测试和诊断用。 */
    stateOf: (sessionId) => sessions.get(sessionId),
    /** 会话销毁：忘掉它，免得越积越多。 */
    forget: (sessionId) => sessions.delete(sessionId),
    size: () => sessions.size,
  }
}
