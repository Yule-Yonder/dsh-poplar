import { SideProgress } from './side-progress.jsx'
import { Exploration } from './exploration.jsx'
import dockProgressStyles from './dock-progress.css'
import quickActionsStyles from './quick-actions.css'
import { QuickActions } from './quick-actions.jsx'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { forceCollide, forceLink, forceSimulation, forceX, forceY } from 'd3-force'
import { currentTask, nodesForQuestion, ProgressView } from './progress.jsx'
import { ChatGraphBody, registerChatGraph } from './chat-graph.jsx'
import { Review } from './review.jsx'
import { CoachingReview, requestCoaching } from './coaching-review.jsx'
import { NextTasks } from './next-tasks.jsx'
import { registerVerdict } from './verdict.jsx'
import { Mastery } from './mastery.jsx'
import { Calendar } from './calendar.jsx'
import { Notebook } from './notebook.jsx'
import { PoplarModal } from './poplar-modal.jsx'
import styles from './graph.css'
import reviewDesign from './review-design.css'
import dockDesign from './dock-design.css'
import masteryStyles from './mastery.css'
import calendarStyles from './calendar.css'
import studyRecordStyles from './study-record.css'
import notebookStyles from './notebook.css'
import poplarModalStyles from './poplar-modal.css'
import coachingReviewStyles from './coaching-review.css'

function ToolIcon({ type }) {
  return <svg className="poplar-tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type === 'graph' ? <><circle cx="6" cy="6" r="2" /><circle cx="18" cy="7" r="2" /><circle cx="12" cy="18" r="2" /><path d="m8 6 8 1M7 8l4 8m6-7-4 7" /></> : type === 'calendar' ? <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 9.5h16M8 3v4M16 3v4" /><circle cx="9" cy="14.5" r="1.2" fill="currentColor" stroke="none" /><circle cx="13" cy="14.5" r="1.2" fill="currentColor" stroke="none" /></> : type === 'notebook' ? <><rect x="5.5" y="3.5" width="13" height="17" rx="2" /><path d="M9 3.5v17M12.5 8h4M12.5 11.5h4M12.5 15h2.5" /></> : type === 'pause' ? <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M10 9v6M14 9v6" /></> : <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>}
  </svg>
}

const progressId = 'dsh-poplar.progress'
const graphId = 'dsh-poplar.graph'
const masteryId = 'dsh-poplar.mastery'
const states = { '已通过': 'mastered', '已学': 'learned', '待学': 'waiting', '需重学': 'review' }
const relations = {
  '因果': { dash: [], color: '#5c9d74' },
  '对比': { dash: [5, 4], color: '#7794bd' },
  '换条件': { dash: [2, 5], color: '#b29650' },
  '项目落点': { dash: [8, 4, 2, 4], color: '#a184b7' },
  '同一思想': { dash: [10, 4], color: '#729b9d' },
}

async function read(kind, sessionId, signal) {
  const url = new URL(`study/api/${kind}`, document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal })
  const result = await response.json()
  if (!response.ok || !result.ok) {
    const error = new Error(result.error?.message ?? '读取学习数据失败')
    error.studySession = result.studySession === true
    error.code = result.error?.code
    throw error
  }
  return result.data
}

function useStudy(sessionId) {
  const [view, setView] = useState({ sessionId })
  useEffect(() => {
    if (!sessionId) return undefined
    let active = true
    let timer
    let controller
    let rev

    async function refresh() {
      controller = new AbortController()
      const deadline = setTimeout(() => controller.abort(), 35_000)
      try {
        const latest = await read('rev', sessionId, controller.signal)
        if (rev !== latest.rev) {
          const data = await read('state', sessionId, controller.signal)
          rev = data.rev
          if (active) setView({ sessionId, data })
        } else if (active) {
          setView((previous) => previous.error ? { ...previous, error: undefined } : previous)
        }
      } catch (error) {
        if (active) {
          const message = controller.signal.aborted ? '等待学习数据超时' : error.message
          setView((previous) => ({ sessionId, data: previous.sessionId === sessionId && error.code !== 'STUDY_SESSION' ? previous.data : undefined, studySession: error.code !== 'STUDY_SESSION' && (error.studySession || (previous.sessionId === sessionId && !!previous.data)), error: message }))
        }
      } finally {
        clearTimeout(deadline)
        if (active) timer = setTimeout(refresh, 2_000)
      }
    }

    refresh()
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
    }
  }, [sessionId])
  return view.sessionId === sessionId ? view : {}
}

function Empty({ message }) {
  return <div className="poplar-empty">
    <span className="poplar-rings" aria-hidden="true" />
    <strong>先扎根，后成林</strong>
    <p>{message}</p>
  </div>
}

function domainTone(domain) {
  if (/^[1-5]$/.test(domain)) return domain
  if (domain === 'MySQL') return '2'
  let hash = 0
  for (const character of domain) hash = (hash * 31 + character.codePointAt(0)) % 5
  return hash + 1
}

function layout(graph, width) {
  const columns = Math.max(1, Math.floor(width / 135))
  const rowHeight = 104
  const singleNode = graph.nodes.length === 1
  const height = singleNode ? 112 : Math.max(142, Math.ceil(graph.nodes.length / columns) * rowHeight + 38)
  const nodeWidth = Math.min(144, width / columns - 22)
  const nodes = graph.nodes.map((node, index) => {
    const row = Math.floor(index / columns)
    const inRow = Math.min(columns, graph.nodes.length - row * columns)
    return { ...node, x: width * (index % columns + 0.5) / inRow, y: singleNode ? height / 2 : 65 + row * rowHeight }
  })
  const ids = new Set(nodes.map((node) => node.id))
  const edges = graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to))
    .map((edge) => ({ ...edge, source: edge.from, target: edge.to }))
  forceSimulation(nodes)
    .force('x', forceX((node) => node.x).strength(0.5))
    .force('y', forceY((node) => node.y).strength(0.7))
    .force('spacing', forceCollide(Math.min(55, nodeWidth / 2)).iterations(2))
    .force('links', forceLink(edges).id((node) => node.id).distance(126).strength(0.13))
    .stop().tick(150)
  for (const node of nodes) {
    node.x = Math.max(nodeWidth / 2 + 7, Math.min(width - nodeWidth / 2 - 7, node.x))
    node.y = Math.max(30, Math.min(height - 30, node.y))
  }
  return { height, nodes, edges, nodeWidth }
}

function Branches({ graph, width, selected }) {
  const canvas = useRef(null)
  useEffect(() => {
    const drawing = canvas.current.getContext('2d')
    if (!drawing) return
    const density = window.devicePixelRatio || 1
    canvas.current.width = width * density
    canvas.current.height = graph.height * density
    drawing.scale(density, density)
    for (const { source, target, type } of graph.edges) {
      const relation = relations[type] ?? relations['因果']
      const focused = source.id === selected || target.id === selected
      drawing.strokeStyle = relation.color
      drawing.lineWidth = focused ? 2.5 : 1.6
      drawing.globalAlpha = selected && !focused ? 0.34 : 0.9
      drawing.setLineDash(relation.dash)
      const mid = (source.y + target.y) / 2
      drawing.beginPath()
      drawing.moveTo(source.x, source.y)
      drawing.bezierCurveTo(source.x, mid, target.x, mid, target.x, target.y)
      drawing.stroke()
    }
  }, [graph, width, selected])
  return <canvas ref={canvas} className="poplar-branches" aria-hidden="true" />
}

function GraphViewport({ children, footer }) {
  const [zoom, setZoom] = useState(100)
  return <div className="poplar-viewer poplar-panel">
    <div className="poplar-viewer-toolbar" role="group" aria-label="图谱显示控制">
      <button type="button" className="poplar-action" aria-label="缩小" disabled={zoom <= 60} onClick={() => setZoom((value) => Math.max(60, value - 20))}>−</button>
      <button type="button" className="poplar-action" aria-label="重置缩放" onClick={() => setZoom(100)}>{zoom}%</button>
      <button type="button" className="poplar-action" aria-label="放大" disabled={zoom >= 200} onClick={() => setZoom((value) => Math.min(200, value + 20))}>＋</button>
    </div>
    <div className="poplar-viewer-scroll"><div className="poplar-viewer-content" style={{ zoom: `${zoom}%` }}>{children}</div></div>
    {footer && <div className="poplar-viewer-footer">{footer}</div>}
  </div>
}

function Knowledge({ viewer, footer, ...props }) {
  return viewer ? <GraphViewport footer={footer}><KnowledgeContent {...props} /></GraphViewport> : <KnowledgeContent {...props} />
}

function KnowledgeContent({ graph, domainNames, primaryNodes, selectedNodeIds, onSelectNode }) {
  const frame = useRef(null)
  const [width, setWidth] = useState(280)
  const [selection, select] = useState(() => primaryNodes[0] ?? null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(170, Math.floor(entry.contentRect.width))))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])
  const placed = useMemo(() => layout(graph, width), [graph, width])
  const names = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node.name])), [graph])
  const detail = graph.nodes.find((node) => node.id === selection)
  const gaps = graph.gaps.filter((gap) => gap.node === selection)
  const edges = graph.edges.filter((edge) => edge.from === selection || edge.to === selection)
  return <>
    <div className="poplar-chart" ref={frame} style={{ height: placed.height }}>
      <Branches graph={placed} width={width} selected={selection} />
      {placed.nodes.map((node) => <button
        type="button" key={node.id} className="poplar-node"
        data-state={states[node.status]} data-domain={domainTone(node.domain)}
        data-primary={primaryNodes.includes(node.id) || undefined}
        aria-pressed={selectedNodeIds ? selectedNodeIds.includes(node.id) : node.id === selection} title={`${node.name} · ${node.status}`}
        onClick={() => {
          select(node.id === selection ? null : node.id)
          onSelectNode?.(node.id)
        }}
        style={{ left: node.x, top: node.y, width: placed.nodeWidth }}>
        <span>{node.name}</span><small>{node.status}{graph.failed.includes(node.id) ? ' · 待补全' : ''}</small>
      </button>)}
    </div>
    <div className="poplar-legend" aria-label="图谱统计">{graph.nodes.length} 个机制 <span aria-hidden="true">·</span> {graph.edges.length} 条关系
      {Object.entries(relations).filter(([name]) => graph.edges.some((edge) => edge.type === name)).map(([name, style]) =>
        <span className="poplar-key" key={name}><i style={{ background: style.color }} />{name}</span>)}
    </div>
    {detail && <article className="poplar-detail">
      <div className="poplar-row"><strong>{detail.name}</strong><small>{domainNames[detail.domain] ?? detail.domain}</small></div>
      {detail.summary && <p>{detail.summary}</p>}
      {gaps.length > 0 && <ul className="poplar-gaps">{gaps.map((gap, index) => <li key={index}>{gap.missing?.join('、')}</li>)}</ul>}
      {edges.length > 0 && <ul className="poplar-relations">{edges.map((edge, index) => {
        const outgoing = edge.from === detail.id
        const other = outgoing ? edge.to : edge.from
        return <li key={index}>
          <span>{outgoing ? '→' : '←'} {edge.type}</span>
          <button className="poplar-link" type="button" onClick={() => select(other)}>{names.get(other) ?? other}</button>
          {edge.note && <p>{edge.note}</p>}
        </li>
      })}</ul>}
    </article>}
  </>
}

function Curriculum({ map, summary }) {
  const nodeNames = new Map(Object.values(map.sections).flatMap((section) => section.nodes.map((node) => [node.id, node.name])))
  if (Object.keys(map.sections).length === 0 && map.domains.length === 0) {
    return <Empty message="学科地图还没有初始化。" />
  }
  return <div className="poplar-curriculum">{summary.domains.map((domain) => <section key={domain.id}>
    <h3>{domain.name}</h3>
    {domain.sections.map((section) => {
      const dependencies = map.sections[section.id]?.dependencies ?? []
      const label = <>{section.name}<small>{section.status}</small></>
      return dependencies.length > 0 ? <details key={section.id}>
        <summary>{label}</summary>
        <ul>{dependencies.map((edge) => <li key={`${edge.prerequisite}:${edge.node}`}>
          {nodeNames.get(edge.prerequisite) ?? edge.prerequisite} → {nodeNames.get(edge.node) ?? edge.node}
        </li>)}</ul>
      </details> : <div key={section.id} className="poplar-row poplar-map-section">{label}</div>
    })}
  </section>)}</div>
}

function Panel({ title, sessionId, view, headerAction, children }) {
  const { data, error } = view
  return <section className="poplar-panel" aria-label={`白杨${title}`}>
    <header className="poplar-header">
      <span className="poplar-rings" aria-hidden="true" /><h2>白杨 · {title}</h2>{headerAction}
    </header>
    {error && <p className="poplar-notice" role="status">{error}{data ? '，当前显示上次读取的数据。' : ''}</p>}
    {!sessionId && <Empty message={`请从学习库会话打开${title}。`} />}
    {sessionId && !data && !error && <p className="poplar-notice" role="status">正在读取{title}…</p>}
    {data && children}
  </section>
}

function ProgressPanel({ sessionId, useTabInfo, hideTab }) {
  const { tab } = useTabInfo()
  const view = useStudy(sessionId)
  return <Panel title="进度" sessionId={sessionId} view={view}>
    {view.data && <ProgressView data={view.data}
      openGraph={(question) => tab.actions.openTab(graphId, { params: { poplarQuestion: question } })}
      returnToChat={() => hideTab(tab.id)} />}
  </Panel>
}

function MasteryPanel({ sessionId }) {
  const view = useStudy(sessionId)
  return <Panel title="掌握度" sessionId={sessionId} view={view}>
    {view.data && <Mastery key={sessionId} sessionId={sessionId} revision={view.data.rev} read={read} />}
  </Panel>
}

function GraphContent({ data, question, initialLayer = 'knowledge' }) {
  const [layer, setLayer] = useState(initialLayer)
  const [showAll, setShowAll] = useState(false)
  const primaryNodes = useMemo(() => nodesForQuestion(data.graph, question), [data.graph, question])
  const graph = useMemo(() => {
    if (showAll || primaryNodes.length === 0) return data.graph
    const ids = new Set(primaryNodes)
    for (const { from, to } of data.graph.edges) {
      if (primaryNodes.includes(from)) ids.add(to)
      if (primaryNodes.includes(to)) ids.add(from)
    }
    return {
      ...data.graph,
      nodes: data.graph.nodes.filter((node) => ids.has(node.id)),
      edges: data.graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)),
    }
  }, [data.graph, primaryNodes, showAll])
  const domainNames = Object.fromEntries(data.mapSummary.domains.map((item) => [item.id, item.name]))
  return <GraphViewport>
    <div className="poplar-switch" role="group" aria-label="图谱层">
      <button type="button" aria-pressed={layer === 'knowledge'} onClick={() => setLayer('knowledge')}>知识图谱</button>
      <button type="button" aria-pressed={layer === 'curriculum'} onClick={() => setLayer('curriculum')}>学科地图</button>
    </div>
    {layer === 'knowledge' && primaryNodes.length > 0 && <div className="poplar-topic poplar-row">
      <small>{showAll ? '全部机制' : `与 ${question} 相关`}</small>
      <button type="button" className="poplar-text-action" onClick={() => setShowAll(!showAll)}>{showAll ? '当前题相关' : '查看全图'}</button>
    </div>}
    {layer === 'knowledge' && (graph.nodes.length > 0
      ? <Knowledge key={String(showAll)} graph={graph} domainNames={domainNames} primaryNodes={showAll ? [] : primaryNodes} />
      : <Empty message="记录机制节点后，知识图谱会在这里显示。" />)}
    {layer === 'curriculum' && <Curriculum map={data.map} summary={data.mapSummary} />}
  </GraphViewport>
}

function GraphPanel({ sessionId, useTabInfo }) {
  const { tab } = useTabInfo()
  const view = useStudy(sessionId)
  const question = tab.navigation?.params?.poplarQuestion ?? (view.data && currentTask(view.data.progress)?.question)
  const back = <button type="button" className="poplar-text-action poplar-back" onClick={() => tab.actions.openTab(progressId)}>返回学习进度</button>
  return <Panel title="图谱" sessionId={sessionId} view={view} headerAction={view.data && back}>
    {view.data && <GraphContent key={`${question}:${tab.navigation?.revision ?? 0}`} data={view.data} question={question} />}
  </Panel>
}

async function checkSelection({ sessionId, nodeIds, action }) {
  const url = new URL('study/api/selection', document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  url.searchParams.set('action', action)
  for (const id of nodeIds) url.searchParams.append('node', id)
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(35000) })
  return response.json()
}

function StudyControls({ sessionId, inputActions, useInput, sessionBinding }) {
  const { data, error, studySession } = useStudy(sessionId)
  const [panel, setPanel] = useState(null)
  const [coachingId, setCoachingId] = useState(null)
  const [position, setPosition] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [sideVisible, setSideVisible] = useState(false)
  const [confirmed, setConfirmed] = useState(null)
  const [sendingTask, setSendingTask] = useState(false)
  const activeSession = useRef(sessionId)
  const sending = useRef(null)
  useEffect(() => {
    activeSession.current = sessionId
    return () => { activeSession.current = null }
  }, [sessionId])
  useEffect(() => { if (confirmed && data?.rev === confirmed.rev) setConfirmed(null) }, [data?.rev, confirmed])
  if (!sessionId || (!data && !studySession)) return null
  const progress = confirmed?.progress ?? data?.progress
  const task = progress?.active[0]
    ? { question: progress.active[0].question, mode: 'learn' }
    : progress?.queue.find((item) => item.kind === '进行中')
      ? { question: progress.queue.find((item) => item.kind === '进行中').question, mode: 'retest' }
      : null
  const graph = confirmed?.graph ?? data?.graph
  const dueCoaching = progress?.coaching?.reviews.find(item => item.state !== 'done')

  async function checkpoint(action, target, nextPoint) {
    setPending(true)
    setNotice('')
    try {
      const url = new URL('study/api/checkpoint', document.baseURI)
      url.searchParams.set('sessionId', sessionId)
      const response = await fetch(url, {
        method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(35000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, question_id: target.question, mode: target.mode, next_point: nextPoint }),
      })
      const result = await response.json()
      setNotice(result.ok ? (action === 'pause' ? '已暂存，可以选择其他题目。' : '已恢复，请按保存的位置继续。') : result.error?.message ?? '操作未完成。')
      if (result.ok) { setPanel(null); setPosition('') }
    } catch {
      setNotice('操作结果暂未确认，正在重新读取学习状态。')
    } finally {
      try { setConfirmed(await read('state', sessionId, AbortSignal.timeout(35000))) } catch { setNotice('暂时无法读取学习状态，请稍后检查。') }
      setPending(false)
    }
  }

  const togglePanel = (name) => setPanel((current) => (current === name ? null : name))
  const openCoaching = (reviewId) => { setNotice(''); setCoachingId(reviewId); setPanel('coaching') }
  async function sendTask(action) {
    if (sending.current?.sessionId === sessionId) return
    const session = sessionBinding(sessionId)?.session
    if (!session || session.getSnapshot().removed) {
      setNotice('当前会话暂不可用。')
      return
    }
    if (session.getSnapshot().running) {
      setNotice('请等当前回复结束后再开始这项待办。')
      return
    }
    const attempt = { sessionId }
    const signal = AbortSignal.timeout(35_000)
    sending.current = attempt
    setSendingTask(true)
    setNotice('')
    try {
      const activeReview = progress?.coaching?.activeReviewId
      let text
      if (action.kind === 'coaching') {
        const { review } = action
        const view = await requestCoaching(sessionId, { action: 'start', reviewId: review.id }, signal)
        const draft = view.reviews.find(item => item.id === review.id)?.state === 'draft'
        text = draft ? '【白杨学习方式复盘】请继续和我讨论这期复盘草案。' : '【白杨学习方式复盘】请根据本期学习对话开始复盘。'
      } else {
        if (activeReview) await requestCoaching(sessionId, { action: 'suspend', reviewId: activeReview }, signal)
        text = action.kind === 'resume'
          ? `请通过白杨恢复暂存的${action.mode === 'retest' ? '复测' : '学习'} ${action.question}，从保存的位置继续。`
          : `复测 ${action.question}`
      }
      if (activeSession.current !== sessionId) return
      if (sessionBinding(sessionId)?.session !== session || session.getSnapshot().removed) {
        throw new Error('当前会话已重新连接，请再点一次待办。')
      }
      if (session.getSnapshot().running) {
        throw new Error('当前会话已开始回复，请等回复结束后再操作。')
      }
      const result = await session.prompt([{ type: 'text', text }], 'queue', signal)
      if (!result.ok) throw new Error(result.error?.message ?? 'DSH 暂未接收这项待办指令。')
      if (activeSession.current !== sessionId) return
      setPanel(null)
      setNotice('待办指令已发送到当前会话。')
    } catch (err) {
      if (activeSession.current !== sessionId) return
      setNotice(signal.aborted ? '本次发送结果未确认，请先查看当前对话。' : err.message)
    } finally {
      if (sending.current === attempt) {
        sending.current = null
        if (activeSession.current === sessionId) setSendingTask(false)
      }
    }
  }
  const taskActions = { onSendTask: sendTask, onCoaching: openCoaching, pending: pending || sendingTask }
  const toolButtons = <div className="poplar-dock-tools" aria-label="学习工具">
    <button className="poplar-dock-tool poplar-dock-tool-primary" type="button" aria-expanded={panel === 'explore'} onClick={() => togglePanel('explore')}><ToolIcon type="review" />追加学习知识</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'graph'} onClick={() => togglePanel('graph')}><ToolIcon type="graph" />打开图谱</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'review'} onClick={() => togglePanel('review')}><ToolIcon type="review" />{panel === 'review' ? '收起闪卡' : '复习闪卡'}</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'curriculum'} onClick={() => togglePanel('curriculum')}><ToolIcon type="graph" />学科地图</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'question'} disabled={!task || task.mode !== 'learn' || !graph || nodesForQuestion(graph, task.question).length === 0} title={!task ? '开始学习后可查看本题图谱' : task.mode === 'retest' ? '复测期间暂不展示本题图谱' : !graph ? '图谱数据加载中，稍后再试' : nodesForQuestion(graph, task.question).length === 0 ? '本题暂无关联知识节点' : '查看当前题关联知识节点'} onClick={() => togglePanel('question')}><ToolIcon type="graph" />本题图谱</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'calendar'} onClick={() => togglePanel('calendar')}><ToolIcon type="calendar" />学习日历</button>
    <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'notebook'} onClick={() => togglePanel('notebook')}><ToolIcon type="notebook" />笔记本</button>
    {progress?.coaching && <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'coaching'} onClick={() => openCoaching(null)}><ToolIcon type="review" />学习方式复盘</button>}
    {progress && !sideVisible && <button className="poplar-dock-tool" type="button" aria-expanded={panel === 'tasks'} onClick={() => togglePanel('tasks')}><ToolIcon type="notebook" />学习待办</button>}
  </div>
  const quickActions = progress && <QuickActions progress={progress} inputActions={inputActions} useInput={useInput} />
  const panelMeta = {
    graph: { size: 'large', icon: <ToolIcon type="graph" />, title: '知识图谱', subtitle: '选择知识节点，继续学习或复习' },
    curriculum: { size: 'large', icon: <ToolIcon type="graph" />, title: '学科地图', subtitle: '按学科领域浏览机制全景' },
    question: { size: 'large', icon: <ToolIcon type="graph" />, title: '本题图谱', subtitle: task ? `${task.question} 关联机制` : '当前题关联机制' },
    review: { size: 'medium', icon: <ToolIcon type="review" />, title: '复习闪卡', subtitle: '按 Obsidian 四档评分，结果不确定先在 Obsidian 核对' },
    calendar: { size: 'large', icon: <ToolIcon type="calendar" />, title: '学习日历', subtitle: '哪天学了、学了什么，一眼看清' },
    notebook: { size: 'large', icon: <ToolIcon type="notebook" />, title: '笔记本', subtitle: '按题回看：我的回答、问题拆解、批改' },
    explore: { size: 'medium', icon: <ToolIcon type="review" />, title: '追加学习知识', subtitle: '探索新机制、录入新题与新领域' },
    coaching: { size: 'medium', icon: <ToolIcon type="review" />, title: '学习方式复盘', subtitle: '对照学习对话，调整答题方式和辅导策略' },
    tasks: { size: 'medium', icon: <ToolIcon type="notebook" />, title: '学习待办' },
    pause: { size: 'small', icon: <ToolIcon type="pause" />, title: '暂存进度', subtitle: task ? `${task.question} · 下次从哪里继续` : '记录下次继续的位置' },
  }
  const meta = panel ? panelMeta[panel] : null
  return <section className="poplar-controls" aria-label="白杨学习操作">
    {progress && data && <SideProgress key={sessionId} sessionId={sessionId} progress={progress} projectInfo={{ author: 'yangyang', github: 'https://github.com/Yule-Yonder/dsh-poplar' }} {...taskActions} tools={toolButtons} quickActions={quickActions} onVisibilityChange={setSideVisible} />}
    <div className="poplar-controls-bar">
      {!sideVisible && dueCoaching && <button className="poplar-dock-tool poplar-dock-tool-primary poplar-coaching-due" type="button" onClick={() => openCoaching(dueCoaching.id)}>{dueCoaching.state === 'draft' ? '复盘草案待确认' : '有一期学习方式复盘待办'}</button>}
      {!sideVisible && toolButtons}
      {!sideVisible && quickActions}
      {task && <div className="poplar-dock-task">
        <span className="poplar-dock-task-label">{task.mode === 'learn' ? '学习中' : '复测中'} <strong>{task.question}</strong></span>
        <button className="poplar-dock-task-action" type="button" disabled={pending} aria-expanded={panel === 'pause'} onClick={() => togglePanel('pause')}>暂存 {task.question}</button>
      </div>}
    </div>
    {notice && !panel && <p role="status">{notice}</p>}
    {error && <p role="status">{error}</p>}
    {panel && meta && <PoplarModal size={meta.size} icon={meta.icon} title={meta.title} subtitle={meta.subtitle} labelledBy="poplar-panel-title" onClose={() => { setPanel(null); setPosition('') }}>
      {notice && <p role="status">{notice}</p>}
      {(panel === 'graph' || panel === 'curriculum' || panel === 'question') && graph && <div className="poplar-modal-graph">
        {panel === 'graph' && <ChatGraphBody graph={graph} sessionId={sessionId} Graph={Knowledge} onStart={checkSelection} inputActions={inputActions} useInput={useInput} />}
        {panel === 'curriculum' && <GraphContent key="curriculum" data={{ ...data, graph }} question={null} initialLayer="curriculum" />}
        {panel === 'question' && (task?.mode === 'learn' && nodesForQuestion(graph, task.question).length > 0
          ? <GraphContent key={`question:${task.question}`} data={{ ...data, graph }} question={task.question} initialLayer="knowledge" />
          : <Empty message="当前没有可展示的学习题目图谱。" />)}
      </div>}
      {panel === 'review' && <Review key={sessionId} sessionId={sessionId} onClose={() => setPanel(null)} />}
      {panel === 'calendar' && <Calendar key={sessionId} sessionId={sessionId} revision={data?.rev} read={read} />}
      {panel === 'notebook' && <Notebook key={sessionId} sessionId={sessionId} revision={data?.rev} />}
      {panel === 'explore' && <Exploration key={sessionId} sessionId={sessionId} core={progress?.completion?.core ?? 0} onClose={() => setPanel(null)} />}
      {panel === 'tasks' && progress && <NextTasks progress={progress} {...taskActions} />}
      {panel === 'coaching' && <CoachingReview key={`${sessionId}:${coachingId ?? ''}`} sessionId={sessionId} requestedReviewId={coachingId}
        sendingTask={sendingTask} onDiscuss={(review) => sendTask({ kind: 'coaching', review })} />}
    </PoplarModal>}
    {panel === 'pause' && task && <PoplarModal size="small" icon={<ToolIcon type="pause" />} title="暂存进度" subtitle={`${task.question} · 确认暂存`} labelledBy="poplar-panel-title-footer" onClose={() => { setPanel(null); setPosition('') }} footer={<>
      <button className="poplar-action" type="button" onClick={() => { setPanel(null); setPosition('') }}>取消</button>
      <button className="poplar-action poplar-action-primary" type="button" disabled={pending || !position.trim()} onClick={() => checkpoint('pause', task, position.trim())}>确认暂存</button>
    </>}>
      <form onSubmit={(event) => { event.preventDefault(); checkpoint('pause', task, position.trim()) }}>
        <label>下次从哪里继续？<input value={position} onChange={(event) => setPosition(event.target.value)} maxLength={300} placeholder="例：追问链第 3 问 · 记录头位段" required /></label>
      </form>
    </PoplarModal>}
  </section>
}

export const inject = ['slots', 'sidebarRightTabs', 'sidebarRight', 'sessions']

export function apply(ctx) {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = `${styles}\n${dockDesign}\n${reviewDesign}\n${masteryStyles}\n${dockProgressStyles}\n${quickActionsStyles}\n${calendarStyles}\n${studyRecordStyles}\n${notebookStyles}\n${poplarModalStyles}\n${coachingReviewStyles}`
    document.head.append(style)
    return () => style.remove()
  }, '白杨图谱样式')
  registerChatGraph(ctx, {
    Graph: Knowledge,
    onOpenLive: async ({ sessionId }) => {
      try {
        return { ok: true, data: await read('state', sessionId, AbortSignal.timeout(35000)) }
      } catch (error) {
        return { ok: false, error: { message: error.message } }
      }
    },
    onStart: checkSelection,
  })
  registerVerdict(ctx)
  const sessionBinding = (id) => ctx.sessions.binding(id)
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
    { name: 'conversation.input.dock', id: 'dsh-poplar.controls', order: 25 },
    (props) => <StudyControls key={props.sessionId} {...props} sessionBinding={sessionBinding} />,
  )), '白杨学习操作')
  const tabs = [
    { id: progressId, order: 29, title: '进度', render: (props) => <ProgressPanel {...props} hideTab={(id) => ctx.sidebarRight.hide(id)} /> },
    { id: graphId, order: 30, title: '图谱', render: GraphPanel },
    { id: masteryId, order: 31, title: '掌握度', render: MasteryPanel },
  ]
  for (const { id, order, title, render } of tabs) {
    ctx.effect(() => ctx.sidebarRightTabs.register({
      id, kind: id, title: () => title, guide: [{ id, order, title: () => title }],
    }), `白杨${title}入口`)
    ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
      { name: 'sidebar.right.pane.tab', key: id }, render,
    )), `白杨${title}面板`)
  }
}
