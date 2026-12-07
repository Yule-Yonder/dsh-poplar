/** 工具定义：清单、动作到命令的映射、参数的整理、多余参数的去向、取消的传播。造工具定义的函数用原样返回的替身，不需要 dsh。 */

import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { RECORDING_TOOLS, TOOL_NAMES, createTools } from '../lib/tools.js'

const identity = (definition) => definition
const session = { id: 's1', header: {} }
const STUDY_ROOT = process.env.POPLAR_STUDY_ROOT
const needsStudy = STUDY_ROOT === undefined && '没有设 POPLAR_STUDY_ROOT，跳过依赖真实学习库的用例'

/** 一个动作对应一条命令的工具。 */
const SINGLE = {
  study_ping: 'ping', study_status: 'status', study_pick: 'pick', study_question: 'question', study_begin: 'begin',
  study_verdict: 'verdict', study_hint: 'hint', study_recite: 'recite', study_retest: 'retest', study_revert: 'revert',
  study_pause: 'question_pause', study_resume: 'question_resume',
  study_attribution: 'attribution', study_pass_noncore: 'pass_noncore', study_graph_check: 'graph_check',
  study_map_section: 'map_section', study_wrap_up: 'wrap_up',
}

/** 几个动作合在一个工具里的。 */
const ACTIONS = {
  study_close: { commit: 'close', check: 'close_check' },
  study_node: { create: 'node_create', update: 'node_update', bind: 'bind' },
  study_edge: { add: 'edge_add', remove: 'edge_remove', exempt: 'exempt' },
  study_breakpoint: { add: 'breakpoint_add', clear: 'breakpoint_clear' },
  study_card: { add: 'card_add', revise: 'card_revise' },
  study_map_submit: { initialize: 'map_initialize', submit: 'map_submit', propose: 'map_propose' },
  study_map_confirm: {
    discuss: 'map_discuss', review: 'map_review', confirm: 'map_confirm',
    change_confirm: 'map_change_confirm', drop_proposal: 'map_drop_proposal',
  },
  study_map_check: { check: 'map_check', map: 'curriculum_map' },
}

const CORRECTIONS = [
  { quote: '一行记录分四段', verdict: '正确', note: '顺序和 COMPACT 一致。' },
  { quote: 'NULL 位图固定 1 字节', verdict: '错误', note: '按可空列数每列 1 位，不固定。' },
]

/** 每个工具的每个动作，把能带的参数都带上。用来核对「只带这个动作要的参数」和「参数名门面都认识」。 */
const FULL = {
  study_ping: { '': { echo: 'x' } },
  study_status: { '': { extra: 1 } },
  study_pick: { '': { domain: 'd2', extra: 1 } },
  study_question: { '': { question_id: 'DB-06', extra: 1 } },
  study_begin: { '': { question_id: 'DB-06', extra: 1 } },
  study_pause: { '': { question_id: 'DB-06', mode: 'learn', next_point: '从追问二继续。' } },
  study_resume: { '': { question_id: 'DB-06', mode: 'learn' } },
  study_verdict: { '': { question_id: 'DB-06', kind: '追问', verdict: '正确', point: '取舍', reason: '对', ask: '代价是什么？', answer: '页内整理更频繁。' } },
  study_hint: { '': { question_id: 'DB-06', level: '策略性', note: '提示' } },
  study_recite: {
    '': { question_id: 'DB-06', answer: '分四段，记录头是锚点。', verdict: '部分正确', passed: false, corrections: CORRECTIONS, ask: '请口述作答骨架', note: '取舍没说' },
  },
  study_retest: {
    '': {
      question_id: 'DB-06', verdicts: [{ kind: '主问', verdict: '正确', point: '', reason: '', ask: '代价是什么？', answer: '页内整理更频繁。' }],
      done: true, next_point: 'x', variation: 'y', defer: false, note: 'z',
    },
  },
  study_revert: { '': { question_id: 'DB-06', reason: '费曼', note: 'n' } },
  study_attribution: { '': { question_id: 'DB-06', analysis: { why: 'x' }, card_ids: ['c1'] } },
  study_pass_noncore: { '': { question_id: 'DB-05', note: 'n' } },
  study_graph_check: { '': {} },
  study_map_section: { '': { section_id: 'mysql' } },
  study_wrap_up: { '': { note: 'n' } },
  study_close: {
    commit: { question_id: 'DB-06', skeleton_ok: true, next_point: 'x', nodes: ['A'], minutes: 30, archive: 'history/x' },
    check: { question_id: 'DB-06', skeleton_ok: true, next_point: 'x', nodes: ['A'], minutes: 30, archive: 'history/x' },
  },
  study_node: {
    create: { id: 'A', name: '甲', kind: '机制', domain: 'MySQL', summary: 's', sources: ['x'], outside_bank: true, section: 'sec', note: 'n' },
    update: { id: 'A', fields: { content: { evidence: true } } },
    bind: { question_id: 'DB-06', id: 'A', name: '甲', domain: 'MySQL' },
  },
  study_edge: {
    add: { source: 'A', target: 'B', edge_type: '因果', note: 'n' },
    remove: { source: 'A', target: 'B', edge_type: '因果' },
    exempt: { node_id: 'A', edge_type: '项目落点', reason: '项目里没用到' },
  },
  study_breakpoint: {
    add: { node_id: 'A', breakpoint_id: '溢出细节', note: 'n' },
    clear: { node_id: 'A', breakpoint_id: '溢出细节' },
  },
  study_card: {
    add: { node_id: 'A', question_id: 'DB-06', source: '误区', front: '问', back: '答' },
    revise: { card_id: 'c1', front: '问', back: '答', source: '误区' },
  },
  study_map_submit: {
    initialize: {},
    submit: { section_id: 'mysql', draft: { name: 'MySQL' } },
    propose: { proposal: { id: 'p1', section: 'mysql', summary: 's', changes: {} } },
  },
  study_map_confirm: {
    discuss: { section_id: 'mysql' },
    review: { section_id: 'mysql', items: [{ id: 'r1', text: 't' }], report: 'vault/x.md' },
    confirm: { section_id: 'mysql', decisions: { r1: '采纳' } },
    change_confirm: { proposal_id: 'p1' },
    drop_proposal: { proposal_id: 'p1' },
  },
  study_map_check: { check: {}, map: {} },
}

/** 命令行门面认识的全部命令（学习库 `_ai/tutor/engine_cli.py` 的 `COMMANDS`）。带真实学习库的用例会和真清单比对。 */
const FACADE_COMMANDS = [
  'status', 'snapshot', 'pick', 'question', 'graph_check', 'map_check', 'map_summary', 'map_section', 'curriculum_map',
  'begin', 'verdict', 'hint', 'recite', 'close', 'retest', 'question_pause', 'question_resume', 'revert', 'attribution', 'pass_noncore',
  'node_create', 'node_update', 'bind', 'edge_add', 'edge_remove', 'breakpoint_add', 'breakpoint_clear', 'exempt',
  'card_add', 'card_revise',
  'map_initialize', 'map_submit', 'map_discuss', 'map_review', 'map_confirm', 'map_propose', 'map_change_confirm', 'map_drop_proposal',
  'wrap_up',
  'ping', 'bank_build', 'check', 'views_apply', 'close_check', 'migrate',
  // 复习、日历、笔记本是界面用的命令，走 HTTP 路由，不做成工具。笔记本上的标注（打标记、隐藏、改文字）同理。
  'srs_review', 'srs_grade', 'srs_recover', 'calendar', 'calendar_day', 'notebook', 'notebook_entry',
  'notebook_mark', 'notebook_hide', 'notebook_revise',
  // 补录原话只给迁移和回填脚本用。
  'annotate',
]

/** 造一份工具表，并记下每次转调。 */
function setup(result = { ok: true, data: {} }) {
  const calls = []
  const tools = createTools({
    call: async (command, target, input, signal) => { calls.push({ command, target, input, signal }); return result },
    define: identity,
  })
  const byName = new Map(tools.definitions.map((definition) => [definition.name, definition]))
  const run = (name, args = {}) => byName.get(name).execute(args, { agent: { session }, signal: new AbortController().signal })
  return { calls, byName, run }
}

/** 输入里出现过的全部键名，各层都算。 */
const keysEverywhere = (value) => {
  if (Array.isArray(value)) return value.flatMap(keysEverywhere)
  if (value === null || typeof value !== 'object') return []
  return Object.keys(value).concat(...Object.values(value).map(keysEverywhere))
}

/** 把每个工具的每个动作都调一遍（带全参数），返回 [{ name, action, command, input }]。 */
function everything() {
  const { calls, run } = setup()
  const plan = []
  for (const [name, command] of Object.entries(SINGLE)) plan.push({ name, action: '', command, args: FULL[name][''] })
  for (const [name, actions] of Object.entries(ACTIONS)) {
    for (const [action, command] of Object.entries(actions)) plan.push({ name, action, command, args: { action, ...FULL[name][action] } })
  }
  return Promise.all(plan.map((item) => run(item.name, item.args).then(() => ({ ...item, ...calls[plan.indexOf(item)] }))))
}

test('清单：26 个工具，名字唯一、说明不空、输出是引擎协议的形状，参数按 defineTool 的 DSL 写', () => {
  const { byName } = setup()
  assert.deepEqual([...byName.keys()], [...TOOL_NAMES])
  assert.equal(byName.size, 26)
  assert.equal(new Set(TOOL_NAMES).size, TOOL_NAMES.length)
  // 主文档第 3 节工具表里的工具都在（study_check_ui 等 genui 的白名单定了再接），另有 study_ping、study_question、study_recite、study_wrap_up。
  for (const name of [
    'study_status', 'study_pick', 'study_begin', 'study_verdict', 'study_hint', 'study_recite', 'study_close', 'study_retest', 'study_revert',
    'study_pause', 'study_resume', 'study_learning_review',
    'study_attribution', 'study_node', 'study_edge', 'study_breakpoint', 'study_graph_check', 'study_map_section', 'study_map_submit',
    'study_map_confirm', 'study_map_check', 'study_card', 'study_pass_noncore', 'study_ping', 'study_question', 'study_wrap_up',
  ]) assert.ok(byName.has(name), name)
  for (const definition of byName.values()) {
    assert.match(definition.name, /^study_[a-z_]+$/)
    assert.ok(definition.description.length >= 10, definition.name)
    assert.equal(definition.output.schema.type, 'object', '输出的根要是显式的 object 节点')
    assert.equal(definition.output.schema.properties.ok.required, true)
    for (const [key, schema] of Object.entries(definition.parameters)) {
      assert.ok(schema.type !== undefined, `${definition.name}.${key} 缺 type`)
      if (schema.enum !== undefined) assert.equal(key, 'action', `${definition.name}.${key}：enum 只用在 action 上`)
    }
  }
  // 收尾复述的逐句批改必须带：它是「问题拆解」的全部内容，少了这一次复述就无从回看。
  const recite = byName.get('study_recite').parameters
  assert.equal(recite.corrections.required, true)
  assert.deepEqual(
    Object.entries(recite.corrections.items.properties).map(([key, schema]) => [key, schema.required === true]),
    [['quote', true], ['verdict', true], ['note', true]],
  )
  // 判定与复测的原话是可选参数：门面那边就是可选的，旧记录没有原话也照常列出。
  const spokenWordsStayOptional = (properties, where) => {
    for (const key of ['ask', 'answer']) assert.notEqual(properties[key]?.required, true, `${where}.${key} 不该设成必填`)
  }
  spokenWordsStayOptional(byName.get('study_verdict').parameters, 'study_verdict')
  spokenWordsStayOptional(byName.get('study_retest').parameters.verdicts.items.properties, 'study_retest.verdicts')
  assert.deepEqual([...RECORDING_TOOLS], ['study_verdict', 'study_hint', 'study_retest', 'study_recite'])
})

test('每个工具的每个动作转调的命令，和每个动作交给命令行的参数', async () => {
  const ran = await everything()
  const planned = [
    ...Object.entries(SINGLE).map(([name, command]) => [name, '', command]),
    ...Object.entries(ACTIONS).flatMap(([name, actions]) => Object.entries(actions).map(([action, command]) => [name, action, command])),
  ]
  assert.deepEqual(ran.map((item) => [item.name, item.action, item.command]), planned)
  // 每一个都带着会话与取消信号出门。
  for (const item of ran) assert.deepEqual([item.target, typeof item.signal?.throwIfAborted], [session, 'function'], item.name)
  const inputOf = (name, action) => ran.find((item) => item.name === name && item.action === action).input
  // 不整理参数的工具：原样透传，多出来的字段也留着，由门面去报。
  assert.deepEqual(inputOf('study_status', ''), { extra: 1 })
  assert.deepEqual(inputOf('study_verdict', ''), FULL.study_verdict[''])
  assert.deepEqual(inputOf('study_retest', ''), FULL.study_retest[''])
  assert.deepEqual(inputOf('study_recite', ''), FULL.study_recite[''], '口述原话与逐句批改原样交给命令行')
  // 整理参数的工具：只带这个动作要的字段。
  assert.deepEqual(inputOf('study_close', 'commit'), FULL.study_close.commit)
  assert.deepEqual(inputOf('study_close', 'check'), { question_id: 'DB-06', archive: 'history/x' })
  assert.deepEqual(inputOf('study_node', 'create'), { node: { id: 'A', name: '甲', kind: '机制', domain: 'MySQL', summary: 's', sources: ['x'], outside_bank: true, section: 'sec', note: 'n' } })
  assert.deepEqual(inputOf('study_node', 'update'), { node_id: 'A', fields: { content: { evidence: true } } })
  assert.deepEqual(inputOf('study_node', 'bind'), { question_id: 'DB-06', node: { id: 'A', name: '甲', domain: 'MySQL' } })
  assert.deepEqual(inputOf('study_edge', 'exempt'), { node_id: 'A', edge_type: '项目落点', reason: '项目里没用到' })
  assert.deepEqual(inputOf('study_edge', 'remove'), { source: 'A', target: 'B', edge_type: '因果' })
  assert.deepEqual(inputOf('study_breakpoint', 'clear'), { node_id: 'A', breakpoint_id: '溢出细节' })
  assert.deepEqual(inputOf('study_card', 'revise'), { card_id: 'c1', front: '问', back: '答', source: '误区' })
  assert.deepEqual(inputOf('study_map_submit', 'initialize'), {})
  assert.deepEqual(inputOf('study_map_submit', 'submit'), { section_id: 'mysql', draft: { name: 'MySQL' } })
  assert.deepEqual(inputOf('study_map_confirm', 'review'), { section_id: 'mysql', items: [{ id: 'r1', text: 't' }], report: 'vault/x.md' })
  assert.deepEqual(inputOf('study_map_confirm', 'change_confirm'), { proposal_id: 'p1' })
  assert.deepEqual(inputOf('study_map_check', 'check'), {})
  // 参数表里声明的每个参数，至少要被一个动作带到命令行。没被带到的就是摆设，多半是参数名拼错了。
  // 有的参数会被整理进对象里（节点标识进 node.id）或改个名字（node_id），所以各层的键都算。
  const { byName } = setup()
  for (const name of Object.keys(ACTIONS)) {
    const carried = new Set(ran.filter((item) => item.name === name).flatMap((item) => keysEverywhere(item.input)))
    for (const key of Object.keys(byName.get(name).parameters)) {
      if (key !== 'action') assert.ok(carried.has(key), `${name} 声明了 ${key}，但没有哪个动作把它带到命令行`)
    }
  }
})

test('省略 action 时用默认的动作', async () => {
  const { calls, run } = setup()
  await run('study_close', { question_id: 'DB-06', skeleton_ok: true, next_point: 'x', nodes: ['A'] })
  await run('study_card', { node_id: 'A', source: '误区', front: '问', back: '答' })
  await run('study_map_check')
  assert.deepEqual(calls.map((call) => call.command), ['close', 'card_add', 'map_check'])
})

test('补全节点：要改的字段直接平铺着给也认，整理进 fields', async () => {
  const { calls, run } = setup()
  await run('study_node', { action: 'update', id: 'InnoDB行格式', summary: '新的一句话', sources: ['MySQL 文档'] })
  assert.deepEqual(calls[0], { command: 'node_update', target: session, input: { node_id: 'InnoDB行格式', fields: { summary: '新的一句话', sources: ['MySQL 文档'] } }, signal: calls[0].signal })
})

test('study_ping：把 echo 交给命令行，省略时按空串', async () => {
  const { calls, run } = setup()
  await run('study_ping', { echo: '你好，引擎' })
  await run('study_ping', {})
  assert.deepEqual(calls.map((call) => [call.command, call.input]), [['ping', { echo: '你好，引擎' }], ['ping', { echo: '' }]])
})

test('不认识的动作：不出门就拒绝，并列出可选的动作（真实的 defineTool 会先按 enum 拦下）', async () => {
  const { calls, run } = setup()
  const result = await run('study_edge', { action: 'nope', source: 'A', target: 'B', edge_type: '因果' })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'BAD_ACTION')
  assert.deepEqual(result.error.details.allowed, ['add', 'remove', 'exempt'])
  assert.equal(calls.length, 0)
})

test('引擎的失败原样交回模型，错误码与缺口清单不丢', async () => {
  const failure = { ok: false, error: { code: 'BEGIN_GATE', message: '开新题之前先补齐体系', details: { gaps: [{ gate: '学科地图' }] } } }
  const { run } = setup(failure)
  assert.deepEqual(await run('study_begin', { question_id: 'DB-14' }), failure)
})

test('调用已经取消：不转调，把取消照原样抛出', async () => {
  const { calls, byName } = setup()
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(byName.get('study_status').execute({}, { agent: { session }, signal: controller.signal }))
  assert.equal(calls.length, 0)
})

test('只用到命令行认识的命令；迁移、重写视图这些运维命令不做成工具', async () => {
  const used = new Set((await everything()).map((item) => item.command))
  for (const command of used) assert.ok(FACADE_COMMANDS.includes(command), `门面没有 ${command} 这个命令`)
  for (const command of [
    'migrate', 'views_apply', 'bank_build', 'check', 'snapshot', 'map_summary', 'annotate',
    'srs_review', 'srs_grade', 'srs_recover', 'calendar', 'calendar_day', 'notebook', 'notebook_entry',
  ]) {
    assert.ok(!used.has(command), `${command} 不该做成工具`)
  }
})

test('不传造工具定义的函数、不传跑命令的函数，都报错', () => {
  assert.throws(() => createTools({ call: async () => ({ ok: true }) }), TypeError)
  assert.throws(() => createTools({ define: identity }), TypeError)
})

test('和真实学习库对得上：命令清单一致，参数名与必填都和门面一致', { skip: needsStudy }, async () => {
  const python = process.platform === 'win32' ? join(STUDY_ROOT, '.venv', 'Scripts', 'python.exe') : join(STUDY_ROOT, '.venv', 'bin', 'python')
  const script = [
    'import inspect, json',
    'from tutor import engine_cli',
    'out, must = {}, {}',
    'for name in engine_cli.COMMANDS:',
    '    if name == "migrate":',
    '        continue',
    '    if name in engine_cli._COMMANDS:',
    '        out[name] = sorted(engine_cli._parameters(name))',
    '        must[name] = sorted(key for key, value in engine_cli._parameters(name).items() if value.default is inspect.Parameter.empty)',
    '    elif name == "close_check":',
    '        out[name], must[name] = ["archive", "question_id"], ["question_id"]',
    '    elif name == "ping":',
    '        out[name], must[name] = ["echo"], []',
    '    else:',
    '        out[name], must[name] = [], []',
    'print(json.dumps({"commands": list(engine_cli.COMMANDS), "parameters": out, "mandatory": must}))',
  ].join('\n')
  const { stdout } = await promisify(execFile)(python, ['-X', 'utf8', '-c', script], {
    cwd: STUDY_ROOT, env: { ...process.env, PYTHONPATH: join(STUDY_ROOT, '_ai') },
  })
  const facade = JSON.parse(stdout)
  assert.deepEqual([...facade.commands].sort(), [...FACADE_COMMANDS].sort(), '门面的命令清单变了，这边的清单要跟着核对')
  for (const item of await everything()) {
    const known = facade.parameters[item.command]
    // extra 是上面故意多带的：它原样到达门面，由门面报「不认识这些参数」，不算工具声明错了。
    const unknown = Object.keys(item.input).filter((key) => key !== 'extra' && !known.includes(key))
    assert.deepEqual(unknown, [], `${item.name}（${item.action || '-'}）交给 ${item.command} 的参数里有门面不认识的`)
  }
  // 参数与动作一一对应的工具：门面必填的参数，工具这边也要声明成必填；门面可选的，不能设成必填。
  const { byName } = setup()
  for (const [name, command] of [...Object.entries(SINGLE), ['study_breakpoint', 'breakpoint_add']]) {
    const declared = Object.entries(byName.get(name).parameters).filter(([key]) => facade.parameters[command].includes(key))
    for (const [key, schema] of declared) {
      assert.equal(schema.required === true, facade.mandatory[command].includes(key), `${name}.${key} 的必填声明和门面不一致`)
    }
    for (const key of facade.mandatory[command]) assert.ok(declared.some(([name2]) => name2 === key), `${name} 没有声明门面必填的 ${key}`)
  }
})
