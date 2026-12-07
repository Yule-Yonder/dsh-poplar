import React, { useEffect, useState } from 'react'

// 组件关闭或切换会话后仍保留未确认状态，避免重新打开即重复评分。
const uncertainSessions = new Set()

/** 四档评分，顺序即键盘 1-4。 */
const RATINGS = ['Again', '较难', '记得', '简单']

async function request(sessionId, path, options = {}) {
  const url = new URL(`study/api/review${path}`, document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  for (const [key, value] of Object.entries(options.params ?? {})) url.searchParams.set(key, value)
  const response = await fetch(url, {
    credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(35000),
    ...(options.body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : {}),
  })
  const result = await response.json()
  if (!response.ok || !result.ok) {
    const error = new Error(result.error?.message ?? '请求失败，请稍后重试。')
    error.code = result.error?.code
    throw error
  }
  return result.data
}

export function Review({ sessionId, onClose }) {
  const [queue, setQueue] = useState(null)
  const [answer, setAnswer] = useState(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [uncertain, setUncertain] = useState(() => uncertainSessions.has(sessionId))
  const [alive] = useState(() => ({ current: true }))
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [alive])

  async function refresh(message = '', confirmed = false) {
    if (uncertainSessions.has(sessionId) && !confirmed) return
    setPending(true)
    setError('')
    setAnswer(null)
    try {
      const data = await request(sessionId, '')
      if (alive.current) {
        if (confirmed) { uncertainSessions.delete(sessionId); setUncertain(false) }
        setRecovery(false); setQueue(data); setNotice(message)
      }
    } catch (err) {
      if (alive.current) { setQueue(null); setRecovery(err.code === 'SRS_RECOVERY_PENDING'); setError(`无法读取复习队列：${err.message}`); setNotice(message) }
    } finally { if (alive.current) setPending(false) }
  }

  useEffect(() => { if (!uncertainSessions.has(sessionId)) refresh() }, [sessionId])
  const card = queue?.cards?.[0]
  async function recover() {
    setPending(true); setError('')
    try {
      await request(sessionId, '/recover', { body: {} })
      if (alive.current) { uncertainSessions.delete(sessionId); setUncertain(false); await refresh('评分记录已核对。', true) }
    } catch (err) {
      if (alive.current) setError(`恢复未完成：${err.message}。请核对卡片记录后再操作。`)
    } finally { if (alive.current) setPending(false) }
  }
  async function reveal() {
    setPending(true); setError('')
    try {
      const result = await request(sessionId, '/answer', { params: { card_id: card.card_id, revision: card.revision } })
      if (alive.current) setAnswer(result.back)
    } catch (err) { if (alive.current) setError(`无法显示答案：${err.message}，请刷新队列。`) }
    finally { if (alive.current) setPending(false) }
  }
  async function grade(rating) {
    setPending(true); setError(''); setNotice('')
    uncertainSessions.add(sessionId)
    try {
      await request(sessionId, '/grade', { body: { card_id: card.card_id, revision: card.revision, rating } })
      uncertainSessions.delete(sessionId)
      if (alive.current) await refresh('评分已保存。')
    } catch (err) {
      if (alive.current) {
        setUncertain(true); setQueue(null); setAnswer(null)
        setError(`评分结果未确认：${err.message}。请先到 Obsidian 核对卡片记录，确认后再主动刷新。`)
        setPending(false)
      }
    }
  }
  // 键盘操作（Anki 惯例）：空格显示答案，1-4 评分。输入框聚焦时不抢键。
  useEffect(() => {
    const onKeyDown = (event) => {
      if (pending || !card) return
      const target = event.target
      if (target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === ' ' || event.code === 'Space') {
        if (answer === null) { event.preventDefault(); reveal() }
        return
      }
      if (answer !== null && /^[1-4]$/.test(event.key)) { event.preventDefault(); grade(RATINGS[Number(event.key) - 1]) }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })
  return <div className="poplar-review" aria-label="闪卡复习">
    <div className="poplar-review-header">
      <div className="poplar-review-heading"><span className="poplar-review-symbol" aria-hidden="true">✦</span><strong>闪卡复习</strong>{queue && <span className="poplar-review-count">待复习 {queue.cards.length} 张</span>}</div>
      <div className="poplar-review-header-actions">
        <button type="button" className="poplar-action" disabled={pending} onClick={() => refresh('', true)}>{uncertain ? '已核对，刷新队列' : '刷新'}</button>
        {onClose && <button type="button" className="poplar-action" onClick={onClose} aria-label="关闭闪卡复习">关闭</button>}
      </div>
    </div>
    {uncertain && !error && <p className="poplar-review-alert" role="alert">上次评分结果未确认，请先到 Obsidian 核对卡片记录，确认后再主动刷新。</p>}
    {notice && <p className="poplar-review-notice" role="status">{notice}</p>}
    {error && <p className="poplar-review-alert" role="alert">{error}</p>}
    {recovery && <button type="button" className="poplar-action" disabled={pending} onClick={recover}>恢复评分记录</button>}
    {pending && <p className="poplar-review-loading" role="status">正在处理…</p>}
    {queue && !card && <div className="poplar-review-empty">当前队列没有可复习的卡片。</div>}
    {card && <div className="poplar-review-card">
      <div className="poplar-review-face">
        <p className="poplar-review-label">回想一下</p><div className="poplar-review-text">{card.front}</div>
      </div>
      {answer === null ? <div className="poplar-review-reveal"><button type="button" className="poplar-action poplar-action-primary" disabled={pending} onClick={reveal}>显示答案</button></div> : <>
        <div className="poplar-review-face poplar-review-answer"><p className="poplar-review-label">参考答案</p><div className="poplar-review-text">{answer}</div></div>
        <div className="poplar-review-rating"><p className="poplar-review-label">回忆得怎么样？<small className="poplar-review-hotkeys">快捷键：空格显示答案 · 1-4 评分</small></p>
          <div className="poplar-actions poplar-review-ratings">{RATINGS.map((rating) => <button key={rating} type="button" className="poplar-action" disabled={pending} onClick={() => grade(rating)}>{rating === 'Again' ? '重来' : rating}</button>)}</div>
        </div>
      </>}
    </div>}
    <details className="poplar-review-help">
      <summary>卡片支持说明</summary>
      <p>支持单行单向、双向问答卡，以及独立段落中的单个简单高亮填空；其他格式请以复习队列提示为准。</p>
      {queue && <p>{queue.unavailable ? `${queue.unavailable} 张暂不可用；` : ''}识别但暂不支持的卡片：{queue.unsupported ?? 0} 张；未知格式未计入。</p>}
    </details>
  </div>
}
