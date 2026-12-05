import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ProgressView } from './progress.jsx'

export function DockProgress({ data, openGraph }) {
  const [expanded, setExpanded] = useState(false)
  const anchor = useRef(null)
  useEffect(() => {
    if (!expanded) return
    const closeOnEscape = (event) => { if (event.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [expanded])
  useEffect(() => {
    if (!expanded) return
    const root = anchor.current?.closest('[data-conversation-content][data-conversation-session]')
    if (!root) { setExpanded(false); return }
    const session = root.getAttribute('data-conversation-session')
    const check = () => {
      if (!root.isConnected || root.getAttribute('data-conversation-session') !== session || root.closest('[hidden], [aria-hidden="true"]') || !root.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) setExpanded(false)
    }
    const observer = new MutationObserver(check)
    for (let node = root; node; node = node.parentElement) observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'data-conversation-session'], childList: true })
    check()
    return () => observer.disconnect()
  }, [expanded])
  const { progress } = data
  const today = new Date(`${progress.today}T12:00:00`)
  const dates = Number.isNaN(today.getTime()) ? [] : Array.from({ length: 7 }, (_, i) => {
    const day = new Date(today)
    day.setDate(today.getDate() - i)
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
  })
  const recent = (progress.activity ?? []).filter((event) => dates.includes(event.day))
  const learningDays = new Set(recent.filter((event) => event.type === 'question.begin').map((event) => event.day)).size
  const reviewDays = new Set(recent.filter((event) => event.type === 'question.retest' || event.type === 'srs.grade').map((event) => event.day)).size
  return <section ref={anchor} className="poplar-dock-summary" aria-label="学习进度概览">
    <div className="poplar-dock-summary-line">
      <span className="poplar-dock-summary-label"><svg className="poplar-brand-tree" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V8m0 7c-4 0-7-2-7-6 4 0 7 2 7 6Zm0-4c0-4 3-7 7-7 0 4-3 7-7 7Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>白杨 <small>Poplar</small></span>
      <span className="poplar-dock-metric">核心进度 <strong>{progress.completion.passed}<i> / {progress.completion.core}</i></strong></span>
      <span className="poplar-dock-metric" title="学：开始题目的天数；复：白杨复测或闪卡评分天数，Obsidian 独立复习可能不显示">近 7 天 <strong>学 {dates.length ? learningDays : '—'} <i>·</i> 复 {dates.length ? reviewDays : '—'}</strong></span>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? '收起' : '学习详情'} <span aria-hidden="true">{expanded ? '⌄' : '↗'}</span></button>
    </div>
    {progress.activityIncomplete && <small>历史读取不完整，近 7 天数据仅供参考。</small>}
    {expanded && createPortal(<div className="poplar-controls poplar-detail-portal"><div className="poplar-dock-summary-detail" role="dialog" aria-label="学习详情"><div className="poplar-detail-heading"><strong>学习详情</strong><button type="button" aria-label="关闭学习详情" onClick={() => setExpanded(false)}>关闭 ✕</button></div><ProgressView data={data} openGraph={(question) => { setExpanded(false); openGraph(question) }} /></div></div>, document.body)}
  </section>
}
