const MAX_NODES = 12
const MAX_QUESTIONS = 24
const QUESTIONS_AT_A_TIME = 4

function failure(code, message, details) {
  return { ok: false, error: { code, message, details } }
}

function selectedNodes(nodeIds, graph, map) {
  const byId = new Map(nodeIds.map((id) => [id, { id, name: null, questionIds: new Set() }]))
  for (const section of Object.values(map.sections)) {
    for (const node of section.nodes) {
      const selected = byId.get(node.id)
      if (selected) selected.name = node.name
    }
    for (const [question, ids] of Object.entries(section.question_map)) {
      for (const id of ids) byId.get(id)?.questionIds.add(question)
    }
  }
  for (const node of graph.nodes) {
    const selected = byId.get(node.id)
    if (!selected) continue
    selected.name = node.name
    for (const question of node.questions) selected.questionIds.add(question)
  }
  return [...byId.values()].map((node) => ({ ...node, questionIds: [...node.questionIds] }))
}

function classify(question, status, queued, delayed) {
  if (question.status === '需重学') {
    return question.attribution
      ? { action: 'relearn' }
      : { code: 'ATTRIBUTION_REQUIRED', reason: '这道题需要先完成重学归因。' }
  }
  if (question.status === '未学') {
    if (question.tier !== '核心') {
      return { code: 'NON_CORE', reason: '这道题不走核心题学习流程。' }
    }
    if ((status.paused ?? []).some((item) => item.mode === 'learn' && item.relearning && item.domain === question.domain)) {
      return { code: 'RELEARN_BLOCKS_DOMAIN', reason: '本领域有暂存的重学任务，完成闭环后才能开始新题。' }
    }
    if (status.gates.ok !== true) {
      const gates = [...new Set(status.gates.gaps.map(({ gate }) => gate))]
      const reason = gates.length ? `开新题前需要补齐${gates.join('、')}。` : '当前开新题条件尚未满足。'
      return { code: 'BEGIN_GATE', reason }
    }
    return { action: 'begin' }
  }
  if (question.status === '待复测') {
    return queued.has(question.question)
      ? { action: 'retest', queueKind: queued.get(question.question).kind }
      : { code: 'RETEST_UNAVAILABLE', reason: delayed.get(question.question)?.why ?? '这道题今天没有排入复测队列。' }
  }
  if (question.status === '已通过') return { action: 'recall' }
  return { code: 'QUESTION_UNAVAILABLE', reason: '当前题目状态不支持从图谱切换。' }
}

/** 只读校验会话中的机制选择，由调用方决定是否发起后续对话。 */
export function createStudySelection({ runAt }) {
  return async function select({ root, nodeIds, signal }) {
    if (!Array.isArray(nodeIds) || nodeIds.length === 0 || nodeIds.length > MAX_NODES) {
      return failure('BAD_NODE_SELECTION', `请选择 1 到 ${MAX_NODES} 个机制节点。`)
    }
    if (nodeIds.some((id) => typeof id !== 'string' || id.length > 160 || !id.trim() || [...id.trim()].length > 80)) {
      return failure('BAD_NODE_SELECTION', '选中的机制节点标识无效。')
    }
    const ids = [...new Set(nodeIds.map((id) => id.trim()))]

    const statusResult = await runAt(root, 'status', {}, signal)
    if (!statusResult.ok) return statusResult
    const status = statusResult.data
    const running = [
      ...status.active.map(({ question }) => ({ question, kind: '学习' })),
      ...status.queue.queue.filter(({ kind }) => kind === '进行中').map(({ question }) => ({ question, kind: '复测' })),
    ]
    if (running.length > 0) {
      const labels = running.map(({ question, kind }) => `${question}（${kind}）`)
      return failure('STUDY_IN_PROGRESS', `${labels.join('、')}正在进行。请先完成当前任务，再从图谱选择。`, { tasks: running })
    }

    const [graph, map] = await Promise.all([
      runAt(root, 'graph_check', {}, signal),
      runAt(root, 'curriculum_map', {}, signal),
    ])
    if (!graph.ok) return graph
    if (!map.ok) return map
    const nodes = selectedNodes(ids, graph.data, map.data)
    const unknown = nodes.filter(({ name }) => name === null).map(({ id }) => id)
    if (unknown.length > 0) {
      return failure('NODE_NOT_FOUND', `找不到所选机制：${unknown.join('、')}。`, { nodeIds: unknown })
    }

    const questionNodes = new Map()
    for (const node of nodes) {
      for (const question of node.questionIds) {
        if (!questionNodes.has(question)) questionNodes.set(question, [])
        questionNodes.get(question).push(node.id)
      }
    }
    if (questionNodes.size > MAX_QUESTIONS) {
      return failure('TOO_MANY_MAPPED_QUESTIONS', `所选机制关联的题目超过 ${MAX_QUESTIONS} 道，请缩小选择范围。`)
    }

    const candidates = { learn: [], review: [] }
    const blocked = []
    const queued = new Map(status.queue.queue.map((item) => [item.question, item]))
    const delayed = new Map((status.queue.blocked ?? []).map((item) => [item.question, item]))
    const questions = [...questionNodes.keys()]
    for (let start = 0; start < questions.length; start += QUESTIONS_AT_A_TIME) {
      const batch = questions.slice(start, start + QUESTIONS_AT_A_TIME)
      const results = await Promise.all(batch.map((question_id) => runAt(root, 'question', { question_id }, signal)))
      for (const [index, result] of results.entries()) {
        const question = batch[index]
        const nodeIds = questionNodes.get(question)
        if (!result.ok) {
          if (result.error.code !== 'NOT_FOUND') return result
          blocked.push({ question, nodeIds, code: 'QUESTION_NOT_FOUND', reason: '关联题目在题库和引擎记录中都不存在。' })
          continue
        }
        const { title, tier, domain, status: questionStatus } = result.data
        const candidate = { question, nodeIds, title, tier, domain, status: questionStatus }
        const availability = classify(result.data, status, queued, delayed)
        if (!availability.action) blocked.push({ ...candidate, ...availability })
        else if (availability.action === 'begin' || availability.action === 'relearn') {
          candidates.learn.push({ ...candidate, ...availability })
        } else candidates.review.push({ ...candidate, ...availability })
      }
    }

    const unmappedNodeIds = nodes.filter(({ questionIds }) => questionIds.length === 0).map(({ id }) => id)
    return { ok: true, data: { nodes, candidates, unmappedNodeIds, blocked } }
  }
}
