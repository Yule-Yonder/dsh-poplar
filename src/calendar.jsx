import React, { useEffect, useMemo, useRef, useState } from 'react'
import { PoplarLightbox } from './poplar-modal.jsx'
import { ArchiveCard, RecitalBody, TurnList } from './study-record.jsx'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const EVENT_LABELS = {
  'question.begin': '开始学习', 'question.verdict': '判定', 'question.hint': '提示', 'question.recite': '收尾复述',
  'question.close': '闭环', 'question.retest': '复测', 'question.pause': '暂存',
  'question.resume': '恢复', 'question.revert': '回退', 'question.attribution': '归因',
  'question.pass_noncore': '普通题留痕', 'session.wrap_up': '收尾', 'srs.grade': '复习评分',
}

function levelOf(item) {
  const total = item.learning + item.review
  if (total <= 0) return 1        // 纯打卡日：最浅一档，也算学了
  if (total <= 2) return 1
  if (total <= 5) return 2
  return 3
}

function titleOf(day, item) {
  if (!item) return `${day}：未学习`
  if (!item.learning && !item.review) return `${day}：工具箱打卡`
  const parts = []
  if (item.learning) parts.push(`学习 ${item.learning} 次`)
  if (item.review) parts.push(`复习 ${item.review} 次`)
  return `${day}：${parts.join('，')}`
}

function formatDay(day) {
  return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`
}

const VERDICT_ORDER = ['正确', '部分正确', '错误']
const RATING_ORDER = ['简单', '记得', '较难', 'Again']

function totalOf(table) {
  return Object.values(table ?? {}).reduce((sum, value) => sum + value, 0)
}

/** 「正确 1 · 部分正确 6」：按固定顺序只列出现过的档。 */
function spread(table, order) {
  return order.filter((name) => table?.[name]).map((name) => `${name} ${table[name]}`).join(' · ')
}

/** 题目当天状态对应的徽标：闭环看三档结果，其余看进度。 */
function badgeOf(item) {
  if (item.state === 'closed') return { text: item.result || '已闭环', tone: { '独立回答': 'good', '提示后回答': 'warn', '未掌握': 'bad' }[item.result] || 'muted' }
  if (item.state === 'reverted') return { text: '已回退', tone: 'bad' }
  if (item.state === 'paused') return { text: '已暂存', tone: 'muted' }
  if (item.state === 'active') return { text: '进行中', tone: 'muted' }
  if (item.state === 'retest') return { text: '复测', tone: 'muted' }
  return null
}

function retestText(retest) {
  if (!retest) return ''
  if (retest.deferred) return '复测顺延'
  if (retest.passed === true) return '复测通过'
  if (retest.passed === false) return '复测未过'
  return retest.done ? '复测已记录' : '复测进行中'
}

/** 当天总结：几个数字 + 学过的题（结果、作答分布、收尾复述、引导问答、收尾备注）+ 知识沉淀。

    每道题是一张笔记本式的卡：学员收尾口述的原文常显，「问题拆解」（逐句批改）点按钮展开；
    试答与引导问答的原话收在折叠区里，想细看再展开。
 */
function DaySummary({ summary, emptyText }) {
  const questions = summary?.questions ?? []
  const cardTotal = summary?.cards?.added ?? 0
  const reviewTotal = totalOf(summary?.review)
  if (!questions.length && !reviewTotal && !cardTotal) {
    return <section className="poplar-calendar-summary poplar-calendar-summary-empty"><p>{emptyText}</p></section>
  }
  const deposit = [
    reviewTotal ? `刷闪卡 ${reviewTotal} 次${spread(summary.review, RATING_ORDER) ? `（${spread(summary.review, RATING_ORDER)}）` : ''}` : '',
    summary.cards.revised ? `修订卡片 ${summary.cards.revised} 张` : '',
    summary.graph.nodes_created ? `图谱新建节点 ${summary.graph.nodes_created} 个` : '',
    summary.graph.nodes_updated ? `更新节点 ${summary.graph.nodes_updated} 次` : '',
    summary.graph.edges ? `新增连接 ${summary.graph.edges} 条` : '',
  ].filter(Boolean)
  return <section className="poplar-calendar-summary" aria-label="当天总结">
    <div className="poplar-calendar-summary-metrics">
      <div><strong>{questions.length}</strong><span>学了题目</span></div>
      <div><strong>{totalOf(summary.verdicts)}</strong><span>作答判定</span></div>
      <div><strong>{cardTotal}</strong><span>新增卡片</span></div>
      <div><strong>{reviewTotal}</strong><span>闪卡复习</span></div>
    </div>
    {questions.length > 0 && <ol className="poplar-calendar-summary-list">
      {questions.map((item) => {
        const badge = badgeOf(item)
        const answers = totalOf(item.verdicts)
        const meta = [
          answers ? `作答 ${answers} 次` : '',
          spread(item.verdicts, VERDICT_ORDER),
          item.hints ? `提示 ${item.hints} 次` : '',
          item.recitals.length > 1 ? `收尾复述 ${item.recitals.length} 次` : '',
          item.cards ? `新增卡片 ${item.cards} 张` : '',
          item.minutes ? `耗时 ${item.minutes} 分钟` : '',
          retestText(item.retest),
        ].filter(Boolean).join(' · ')
        const turnings = [
          item.turns.length ? `引导问答与提示 ${item.turns.length} 条` : '',
          item.retest_turns.length ? `复测问答 ${item.retest_turns.length} 条` : '',
        ].filter(Boolean).join(' · ')
        return <li key={item.question}>
          <div className="poplar-calendar-summary-q">
            <b>{item.question}</b>
            <span className="poplar-calendar-summary-title">{item.title || '题库里没有这道题的标题'}</span>
            {badge && <span className="poplar-calendar-badge" data-tone={badge.tone}>{badge.text}</span>}
          </div>
          {meta && <p className="poplar-calendar-summary-meta">{meta}</p>}
          {item.recitals.map((recital, index) => <RecitalBody key={recital.seq ?? index} recital={recital} />)}
          {item.state === 'closed' && !item.recitals.length && <p className="poplar-calendar-summary-missing">闭环前没有留下收尾复述</p>}
          {turnings && <details className="poplar-calendar-summary-turns">
            <summary>{turnings}</summary>
            <TurnList turns={item.turns} />
            {item.retest_turns.length > 0 && <><h6>复测问答</h6><TurnList turns={item.retest_turns} /></>}
          </details>}
          {item.notes.length > 0 && <div className="poplar-calendar-summary-notes">
            {item.notes.map((note, index) => <blockquote key={index}>{note}</blockquote>)}
          </div>}
        </li>
      })}
    </ol>}
    {deposit.length > 0 && <p className="poplar-calendar-summary-foot">知识沉淀：{deposit.join('；')}</p>}
    {summary.notes.map((note, index) => <blockquote key={`loose-${index}`}>{note}</blockquote>)}
  </section>
}

/** 时间线一条的正文。判定、提示、复测、收尾复述带原话：问了什么、怎么答的、批改；其余带当时的备注。 */
function EventWords({ event }) {
  switch (event.type) {
    case 'question.verdict': return <TurnList turns={[event]} />
    case 'question.retest': return <>
      {event.verdicts?.length > 0 && <TurnList turns={event.verdicts} />}
      {event.note && <p>{event.note}</p>}
    </>
    case 'question.recite': return <RecitalBody recital={event} />
    case 'question.hint': return event.note ? <TurnList turns={[{ type: 'hint', level: event.level, note: event.note }]} /> : null
    default: return (event.reason || event.note) && <p>{event.reason || event.note}</p>
  }
}

export function Calendar({ sessionId, revision, read }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [year, setYear] = useState('')
  const [selected, setSelected] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [lightbox, setLightbox] = useState(null)
  const monthsRef = useRef(null)
  const rightRef = useRef(null)
  useEffect(() => {
    if (!sessionId || !revision) return undefined
    const controller = new AbortController()
    setLoading(true)
    read('calendar', sessionId, AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]))
      .then((result) => { if (!controller.signal.aborted) { setData(result); setError('') } })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message || '学习日历暂时无法读取。') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [sessionId, revision, refresh])
  // 右栏默认展示今天，点了别的日子就看那天。rev 变化（有学习事件写入）时跟着刷新，今天学了什么随手就能看到。
  const activeDay = selected || data?.today || ''
  useEffect(() => {
    if (!activeDay || !sessionId) return undefined
    const controller = new AbortController()
    setDetailLoading(true)
    const url = new URL('study/api/calendar/day', document.baseURI)
    url.searchParams.set('sessionId', sessionId)
    url.searchParams.set('day', activeDay)
    fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]) })
      .then((response) => response.json())
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.ok) { setDetail(result.data); setDetailError('') } else setDetailError(result.error?.message || '当天概要暂时无法读取。')
      })
      .catch(() => { if (!controller.signal.aborted) setDetailError('当天概要暂时无法读取。') })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false) })
    return () => controller.abort()
  }, [activeDay, sessionId, revision])
  const years = useMemo(() => {
    const set = new Set((data?.days ?? []).map((item) => item.day.slice(0, 4)))
    if (data) set.add(data.today.slice(0, 4))
    return [...set].sort().reverse()
  }, [data])
  useEffect(() => {
    if (years.length && !years.includes(year)) setYear(years[0])
  }, [years, year])
  // 左栏自己滚动后，当月在最后一行、默认打开会被遮住下半截：首次读到数据和切年份时定位到当月。
  // 只认「有没有数据」而不认数据本身，轮询刷新不会把正在看别处的视图拉回来。
  const hasData = Boolean(data)
  useEffect(() => {
    const scroller = monthsRef.current
    const month = year === data?.today.slice(0, 4) ? data.today.slice(5, 7) : '01'
    const target = scroller?.querySelector(`[data-month="${year}-${month}"]`)
    if (scroller && target) scroller.scrollTop = target.offsetTop - scroller.offsetTop
  }, [year, hasData])
  // 换了日子，右栏从头看；轮询刷新不重置。
  useEffect(() => { rightRef.current?.scrollTo({ top: 0 }) }, [activeDay])
  const byDay = useMemo(() => new Map((data?.days ?? []).map((item) => [item.day, item])), [data])
  const yearStats = useMemo(() => {
    const days = (data?.days ?? []).filter((item) => item.day.startsWith(`${year}-`))
    return {
      activeDays: days.length,
      learning: days.reduce((sum, item) => sum + item.learning, 0),
      review: days.reduce((sum, item) => sum + item.review, 0),
    }
  }, [data, year])
  const isToday = Boolean(data) && activeDay === data.today
  // 点今天等于回到默认视图；再点一次已选中的日子也回到今天。
  const pick = (day) => setSelected(day === data.today || day === selected ? '' : day)
  return <div className="poplar-calendar">
    <div className="poplar-calendar-left">
      <div className="poplar-calendar-bar">
        <div className="poplar-calendar-years" aria-label="年份">
          {years.map((item) => <button key={item} type="button" className="poplar-calendar-year" aria-pressed={item === year} onClick={() => setYear(item)}>{item} 年</button>)}
        </div>
        <button type="button" className="poplar-calendar-refresh" disabled={loading || !revision} onClick={() => setRefresh((count) => count + 1)}>{loading ? '刷新中…' : '刷新'}</button>
      </div>
      <div className="poplar-calendar-scroll">
        {error && <p role="status" className="poplar-notice">{error}{data ? '，当前显示上次读取的数据。' : ''}</p>}
        {!data && !error && <p className="poplar-notice">正在读取学习日历…</p>}
        {data && year && <div className="poplar-calendar-months" ref={monthsRef}>
          {Array.from({ length: 12 }, (_, monthIndex) => {
            const month = monthIndex + 1
            const offset = (new Date(Number(year), month - 1, 1).getDay() + 6) % 7
            const total = new Date(Number(year), month, 0).getDate()
            return <section key={month} className="poplar-calendar-month" data-month={`${year}-${String(month).padStart(2, '0')}`}>
              <h4>{month}月</h4>
              <div className="poplar-calendar-grid">
                {WEEKDAYS.map((name) => <span key={name} className="poplar-calendar-week">{name}</span>)}
                {Array.from({ length: offset }, (_, pad) => <span key={`pad-${pad}`} className="poplar-calendar-pad" />)}
                {Array.from({ length: total }, (_, dayIndex) => {
                  const day = `${year}-${String(month).padStart(2, '0')}-${String(dayIndex + 1).padStart(2, '0')}`
                  const item = byDay.get(day)
                  return <span key={day} className="poplar-calendar-day"
                    data-level={item ? levelOf(item) : 0}
                    data-today={day === data.today || undefined}
                    data-future={day > data.today || undefined}
                    data-selectable={item || undefined}
                    data-selected={day === activeDay || undefined}
                    title={item ? `${titleOf(day, item)}（点击看当天学了什么）` : titleOf(day, item)}
                    onClick={item ? () => pick(day) : undefined} />
                })}
              </div>
            </section>
          })}
        </div>}
      </div>
      {data && <div className="poplar-calendar-foot">
        <div className="poplar-calendar-legend-row">
          <span>少</span>
          <span className="poplar-calendar-legend-cells">
            <i data-level="0" /><i data-level="1" /><i data-level="2" /><i data-level="3" />
          </span>
          <span>多</span>
          <em>描边是今天；点有色的格子看那天学了什么。</em>
        </div>
        <div className="poplar-calendar-yearly" aria-label={`${year} 年总览`}>
          <div><strong>{yearStats.activeDays}</strong><span>学习天数</span></div>
          <div><strong>{yearStats.learning}</strong><span>学习活动</span></div>
          <div><strong>{yearStats.review}</strong><span>复习评分</span></div>
        </div>
      </div>}
    </div>
    <div className="poplar-calendar-right" ref={rightRef}>
      {/* 切换日子时先留着上一天的内容压住版面，淡一点，读到新的再换。 */}
      <div className="poplar-calendar-detail" data-stale={detail && detail.day !== activeDay ? true : undefined}>
        <div className="poplar-calendar-detail-head">
          <div><strong>{isToday ? '今天' : formatDay(activeDay)}</strong><span>{isToday ? `${formatDay(activeDay)} · ` : ''}学习总结</span></div>
          {selected && <button type="button" className="poplar-calendar-back" onClick={() => setSelected('')}>回到今天</button>}
        </div>
        {!detail && detailLoading && <p className="poplar-notice">正在读取当天概要…</p>}
        {detailError && <p role="status" className="poplar-notice">{detailError}</p>}
        {detail && <>
          <DaySummary summary={detail.summary} emptyText={isToday
            ? '今天还没有学习记录。在对话里说「开始学习」，学了什么会自动汇总到这里。'
            : byDay.get(activeDay) ? '这一天只有工具箱打卡，没有做题和复习的记录。' : '这一天没有学习记录。'} />
          {(detail.events.length > 0 || detail.archives.length > 0) && <div className="poplar-calendar-subhead">逐条记录</div>}
          {detail.events.length > 0 && <ul className="poplar-calendar-timeline">
            {detail.events.map((event, index) => <li key={index} data-verdict={event.verdict || undefined}>
              <span className="poplar-calendar-time">{event.time}</span>
              <div className="poplar-calendar-event">
                <span className="poplar-calendar-kind">{EVENT_LABELS[event.type] || event.type}</span>
                {event.question && <strong>{event.question}</strong>}
                {event.rating && <span> · {event.rating}</span>}
                <EventWords event={event} />
              </div>
            </li>)}
          </ul>}
          {detail.archives.map((archive) => <ArchiveCard key={archive.question}
            heading={`${archive.question} · 当天归档回顾`} archive={archive}
            onZoom={(image) => setLightbox({ ...image, alt: `${archive.question} 机制画板` })} />)}
        </>}
      </div>
    </div>
    {lightbox && <PoplarLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
  </div>
}
