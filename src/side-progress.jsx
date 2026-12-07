import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { measureGutters } from './gutters.js'
import { NextTasks } from './next-tasks.jsx'
import { treeGrowthStage, treeGrowthNext } from './tree-growth.js'

/** 今日有效学习时长的估算口径：
 *  相邻学习事件间隔 ≤10 分钟算同一段；段时长 = 首尾跨度 + 2 分钟进入底数；
 *  段质量 = 段内判定均分（正确 1.0 / 部分正确 0.8 / 错误 0.6，无判定 0.85）；
 *  有效时长 = Σ(段时长 × 段质量)。纯按问答活动估算——界面开着但没问答的时间不计入。 */
const STUDY_GAP_MS = 10 * 60 * 1000
const STUDY_ENTRY_MINUTES = 2
const VERDICT_QUALITY = { '正确': 1.0, '部分正确': 0.8, '错误': 0.6 }
const STUDY_DEFAULT_QUALITY = 0.85

/** 校准系数：时间差法对「思考、翻笔记、走神再回来」这类不出事件的时段估不出来，
 *  基线估出来偏短；2026-12-06 学员反馈估算偏保守，整体 ×2 校准。 */
const STUDY_CALIBRATION = 2

export function estimateStudyMinutes(events, day) {
  const times = (events ?? [])
    .filter((event) => event.day === day && event.at)
    .map((event) => ({ at: Date.parse(event.at), verdict: event.verdict }))
    .sort((a, b) => a.at - b.at)
  if (!times.length) return 0
  const segments = []
  let start = times[0].at
  let last = times[0].at
  let verdicts = []
  const settle = () => {
    const rawMinutes = ((last - start) / 60000) + STUDY_ENTRY_MINUTES
    const quality = verdicts.length ? verdicts.reduce((sum, value) => sum + value, 0) / verdicts.length : STUDY_DEFAULT_QUALITY
    segments.push(rawMinutes * quality)
  }
  for (const item of times) {
    if (item.at - last > STUDY_GAP_MS) { settle(); start = item.at; verdicts = [] }
    if (item.verdict in VERDICT_QUALITY) verdicts.push(VERDICT_QUALITY[item.verdict])
    last = item.at
  }
  settle()
  return Math.round(segments.reduce((sum, value) => sum + value, 0) * STUDY_CALIBRATION)
}

function formatStudyMinutes(minutes) {
  if (minutes <= 0) return '还没开始'
  if (minutes < 60) return `≈${minutes} 分钟`
  return `≈${(minutes / 60).toFixed(1)} 小时`
}

export function SideProgress({ sessionId, progress, projectInfo = {}, onSendTask, onCoaching, pending, tools, quickActions, onVisibilityChange }) {
  const anchor = useRef(null)
  const [position, setPosition] = useState(null)
  const [copyNotice, setCopyNotice] = useState('')
  const [version, setVersion] = useState('')
  const [updateState, setUpdateState] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const url = new URL('study/api/version', document.baseURI)
    url.searchParams.set('sessionId', sessionId)
    fetch(url, { credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) }).then(r => r.json()).then(r => { if (r.ok) setVersion(r.data.version) }).catch(() => {})
    return () => controller.abort()
  }, [sessionId])
  async function checkUpdate() {
    setUpdateState('检查中…')
    try {
      const url = new URL('study/api/update', document.baseURI)
      url.searchParams.set('sessionId', sessionId)
      const result = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000) }).then(r => r.json())
      const data = result.data
      setUpdateState(!result.ok ? '检查失败，请稍后重试' : data.status === 'available' ? `发现新版本 V${data.latest}` : data.status === 'current' ? `已是最新版本（V${data.latest}）` : data.message)
    } catch { setUpdateState('检查失败，请检查网络后重试') }
  }
  useEffect(() => { onVisibilityChange?.(Boolean(position)); return () => onVisibilityChange?.(false) }, [Boolean(position), onVisibilityChange])
  useEffect(() => {
    const root = anchor.current?.closest('[data-conversation-content][data-conversation-session]')
    if (!root || root.getAttribute('data-conversation-session') !== sessionId) return
    let observer, pending = 0
    const update = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => {
        if (!root.isConnected || root.closest('[hidden], [aria-hidden="true"]') || !root.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) { setPosition(null); return }
        const frame = root.querySelector('[data-conversation-scroll]')
        const flow = root.querySelector('[data-chat-flow]')
        const seat = root.querySelector('[data-composer-seat]')
        setPosition(frame && flow && seat ? measureGutters(frame.getBoundingClientRect(), flow.getBoundingClientRect(), seat.getBoundingClientRect()) : null)
      })
    }
    observer = new ResizeObserver(update)
    observer.observe(root)
    for (const selector of ['[data-conversation-scroll]', '[data-chat-flow]', '[data-composer-seat]']) {
      const element = root.querySelector(selector)
      if (element) observer.observe(element)
    }
    const changes = new MutationObserver(update)
    changes.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] })
    for (let parent = root.parentElement; parent; parent = parent.parentElement) changes.observe(parent, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'] })
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    update()
    return () => { cancelAnimationFrame(pending); observer.disconnect(); changes.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [sessionId])
  const domains = progress.domains ?? []
  const task = progress.active?.[0]
  useEffect(() => { setCopyNotice('') }, [task?.question])
  const dates = []
  const today = new Date(`${progress.today}T12:00:00`)
  if (!Number.isNaN(today.getTime())) for (let i = 6; i >= 0; i--) { const d = new Date(today); d.setDate(today.getDate()-i); dates.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`) }
  const passed = progress.completion.passed ?? 0
  const core = progress.completion.core ?? 0
  const percent = core ? Math.round(passed / core * 100) : 0
  const growthStage = treeGrowthStage(passed, core)
  const growthNext = treeGrowthNext(passed, core)
  async function copyContinue() {
    const command = `${task.relearning ? '继续重学' : '继续学习'} ${task.question}`
    try { await navigator.clipboard.writeText(command); setCopyNotice('已复制，请粘贴到对话中发送。') }
    catch { setCopyNotice(`请在对话中输入「${command}」。`) }
  }
  return <><span ref={anchor} hidden />{position && createPortal(<div className="poplar-gutters">
    <aside className={`poplar-gutter poplar-gutter-brand ${position.height < 390 ? "poplar-gutter-compact" : ""}`} style={{left:position.left, top:position.top, height:position.height, width:position.leftWidth}} aria-label="白杨学习">
      <div className="poplar-brand-heading"><span className="poplar-brand-symbol">✳</span><span>POPLAR <em>STUDY</em></span></div>
      <div className="poplar-brand-title"><small>一棵向上生长的树</small><h2>白杨<span> / 学习引擎</span></h2><p>让每一次思考<br />都成为向上的力量。</p></div>
      <svg className="poplar-tree-art" viewBox="0 0 160 150" role="img" aria-label={`白杨成长阶段 ${growthStage + 1}，核心题复测通过 ${passed} / ${core}`}>
        <ellipse cx="80" cy="139" rx="42" ry="5" fill="currentColor" opacity=".09" />
        <g key={growthStage} className="poplar-tree-growth" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2">
          <path d={growthStage === 0 ? 'M80 137V114' : 'M80 137V44'} />
          <path d={growthStage === 0 ? 'M80 125Q68 125 64 116 M80 121Q90 121 94 112' : 'M80 119Q55 117 48 96 M80 105Q105 103 112 80'} />
          {growthStage >= 2 && <path d="M80 88Q60 85 56 68 M80 75Q99 72 104 55" />}
          {growthStage >= 3 && <path d="M80 59Q67 54 68 39 M80 52Q92 46 91 30" />}
          <g fill="currentColor" stroke="none" opacity=".45">
            <ellipse cx={growthStage === 0 ? 64 : 46} cy={growthStage === 0 ? 114 : 92} rx="10" ry="5" transform={growthStage === 0 ? 'rotate(30 64 114)' : 'rotate(40 46 92)'} />
            <ellipse cx={growthStage === 0 ? 95 : 114} cy={growthStage === 0 ? 110 : 77} rx="10" ry="5" transform={growthStage === 0 ? 'rotate(-35 95 110)' : 'rotate(-40 114 77)'} />
            {growthStage >= 2 && <><ellipse cx="54" cy="64" rx="11" ry="6" transform="rotate(45 54 64)" /><ellipse cx="106" cy="52" rx="11" ry="6" transform="rotate(-45 106 52)" /></>}
            {growthStage >= 3 && <><ellipse cx="66" cy="35" rx="11" ry="6" transform="rotate(55 66 35)" /><ellipse cx="93" cy="27" rx="11" ry="6" transform="rotate(-55 93 27)" /></>}
            {growthStage >= 4 && <><ellipse cx="80" cy="27" rx="8" ry="15" /><ellipse cx="38" cy="75" rx="8" ry="5" /><ellipse cx="122" cy="61" rx="8" ry="5" /></>}
          </g>
        </g>
      </svg>
      <div className="poplar-growth-info"><span>成长档案 · 第 {growthStage + 1} 阶段</span><strong>{growthNext === null ? '成长数据暂不可用' : growthNext === 0 ? '已达到当前最高阶段' : `再通过 ${growthNext} 道核心题复测，进入下一阶段`}</strong></div>
      <div className="poplar-current"><div className="poplar-section-label"><span>正在学习</span><span className="poplar-live-dot" /></div><strong>{task ? `${task.question}${task.title ? ` · ${task.title}` : ''}` : '准备好开始了吗？'}</strong><p>{task ? `${task.since ? `${task.since} 开始 · ` : ''}已记录 ${task.verdicts ?? 0} 次判定` : '选择一个领域，开始今天的探索'}</p>{task && <><button type="button" className="poplar-continue" onClick={copyContinue}>复制续学指令 ↗</button>{copyNotice && <p role="status">{copyNotice}</p>}</>}</div>
      <div className="poplar-brand-footer"><div><small>项目作者</small><strong>{projectInfo.author || '待补充'}</strong></div><div><small>项目仓库</small>{projectInfo.github && /^https:\/\/github\.com\//i.test(projectInfo.github) ? <a href={projectInfo.github} target="_blank" rel="noopener noreferrer">访问 GitHub ↗</a> : <strong>GitHub 地址待补充</strong>}</div><div className="poplar-version"><small>当前版本</small><strong>{version ? `V${version}` : '版本读取中'}</strong><button type="button" disabled={updateState === '检查中…'} onClick={checkUpdate}>检查更新</button>{updateState && <p role="status">{updateState}</p>}</div><p>先扎根，后成林。</p></div>
    </aside>
    <aside className={`poplar-gutter poplar-gutter-progress ${position.height < 450 ? "poplar-gutter-compact" : ""}`} style={{left:position.right, top:position.top, height:position.height, width:position.rightWidth}} aria-label="学习进度">
      <div className="poplar-today" title="按当天问答的数量与质量估算，界面开着但没问答的时间不计入">
        <div className="poplar-today-label"><span>今日学习</span><em>按问答估算</em></div>
        <strong>{formatStudyMinutes(estimateStudyMinutes(progress.activity, progress.today))}</strong>
      </div>
      <NextTasks progress={progress} onSendTask={onSendTask} onCoaching={onCoaching} pending={pending} />
      <section className="poplar-toolbox"><div className="poplar-toolbox-title"><strong>学习工具箱</strong><span>快捷入口</span></div>{tools}</section>
      {quickActions}
      <div className="poplar-progress-header"><div><small>YOUR JOURNEY</small><h3>学习足迹</h3></div><span>✳</span></div>
      <div className="poplar-progress-card"><div className="poplar-section-label">核心题 · 复测通过</div><div className="poplar-gutter-count">{passed}<span> / {core}</span><b>{percent}%</b></div><div className="poplar-meter"><i style={{width:`${percent}%`}} /></div></div>
      <div className="poplar-today"><div className="poplar-section-label">今天的学习 <span>{progress.today}</span></div><div className="poplar-today-grid"><div><b>{progress.queue?.length ?? '—'}</b><small>可复测</small></div><div><b>{progress.paused?.length ?? '—'}</b><small>已暂存</small></div></div><p>{task ? `正在学习 ${task.question}` : progress.paused?.length ? `暂存 ${progress.paused[0].question} · 可恢复` : progress.queue?.length ? '可在对话中开始复测' : progress.canBegin ? '选择领域，开始今天的学习' : '请先完成学习前置条件'}</p></div>
      <div className="poplar-section-title"><strong>最近 7 天</strong><span>学 / 复</span></div><div className="poplar-gutter-days">{dates.map(day => { const events = (progress.activity ?? []).filter(e => e.day === day); return <div key={day}><small>{day.slice(8)}</small><i title="学习" data-on={events.some(e=>e.type==='question.begin')} /><i title="复习" data-on={events.some(e=>e.type==='question.retest'||e.type==='srs.grade')} /></div> })}</div><div className="poplar-day-legend"><span><i /> 学习</span><span><i /> 复习</span></div>
      <div className="poplar-section-title poplar-domain-title"><strong>领域进度</strong><span>已通过 / 核心</span></div>{domains.map((d,i)=><div className="poplar-gutter-domain" key={d.id ?? i}><span>{d.name ?? d.domain ?? d.id}</span><b>{d.passed ?? 0}<em> / {d.core ?? 0}</em></b></div>)}<p className="poplar-data-note">{progress.activityIncomplete ? '记录读取不完整' : 'Obsidian 独立复习可能不显示'}</p>
    </aside>
  </div>, document.body)}</>
}
