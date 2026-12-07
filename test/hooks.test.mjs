/**
 * 事件接线：开场注入、轮次结束前的提醒、子代理的排除、异常兜底。
 *
 * 在 dsh 之外用假的上下文测：只验证「事件来了，接线做了它该做的事」。
 * 真实宿主上的接线由最小宿主的测试（test/wiring.test.mjs）覆盖。
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHooks } from '../lib/hooks.js'

/** 假的 cordis 上下文：`on` 登记监听器并返回注销函数，`effect` 登记清理函数。 */
function fakeHost() {
  const listeners = new Map()
  const cleanups = []
  const warnings = []
  const ctx = {
    on(event, handler) {
      const list = listeners.get(event) ?? []
      list.push(handler)
      listeners.set(event, list)
      return () => listeners.set(event, (listeners.get(event) ?? []).filter((item) => item !== handler))
    },
    effect(execute) {
      const dispose = execute()
      cleanups.push(dispose)
      return dispose
    },
    logger: { info() {}, warn: (message) => warnings.push(String(message)) },
  }
  return {
    ctx,
    warnings,
    cleanups: () => cleanups,
    emit(event, ...args) {
      for (const handler of listeners.get(event) ?? []) handler(...args)
    },
    /** 串行事件：监听器逐个被 await。 */
    async serial(event, payload) {
      let last
      for (const handler of listeners.get(event) ?? []) last = await handler(payload)
      return last
    },
  }
}

/** 让异步的 isActive 判断跑完。 */
const settled = () => new Promise((resolve) => setImmediate(resolve))

/** 一个会注入消息的假 agent，记下注入的内容。 */
function fakeAgent(session = { id: 's1', header: {} }) {
  const agent = { id: session.id, session, injected: [] }
  agent.inject = (message) => agent.injected.push(message)
  return agent
}

const userMessage = (text) => ({ type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text }] } })

function setup(host, overrides = {}) {
  const hooks = createHooks({
    ctx: host.ctx,
    createMessage: (text) => ({ text }),
    openingText: async () => '开场摘要',
    isActive: () => true,
    reminderText: (turn) => `第 ${turn} 轮还没记判定`,
    isRecordingTool: (name) => name === 'study_verdict',
    logger: { info() {}, warn: (message) => host.warnings.push(String(message)) },
    ...overrides,
  })
  return hooks
}

test('开场：会话创建时注入开场摘要；子代理不注入', async () => {
  const host = fakeHost()
  setup(host)
  const agent = fakeAgent()
  await host.serial('agent/created', { agent, source: 'startup' })
  assert.deepEqual(agent.injected, [{ text: '开场摘要' }])

  // 普通的 fork 也可能带 parentSession；以 origin 为准，两个都看。
  for (const header of [{ origin: 'subagent' }, { parentSession: 'p0' }]) {
    const child = fakeAgent({ id: 'child', header })
    await host.serial('agent/created', { agent: child, source: 'startup' })
    assert.deepEqual(child.injected, [])
  }
})

test('开场：摘要取不到、取出来是空的，都不注入，也不让会话创建失败', async () => {
  const host = fakeHost()
  setup(host, { openingText: async () => { throw new Error('引擎还没装') } })
  const agent = fakeAgent()
  await host.serial('agent/created', { agent, source: 'resume' })
  assert.deepEqual(agent.injected, [])
  assert.equal(host.warnings.length, 1)

  setup(host, { openingText: async () => '   ' })
  await host.serial('agent/created', { agent: fakeAgent(), source: 'compact' })
  assert.deepEqual(agent.injected, [])
})

test('提醒：进行中、有学员消息、引擎没收到记录，就在轮次结束前提醒一次', async () => {
  const host = fakeHost()
  // 「有没有题在进行中」要问引擎：问的时候带的是会话对象和学员的原话。
  const asked = []
  setup(host, { isActive: (session, text) => { asked.push([session, text]); return true } })
  const session = { id: 's1', header: {} }
  const agent = fakeAgent(session)
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  host.emit('session/event', session, userMessage('我刚答完了，你看对不对'))
  await settled()
  assert.deepEqual(asked, [[session, '我刚答完了，你看对不对']])
  await host.serial('agent/turn-stopping', { agent, turn: 1 })
  assert.deepEqual(agent.injected, [{ text: '第 1 轮还没记判定' }])
  // 同一轮不会再提第二次。
  await host.serial('agent/turn-stopping', { agent, turn: 1 })
  assert.equal(agent.injected.length, 1)
})

test('提醒：不该提的时候不提', async () => {
  const host = fakeHost()
  setup(host)
  const session = { id: 's1', header: {} }
  const agent = fakeAgent(session)
  // 新的一轮还没有学员消息。
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 2 } })
  await host.serial('agent/turn-stopping', { agent, turn: 2 })
  // 插件自己注入的消息不算学员消息。
  host.emit('session/event', session, {
    type: 'user/message',
    data: { source: { kind: 'plugin:dsh-poplar' }, content: [{ type: 'text', text: '系统提醒' }] },
  })
  await host.serial('agent/turn-stopping', { agent, turn: 2 })
  // 引擎收到了记录类工具的调用。
  host.emit('session/event', session, userMessage('答完了'))
  await settled()
  host.emit('session/event', session, { type: 'tool/call', data: { name: 'study_verdict', callId: 'c1' } })
  await host.serial('agent/turn-stopping', { agent, turn: 2 })
  assert.deepEqual(agent.injected, [])

  // 子代理的会话既不跟踪也不提醒。
  const childSession = { id: 'child', header: { origin: 'subagent' } }
  const child = fakeAgent(childSession)
  host.emit('session/event', childSession, { type: 'turn/start', data: { turn: 1 } })
  host.emit('session/event', childSession, userMessage('子代理在探索'))
  await settled()
  await host.serial('agent/turn-stopping', { agent: child, turn: 1 })
  assert.deepEqual(child.injected, [])
})

test('提醒：整句是推进口令的「学员消息」不算作答，不提醒', async () => {
  const host = fakeHost()
  const asked = []
  setup(host, { isActive: (session, text) => { asked.push(text); return true } })
  const session = { id: 's1', header: {} }
  const agent = fakeAgent(session)
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  // 「继续吧」只是推进口令：没有作答，不该提醒，也不去问引擎。
  host.emit('session/event', session, userMessage('继续吧'))
  await settled()
  assert.deepEqual(asked, [])
  await host.serial('agent/turn-stopping', { agent, turn: 1 })
  assert.deepEqual(agent.injected, [])
})

test('提醒：没有题目进行中就不提；判断出不了结果时按不提处理', async () => {
  const idle = fakeHost()
  setup(idle, { isActive: () => false })
  const session = { id: 's1', header: {} }
  const agent = fakeAgent(session)
  idle.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  idle.emit('session/event', session, userMessage('随便聊聊'))
  await settled()
  await idle.serial('agent/turn-stopping', { agent, turn: 1 })
  assert.deepEqual(agent.injected, [])

  const broken = fakeHost()
  setup(broken, { isActive: async () => { throw new Error('引擎超时') } })
  broken.emit('session/event', session, { type: 'turn/start', data: { turn: 2 } })
  broken.emit('session/event', session, userMessage('答完了'))
  await settled()
  await broken.serial('agent/turn-stopping', { agent, turn: 2 })
  assert.deepEqual(agent.injected, [])
  assert.equal(broken.warnings.length, 1)
})

test('提醒：注入失败不抛出，记一条告警', async () => {
  const host = fakeHost()
  setup(host)
  const session = { id: 's1', header: {} }
  const agent = fakeAgent(session)
  agent.inject = () => { throw new Error('会话已经关了') }
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  host.emit('session/event', session, userMessage('答完了'))
  await settled()
  await host.serial('agent/turn-stopping', { agent, turn: 1 })
  assert.equal(host.warnings.length, 1)
})

test('销毁：会话销毁后忘掉它的状态；四个监听器都登记了清理函数', async () => {
  const host = fakeHost()
  const { tracker } = setup(host)
  const session = { id: 's1', header: {} }
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  assert.equal(tracker.size(), 1)
  await host.serial('agent/disposed', { agent: fakeAgent(session) })
  assert.equal(tracker.size(), 0)
  // 每个监听器都包在 effect 里：卸载插件时能干净地注销。
  for (const dispose of host.cleanups()) assert.equal(typeof dispose, 'function')
  assert.equal(host.cleanups().length, 4)
})

test('不传造消息的函数就报错，而不是等到第一次注入才失败', () => {
  const host = fakeHost()
  assert.throws(() => createHooks({ ctx: host.ctx, openingText: async () => '', isActive: () => true, reminderText: () => '', isRecordingTool: () => false }), TypeError)
})
