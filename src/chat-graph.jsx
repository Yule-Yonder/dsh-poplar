import React, { useId, useMemo, useState } from 'react'
import styles from './chat-graph.css'
import mapStyles from './map-design.css'

const toolName = 'study_graph_check'
const domainNames = {}
const noPrimaryNodes = []
const activityNames = { begin: '学习', relearn: '重学', retest: '复测', recall: '回顾' }

function snapshotFrom(data) {
  if (
    !Array.isArray(data?.nodes)
    || !Array.isArray(data.edges)
    || !Array.isArray(data.failed)
    || !Array.isArray(data.gaps)
  ) return null
  const optionalText = (value) => value == null || typeof value === 'string'
  return data.nodes.every((node) => typeof node?.id === 'string'
      && typeof node.name === 'string' && typeof node.status === 'string'
      && typeof node.domain === 'string' && optionalText(node.summary))
    && data.edges.every((edge) => typeof edge?.from === 'string' && typeof edge.to === 'string'
      && typeof edge.type === 'string' && optionalText(edge.note))
    && data.failed.every((id) => typeof id === 'string')
    && data.gaps.every((gap) => typeof gap?.node === 'string'
      && (gap.missing == null || Array.isArray(gap.missing)))
    ? data
    : null
}

function readToolResult(block) {
  const raw = block?.content?.length === 1 && block.content[0]?.type === 'text'
    ? block.content[0].text
    : ''
  if (block?.isError) return { raw, reason: '这次工具调用失败，未生成图谱。' }
  try {
    const result = JSON.parse(raw)
    const graph = result?.ok === true ? snapshotFrom(result.data) : null
    if (graph) return { raw, graph }
    if (result?.ok === false && typeof result.error?.message === 'string') {
      return { raw, reason: result.error.message }
    }
  } catch {
    // 非标准的历史结果仍可查看记录内容。
  }
  return { raw, reason: '此条结果没有可用的图谱快照。' }
}

function makeDraft(candidate, nodes) {
  const { question, action } = candidate
  const labels = nodes.map(({ id, name }) => (id === name ? id : name + '（' + id + '）'))
  return '请先核对当前学习状态，再按白杨流程' + activityNames[action] + ' ' + question
    + '，聚焦图谱节点：' + labels.join('、') + '。'
}

function CandidateChoices({ validation, selectedNodes, inputActions, useInput }) {
  const group = useId()
  const [picked, pick] = useState(null)
  const [copyStatus, setCopyStatus] = useState('')
  const input = useInput((state) => state)
  const { action, candidates } = validation
  const candidate = candidates.find((item) => item.question === picked)
  const mappedNodes = candidate?.nodeIds
    ? selectedNodes.filter((node) => candidate.nodeIds.includes(node.id))
    : selectedNodes
  const draft = candidate ? makeDraft(candidate, mappedNodes) : ''

  function switchQuestion() {
    if (input.phase !== 'plain' || input.draft.trim() || input.attachmentIds.length || input.occurrences.length) {
      setCopyStatus('请先发送或清空当前输入内容，再切换题目。')
      return
    }
    if (!inputActions.insertText(draft, inputActions.captureInsertion())) {
      setCopyStatus('输入框暂时不可用，请稍后重试。')
      return
    }
    inputActions.submit()
    setCopyStatus('已向对话发送切换请求。')
  }

  if (candidates.length === 0) return <p role="status">没有匹配的题目。</p>
  return <div className="poplar-chat-candidates">
    <fieldset>
      <legend>选择{action === 'learn' ? '学习' : '复习'}题目</legend>
      {candidates.map((item) => <label key={item.question}>
        <input type="radio" name={group} checked={picked === item.question}
          onChange={() => { pick(item.question); setCopyStatus('') }} />
        <span>{item.question}{item.title ? ' · ' + item.title : ''}</span>
        <small>{activityNames[item.action]}{item.status && ' · ' + item.status}</small>
      </label>)}
    </fieldset>
    {candidate && <>
      <button type="button" className="poplar-action poplar-action-primary" onClick={switchQuestion}>切换到 {candidate.question}</button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </>}
  </div>
}

function ValidationLimits({ blocked, unmappedNodeIds, selectedNodes }) {
  if (blocked.length === 0 && unmappedNodeIds.length === 0) return null
  const names = new Map(selectedNodes.map(({ id, name }) => [id, name]))
  return <ul className="poplar-chat-limits">
    {blocked.map(({ question, reason }) => <li key={question}>{question} · {reason}</li>)}
    {unmappedNodeIds.map((id) => <li key={id}>{names.get(id) ?? id} · 尚未关联题目</li>)}
  </ul>
}

export function ChatGraphBody({ graph: snapshot, sessionId, callId, Graph, onStart, onOpenLive, onSelectNode, inputActions, useInput }) {
  const [liveGraph, setLiveGraph] = useState(null)
  const [nodeIds, setNodeIds] = useState([])
  const [validation, setValidation] = useState(null)
  const [pending, setPending] = useState('')
  const graph = liveGraph ?? snapshot
  const selectedNodes = graph.nodes.filter((node) => nodeIds.includes(node.id))

  function select(nodeId) {
    if (pending || !graph.nodes.some((node) => node.id === nodeId)) return
    setNodeIds((ids) => ids.includes(nodeId) ? ids.filter((id) => id !== nodeId) : [...ids, nodeId])
    setValidation(null)
    onSelectNode?.(nodeId, { sessionId, callId, graph })
  }

  async function verify(action) {
    setPending('校验题目')
    setValidation(null)
    try {
      const result = await onStart({ sessionId, nodeIds, action })
      if (result?.ok !== true) {
        setValidation({ reason: result?.error?.message ?? '暂时无法校验这组选项。' })
        return
      }
      const candidates = result.data?.candidates
      if (!Array.isArray(candidates)) {
        setValidation({ reason: '未收到可用的题目候选。' })
        return
      }
      const { blocked, unmappedNodeIds } = result.data
      setValidation({
        action, candidates,
        blocked: Array.isArray(blocked) ? blocked : [],
        unmappedNodeIds: Array.isArray(unmappedNodeIds) ? unmappedNodeIds : [],
      })
    } catch {
      setValidation({ reason: '暂时无法校验这组选项，请重试。' })
    } finally {
      setPending('')
    }
  }

  async function switchGraph() {
    setValidation(null)
    if (liveGraph) {
      setLiveGraph(null)
      setNodeIds([])
      return
    }

    setPending('读取实时图谱')
    try {
      const result = await onOpenLive({ sessionId, callId, graph: snapshot })
      const latest = result?.ok === true ? snapshotFrom(result.data?.graph) : null
      if (!latest) {
        setValidation({ reason: result?.error?.message ?? '暂时无法读取实时图谱。' })
        return
      }
      setLiveGraph(latest)
      setNodeIds([])
    } catch {
      setValidation({ reason: '暂时无法读取实时图谱，请重试。' })
    } finally {
      setPending('')
    }
  }

  const mayStart = Boolean(onStart && sessionId && graph.nodes.length)
  const controls = <>
    {mayStart && <div className="poplar-chat-actions">
      <span className="poplar-map-selection" aria-live="polite">{nodeIds.length === 0 ? '选择节点，开始学习' : '已选 ' + nodeIds.length + ' 个节点'}</span>
      <div className="poplar-map-action-group" role="group" aria-label="选择学习方式">
        <button type="button" className="poplar-action" disabled={Boolean(pending) || nodeIds.length === 0}
          onClick={() => verify('learn')}>学习</button>
        <button type="button" className="poplar-action" disabled={Boolean(pending) || nodeIds.length === 0}
          onClick={() => verify('review')}>复习</button>
      </div>
    </div>}
    {pending && <p role="status">正在{pending}…</p>}
    {validation?.reason && <p role="status">{validation.reason}</p>}
    {validation?.candidates && <>
      <CandidateChoices validation={validation} selectedNodes={selectedNodes} inputActions={inputActions} useInput={useInput} />
      <ValidationLimits blocked={validation.blocked} unmappedNodeIds={validation.unmappedNodeIds}
        selectedNodes={selectedNodes} />
    </>}
  </>
  return <>
    <div className="poplar-chat-view">
      <small>{liveGraph ? '最新图谱' : onOpenLive ? '当时快照' : '当前图谱'}</small>
      {onOpenLive && sessionId && <button type="button" className="poplar-action"
        disabled={Boolean(pending)} onClick={switchGraph}>
        {liveGraph ? '恢复当时快照' : '查看实时图谱'}
      </button>}
    </div>
    {graph.nodes.length === 0
      ? <p className="poplar-chat-notice">没有可显示的机制节点。</p>
      : <div className="poplar-chat-canvas">
        <Graph viewer key={liveGraph ? 'live' : 'snapshot'} graph={graph} domainNames={domainNames}
          primaryNodes={noPrimaryNodes} selectedNodeIds={nodeIds} onSelectNode={select} footer={controls} />
      </div>}
    {graph.nodes.length === 0 && controls}
  </>
}

function lastGraphResult(snapshot, turn) {
  const keys = snapshot.locations.getTurn(turn)
  for (let index = keys.length - 1; index >= 0; index--) {
    const node = snapshot.nodes.get(keys[index])
    if (node?.kind !== 'tool-call') continue
    const result = node.data.root
    if (result?.kind === 'tool-result' && result.name === toolName && !result.isError) return result
  }
  return null
}

function ChatGraphCard({ block, sessionId, options }) {
  const [expanded, setExpanded] = useState(false)
  const result = useMemo(() => expanded ? readToolResult(block) : null, [block, expanded])
  return <details className="poplar-panel poplar-chat-graph" onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary>白杨 · 知识图谱</summary>
    {result?.graph && <ChatGraphBody graph={result.graph} sessionId={sessionId} callId={block.callId} {...options} />}
    {result?.reason && <p role="status">{result.reason}</p>}
    {result?.raw && <details className="poplar-chat-raw">
      <summary>查看工具结果</summary>
      <pre>{result.raw}</pre>
    </details>}
  </details>
}

function ChatGraphTurnTail({ turn, sessionId, useChat, inputActions, useInput, options }) {
  const block = useChat((snapshot) => lastGraphResult(snapshot, turn.turn))
  return block ? <ChatGraphCard key={block.callId} block={block} sessionId={sessionId} options={{ ...options, inputActions, useInput }} /> : null
}

export function registerChatGraph(ctx, options) {
  ctx.effect(() => {
    const sheet = document.createElement('style')
    sheet.textContent = styles + '\n' + mapStyles
    document.head.append(sheet)
    return () => sheet.remove()
  }, '白杨对话图谱样式')
  ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register(
    { name: 'conversation.chat.turnTail', id: 'dsh-poplar.graph-card' },
    (props) => <ChatGraphTurnTail {...props} options={options} />,
  )), '白杨对话图谱卡片')
}
