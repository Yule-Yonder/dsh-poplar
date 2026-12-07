import React, { useEffect, useRef, useState } from 'react'

const ACTION_LABELS = { add: '新增', replace: '调整', remove: '撤销' }

export async function requestCoaching(sessionId, body, signal, source) {
  const url = new URL(source ? 'study/api/coaching/source' : 'study/api/coaching', document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  if (source) {
    url.searchParams.set('reviewId', source.reviewId)
    url.searchParams.set('evidenceId', source.evidenceId)
  }
  const response = await fetch(url, {
    credentials: 'same-origin', cache: 'no-store', signal: signal ?? AbortSignal.timeout(35_000),
    ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const result = await response.json()
  if (!response.ok || !result.ok) throw new Error(result.error?.message ?? '暂时无法读取复盘，请稍后重试。')
  return result.data
}

function dateRange(days) {
  return `${days[0]} 至 ${days.at(-1)}`
}

function Evidence({ evidence, sessionId, reviewId }) {
  const [original, setOriginal] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function loadOriginal() {
    setPending(true)
    setError('')
    try {
      setOriginal(await requestCoaching(sessionId, undefined, undefined, { reviewId, evidenceId: evidence.id }))
    } catch (err) { setError(err.message) }
    finally { setPending(false) }
  }

  return <details className="poplar-coaching-evidence">
    <summary>{evidence.day} · 查看对话片段</summary>
    {(original?.previousTutor ?? evidence.previousTutor) && <blockquote><strong>上一轮辅导</strong><p>{original?.previousTutor ?? evidence.previousTutor}</p></blockquote>}
    {original?.messages?.length ? original.messages.map(message => <blockquote key={`${message.role}:${message.seq}:${message.id}`}>
      <strong>{message.role === 'learner' ? '学员' : '辅导 AI'}</strong><p>{message.text}</p>
    </blockquote>) : <>
      <blockquote><strong>学员</strong><p>{original?.learner ?? evidence.learner}</p></blockquote>
      <blockquote><strong>辅导 AI</strong><p>{original?.tutor ?? evidence.tutor}</p></blockquote>
    </>}
    <small>来源编号 {evidence.id}</small>
    {original?.sessionId && <small>会话编号 {original.sessionId}</small>}
    {!original && <button className="poplar-action" type="button" disabled={pending} onClick={loadOriginal}>{pending ? '读取中…' : '查看完整原文'}</button>}
    {error && <p role="alert">{error}</p>}
  </details>
}

function Findings({ report, sessionId, reviewId }) {
  return <section className="poplar-coaching-section">
    <h3>本期观察</h3>
    <p>{report.summary}</p>
    {Number.isInteger(report.sampleCount) && <p className="poplar-coaching-muted">取样 {report.sampleCount} 段 · 覆盖 {report.evidenceDays?.length ?? 0} 个实际学习日</p>}
    {report.observations.map((observation, index) => <article className="poplar-coaching-finding" key={index}>
      <h4>{observation.finding}</h4>
      <p>{observation.advice}</p>
      {observation.evidence.map(evidence => <Evidence key={evidence.id} evidence={evidence} sessionId={sessionId} reviewId={reviewId} />)}
    </article>)}
  </section>
}

function RuleChange({ rule, currentRules }) {
  const target = currentRules.find(item => item.id === rule.targetId)
  return <span>
    <strong>{ACTION_LABELS[rule.action]} · {rule.scope}</strong>
    {target && <span className="poplar-coaching-muted">现行规则 · {target.instruction}</span>}
    {rule.instruction && <span>{rule.instruction}</span>}
    {rule.condition && <span className="poplar-coaching-muted">适用场景 · {rule.condition}</span>}
  </span>
}

function Draft({ review, currentRules, pending, onConfirm }) {
  const [selected, setSelected] = useState([])
  const [feedback, setFeedback] = useState('')
  const { rules } = review.report
  return <form className="poplar-coaching-section" onSubmit={event => {
    event.preventDefault()
    onConfirm({ action: 'confirm', reviewId: review.id, draftVersion: review.draftVersion, acceptedRuleIds: selected, feedback: feedback.trim() })
  }}>
    <h3>确认辅导方式</h3>
    <p>{rules.length ? '你可以在对话中先讨论草案，再勾选愿意长期采用的改动。' : '这份草案没有提出新的辅导规则。'}</p>
    {rules.map(rule => <label className="poplar-coaching-rule" key={rule.id}>
      <input type="checkbox" disabled={pending} checked={selected.includes(rule.id)} onChange={event => {
        setSelected(event.target.checked ? [...selected, rule.id] : selected.filter(id => id !== rule.id))
      }} />
      <RuleChange rule={rule} currentRules={currentRules} />
    </label>)}
    <label className="poplar-coaching-feedback">学员反馈（可选）<textarea maxLength={800} disabled={pending} value={feedback} onChange={event => setFeedback(event.target.value)} rows={3} /></label>
    <button className="poplar-action poplar-action-primary" type="submit" disabled={pending}>{selected.length ? `确认 ${selected.length} 项改动并完成` : '维持现有规则并完成'}</button>
  </form>
}

export function CoachingReview({ sessionId, requestedReviewId, sendingTask, onDiscuss }) {
  const [view, setView] = useState(null)
  const [reviewId, setReviewId] = useState(requestedReviewId)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    requestCoaching(sessionId, undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(35_000)]))
      .then(data => { if (!controller.signal.aborted) setView(data) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [sessionId, reload])

  async function mutate(body, message) {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const data = await requestCoaching(sessionId, body)
      if (!mounted.current) return false
      setView(data)
      setNotice(message)
      return true
    } catch (err) {
      if (mounted.current) setError(err.message)
      return false
    } finally { if (mounted.current) setPending(false) }
  }

  const review = view?.reviews.find(item => item.id === reviewId) ??
    view?.reviews.find(item => item.id === view.activeReviewId) ??
    view?.reviews.find(item => item.state !== 'done') ?? view?.reviews.at(-1)
  const active = Boolean(review && review.id === view.activeReviewId)

  return <div className="poplar-coaching">
    {error && <div className="poplar-coaching-error" role="alert"><p>{error}</p><button className="poplar-action" type="button" disabled={pending} onClick={() => setReload(value => value + 1)}>重新读取</button></div>}
    {notice && <p role="status">{notice}</p>}
    {!view && !error && <p role="status">正在读取复盘…</p>}
    {view && <>
      <section className="poplar-coaching-section poplar-coaching-recording" aria-label="会话对话记录">
        <div><h3>白杨对话留档{view.capture.paused ? '已暂停' : '已开启'}</h3><p>作用于当前学习会话，原文保存在本机。DSH 会话保存遵循其自身设置。</p></div>
        <button className="poplar-action" type="button" disabled={pending} onClick={() => mutate({ action: 'capture', paused: !view.capture.paused }, view.capture.paused ? '已恢复当前会话留档。' : '已暂停当前会话留档。')}>{view.capture.paused ? '恢复留档' : '暂停留档'}</button>
      </section>
      <section className="poplar-coaching-section">
        <div className="poplar-coaching-period"><h3>复盘周期</h3><button className="poplar-action" type="button" disabled={pending} onClick={() => setReload(value => value + 1)}>刷新复盘</button></div>
        {view.daysUntilReview > 0 && <p>距下次复盘还有 {view.daysUntilReview} 个实际学习日。</p>}
        {view.reviews.length > 0 && <label className="poplar-coaching-select"><span>查看本期或历史复盘</span>
          <select value={review?.id ?? ''} onChange={event => { setReviewId(event.target.value); setNotice(''); setError('') }}>
            {view.reviews.map(item => <option key={item.id} value={item.id}>{dateRange(item.days)} · {item.state === 'done' ? '已完成' : item.state === 'draft' ? '待确认' : '待复盘'}</option>)}
          </select>
        </label>}
        {review && <p>实际学习日 · {review.days.join('、')}</p>}
        {review && review.state !== 'done' && <>
          <p>复盘会使用当前辅导模型分析选取的片段。使用云端模型时，选取片段随请求发送。</p>
          <div className="poplar-coaching-actions">
            <button className="poplar-action poplar-action-primary" type="button" disabled={pending || sendingTask} onClick={() => onDiscuss(review)}>{review.report ? '继续讨论草案' : '在对话中开始复盘'}</button>
            {active && <button className="poplar-action" type="button" disabled={pending || sendingTask} onClick={() => mutate({ action: 'suspend', reviewId: review.id }, '已暂停本期讨论，可以继续日常学习。')}>暂停讨论</button>}
          </div>
          {review.state === 'draft' && !active && <p>在当前会话继续讨论后，可以查看并确认本期草案。</p>}
        </>}
      </section>
      {review?.report && (active || review.state === 'done') && <Findings key={review.id} report={review.report} sessionId={sessionId} reviewId={review.id} />}
      {review?.state === 'draft' && active && review.report && <Draft key={review.draftVersion} review={review} currentRules={view.rules} pending={pending} onConfirm={body => mutate(body, '复盘已完成，所选辅导规则已保存。')} />}
      {review?.state === 'done' && <section className="poplar-coaching-section"><h3>复盘结果</h3>
        <p>{review.decision?.acceptedRuleIds?.length ? `已采用 ${review.decision.acceptedRuleIds.length} 项辅导规则改动。` : '维持了当时的辅导规则。'}</p>
        {review.report?.rules.filter(rule => review.decision?.acceptedRuleIds?.includes(rule.id)).map(rule => <div className="poplar-coaching-rule" key={rule.id}><RuleChange rule={rule} currentRules={[]} /></div>)}
        {review.decision?.feedback && <p>学员反馈 · {review.decision.feedback}</p>}
      </section>}
      <section className="poplar-coaching-section"><h3>当前辅导规则</h3>
        {view.rules.length ? <ul>{view.rules.map(rule => <li key={rule.id}><strong>{rule.scope} · </strong>{rule.instruction}{rule.condition && <span className="poplar-coaching-muted">适用场景 · {rule.condition}</span>}</li>)}</ul> : <p>暂无额外的辅导规则。</p>}
      </section>
    </>}
  </div>
}
