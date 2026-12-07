import React, { useEffect, useRef, useState } from 'react'
import { PoplarLightbox } from './poplar-modal.jsx'
import { ArchiveCard, RecitalBody, RecordFlags, TurnList, highlight, wordsOf } from './study-record.jsx'
import { CardTools, MarksEditor, Originals, RecordEditor, QUICK_MARKS, recordKey, send } from './notebook-edit.jsx'

/**
 * 学习笔记本：出发点是知识本身。左栏搜、筛、挑题，右栏看这道题学过的全部——
 * 每次学习的收尾复述（口述原文 + 问题拆解）和引导问答、复测的问答、知识节点、闪卡、归档回顾。
 * 和日历看的是同一份事件日志，只是日历从时间进、这里从题进。
 *
 * 学员在这里做的标注——打标记、隐藏（他眼里的「删除」）、改文字——每一条都往学习日志追加一条事件，
 * 学习状态不变；日历里看到的是同一份标注。
 */

/** 命中片段前后各带多少字，和适配层的片段半径一致：带满了说明前后还有话，补省略号。 */
const SNIPPET_EDGE = 32
const RESULT_TONE = { '独立回答': 'good', '提示后回答': 'warn', '未掌握': 'bad' }
const STATUS_TONE = { '已通过': 'good', '需重学': 'bad' }

async function request(sessionId, path, params, signal) {
  const url = new URL(`study/api/notebook${path}`, document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal })
  const result = await response.json()
  if (!response.ok || !result.ok) {
    const error = new Error(result.error?.message ?? '笔记本暂时无法读取。')
    error.code = result.error?.code
    throw error
  }
  return result.data
}

/** 一行里放日期、结果、几个计数，空的略去。 */
const metaLine = (parts) => parts.filter(Boolean).join(' · ')

/** 下次复测点可能是一句话，也可能是几问；几问连成一句。 */
const textOf = (value) => (Array.isArray(value) ? value.join('／') : String(value ?? ''))

/** 列表里只写月日，不是今年的才带年份：一行放得下。 */
function shortDay(day) {
  const year = String(new Date().getFullYear())
  return day.startsWith(year) ? day.slice(5) : day
}

function statusBadge(entry) {
  if (!entry.status) return null
  return { text: entry.status, tone: STATUS_TONE[entry.status] || 'muted' }
}

/** 几段文字里有没有搜索词：有的话收着的内容就默认展开，高亮才看得见。 */
function mentions(words, texts) {
  return words.some((word) => texts.some((text) => String(text ?? '').toLowerCase().includes(word)))
}

/** 折叠区。`startOpen` 只管打开的样子：之后由学员自己开合，重新渲染不会把它掰回去。 */
function Fold({ startOpen = false, summary, children }) {
  const ref = useRef(null)
  useEffect(() => { if (startOpen) ref.current.open = true }, [startOpen])
  return <details className="poplar-notebook-fold" ref={ref}><summary>{summary}</summary>{children}</details>
}

/** 一次学习或一次复测里的问答原话，摊平了给搜索用。 */
function spokenOf(turns) {
  return turns.flatMap((turn) => [turn.ask, turn.answer, turn.reason, turn.note])
}

function Snippet({ snippet, words }) {
  const lead = snippet.before.length >= SNIPPET_EDGE ? '…' : ''
  const tail = snippet.after.length >= SNIPPET_EDGE ? '…' : ''
  return <span className="poplar-notebook-snippet">
    <i>{snippet.label}：</i>{lead}{highlight(snippet.before + snippet.hit + snippet.after, words)}{tail}
  </span>
}

/**
 * 右栏：一道题的全文。收尾复述在前，引导问答和复测问答折叠在后。
 * 学员隐藏的记录只在打开「显示已隐藏」时出现（淡显，带「恢复」）；正在改文字的那条换成表单。
 */
function NoteDetail({ data, words, onZoom, showHidden, studio }) {
  const { entry, bank, attempts, retests, deferrals, nodes, cards, notes, archive } = data
  const badge = statusBadge(entry)
  // 一组记录怎么摆：藏起来的丢掉；正在改文字的那条单独交给表单；其余的带上操作入口和附带的面板。
  const laid = (records, kindOf) => records
    .filter((record) => showHidden || !record.hidden)
    .map((record) => ({ record, kind: kindOf(record), outfit: studio.isEditing(record) ? null : studio.outfit(kindOf(record), record) }))
  const editingOf = (items) => items.find((item) => item.outfit === null) ?? null
  // 问答列表的三个入口（操作、原文、面板）都从同一份布置里取。
  const turnList = (items) => {
    const shown = items.filter((item) => item.outfit)
    const outfits = new Map(shown.map((item) => [recordKey(item.record), item.outfit]))
    const part = (turn, name) => outfits.get(recordKey(turn))?.[name] ?? null
    return {
      turns: shown.map((item) => item.record),
      tools: (turn) => part(turn, 'tools'), edited: (turn) => part(turn, 'edited'), after: (turn) => part(turn, 'after'),
    }
  }
  const hiddenLine = (records) => (records.some((record) => record.hidden) && !showHidden
    ? <p className="poplar-notebook-missing">这一段隐藏了 {records.filter((record) => record.hidden).length} 条：打开左栏的「显示已隐藏」可以恢复</p>
    : null)
  const kindOfTurn = (turn) => turn.type
  const questionTools = <span className="poplar-record-tools poplar-record-tools-static">
    <button type="button" data-marks-trigger="1" data-open={studio.markingQuestion() || undefined} disabled={studio.busy}
      title="给这道题打标记" onClick={studio.markQuestion}>标记</button>
    <button type="button" data-hidden={entry.hidden || undefined} disabled={studio.busy}
      title={entry.hidden ? '回到笔记本和日历里' : '从笔记本和日历里隐藏这道题，随时能恢复'} onClick={studio.hideQuestion}>
      {entry.hidden ? '恢复这道题' : '隐藏这道题'}
    </button>
  </span>
  return <article className="poplar-notebook-note" data-hidden={entry.hidden || undefined} aria-label={`${entry.question} 的学习记录`}>
    <header className="poplar-notebook-note-head">
      <div className="poplar-notebook-note-line">
        <b>{highlight(entry.question, words)}</b>
        {entry.tier && <span className="poplar-notebook-tag">{entry.tier}</span>}
        {entry.type && <span className="poplar-notebook-tag">{entry.type}</span>}
        {badge && <span className="poplar-calendar-badge" data-tone={badge.tone}>{badge.text}</span>}
        {(entry.marks ?? []).map((mark) => <span key={mark} className="poplar-mark">{highlight(mark, words)}</span>)}
        {entry.hidden && <span className="poplar-calendar-badge" data-tone="muted">已隐藏</span>}
        {questionTools}
      </div>
      <h3>{highlight(entry.title || '题库里没有这道题的标题', words)}</h3>
      <p className="poplar-notebook-item-meta">{metaLine([
        entry.domain, entry.section, entry.result ? `闭环：${entry.result}` : '',
        entry.last_day ? `最近 ${entry.last_day}` : '', attempts.length > 1 ? `学了 ${attempts.length} 次` : '',
      ])}</p>
      {studio.markingQuestion() && studio.questionMarksEditor()}
    </header>
    {bank.followups && <p className="poplar-notebook-material"><b>追问方向</b><span>{highlight(bank.followups, words)}</span></p>}
    {bank.interview_followups && <p className="poplar-notebook-material"><b>面试追问</b><span>{highlight(bank.interview_followups, words)}</span></p>}

    {attempts.map((attempt, index) => {
      const days = attempt.closed_day && attempt.closed_day !== attempt.start_day
        ? `${attempt.start_day} → ${attempt.closed_day}` : attempt.start_day
      const recitals = laid(attempt.recitals, () => 'recital')
      const editingRecital = editingOf(recitals)
      const turnItems = laid(attempt.turns, kindOfTurn)
      const editingTurn = editingOf(turnItems)
      const list = turnList(turnItems)
      return <section key={index} className="poplar-notebook-block">
        <h4>第 {index + 1} 次学习<small>{metaLine([days, attempt.closed_day ? attempt.result || '已闭环' : '进行中',
          attempt.minutes ? `${attempt.minutes} 分钟` : ''])}</small></h4>
        {attempt.recitals.length > 0
          ? <>
            {recitals.filter((item) => item.outfit).map(({ record, outfit }) => <RecitalBody key={recordKey(record)} recital={record} words={words}
              tools={outfit.tools} onEdited={outfit.edited?.onEdited} expanded={outfit.edited?.expanded} after={outfit.after} />)}
            {editingRecital && studio.editor('recital', editingRecital.record)}
            {hiddenLine(attempt.recitals)}
          </>
          : <p className="poplar-notebook-missing">{attempt.closed_day
            ? '闭环前没有留下收尾复述'
            : '还没有做收尾复述：学完这道题，用自己的话口述一遍作答骨架'}</p>}
        {attempt.turns.length > 0
          // 没有收尾复述可看的时候（旧记录），引导问答就默认摊开，不然这一段是空的。
          ? (list.turns.length > 0 || editingTurn
            ? <Fold startOpen={attempt.recitals.length === 0 || mentions(words, spokenOf(list.turns)) || Boolean(editingTurn)}
              summary={`引导问答与提示（${list.turns.length} 条）`}>
              <TurnList turns={list.turns} words={words} tools={list.tools} edited={list.edited} after={list.after} />
              {editingTurn && studio.editor(editingTurn.kind, editingTurn.record)}
              {hiddenLine(attempt.turns)}
            </Fold>
            : hiddenLine(attempt.turns))
          : <p className="poplar-notebook-missing">没有留下问答原话</p>}
      </section>
    })}

    {/* 只顺延过、还没测过的题也要有这一节：顺延记录是它唯一的复测痕迹。 */}
    {(retests.length > 0 || deferrals.length > 0) && <section className="poplar-notebook-block">
      <h4>复测</h4>
      {retests.map((retest, index) => {
        const days = retest.end_day && retest.end_day !== retest.start_day ? `${retest.start_day} → ${retest.end_day}` : retest.start_day
        const state = retest.deferred ? '顺延' : !retest.done ? '进行中' : retest.passed ? '通过' : '未通过'
        const turnItems = laid(retest.turns, () => 'verdict')
        const editingTurn = editingOf(turnItems)
        const list = turnList(turnItems)
        return <div key={index} className="poplar-notebook-retest">
          <p className="poplar-notebook-item-meta">{metaLine([`第 ${index + 1} 次`, days, state, retest.variation ? `换场景：${retest.variation}` : ''])}</p>
          {(list.turns.length > 0 || editingTurn)
            ? <Fold startOpen={mentions(words, spokenOf(list.turns)) || Boolean(editingTurn)}
              summary={`复测问答（${list.turns.length} 条）`}>
              <TurnList turns={list.turns} words={words} tools={list.tools} edited={list.edited} after={list.after} />
              {editingTurn && studio.editor(editingTurn.kind, editingTurn.record)}
              {hiddenLine(retest.turns)}
            </Fold>
            : hiddenLine(retest.turns)}
          {retest.done && !retest.passed && retest.next_point
            && <p className="poplar-notebook-material"><b>下次复测</b><span>{highlight(textOf(retest.next_point), words)}</span></p>}
        </div>
      })}
      {deferrals.length > 0 && <ul className="poplar-notebook-deferrals">
        {deferrals.map((item, index) => <li key={index}>{item.day} 顺延{item.note ? `：${item.note}` : ''}</li>)}
      </ul>}
    </section>}

    {nodes.length > 0 && <section className="poplar-notebook-block">
      <h4>知识节点</h4>
      <ul className="poplar-notebook-nodes">{nodes.map((node) =>
        <li key={node.id}>{highlight(node.name, words)}<span>{node.status}</span></li>)}</ul>
    </section>}
    {cards.length > 0 && <section className="poplar-notebook-block">
      <Fold summary={`闪卡（${cards.length} 张）`}>
        <ol className="poplar-notebook-cards">{cards.map((card) => <li key={card.id}>
          <div className="poplar-notebook-card-front">{highlight(card.front, words)}</div>
          <div className="poplar-notebook-card-back">{highlight(card.back, words)}</div>
          {card.source && <span className="poplar-notebook-tag">{card.source}</span>}
        </li>)}</ol>
      </Fold>
    </section>}
    {archive && <section className="poplar-notebook-block"><ArchiveCard heading="归档回顾" archive={archive} onZoom={onZoom} /></section>}
    {notes.length > 0 && <section className="poplar-notebook-block">
      <h4>当天收尾备注</h4>
      <div className="poplar-notebook-notes">
        {laid(notes, () => 'note').map(({ record, outfit }) => (outfit
          ? <div key={recordKey(record)} className="poplar-note" data-hidden={record.hidden || undefined}>
            <div className="poplar-turn-head">
              <RecordFlags record={record} words={words} onEdited={outfit.edited?.onEdited} expanded={outfit.edited?.expanded} />
              {outfit.tools}
            </div>
            <blockquote>{highlight(record.note, words)}</blockquote>
            {outfit.after}
          </div>
          : studio.editor('note', record)))}
        {hiddenLine(notes)}
      </div>
    </section>}
  </article>
}

export function Notebook({ sessionId, revision }) {
  const [query, setQuery] = useState('')
  const [terms, setTerms] = useState('')
  const [domain, setDomain] = useState('')
  const [section, setSection] = useState('')
  const [mark, setMark] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [listing, setListing] = useState(null)
  const [listError, setListError] = useState('')
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [lightbox, setLightbox] = useState(null)
  // 学员自己的操作：打标记、隐藏、改文字。写成功一次 bump 加一，两边立刻重读，不等 2 秒轮询。
  const [bump, setBump] = useState(0)
  // 「保存中」分两段：正在写，和写成了、两边还没重读完。重读落地之前右栏还是旧样子，按钮不能点；
  // 成功提示也等落地再出——说「已隐藏」的时候，卡片确实已经不在了。
  const [writing, setWriting] = useState(false)
  const [settling, setSettling] = useState(false)
  const busy = writing || settling
  const [notice, setNotice] = useState({ text: '', failed: false })
  const [editing, setEditing] = useState(null)    // 正在改文字的记录
  const [marking, setMarking] = useState(null)    // 正在打标记的对象：'question' 或一条记录
  const [expanded, setExpanded] = useState(null)  // 正在对照原文的记录
  const rightRef = useRef(null)
  const noticeTimer = useRef(null)
  // 写成功之后开始的重读是在等新数据：记下几次，都落地了才放开「保存中」、出成功提示。
  // 中途被打断的重读（换了题、换了筛选）也算落地，接替它的那次会接着等。
  const hold = useRef(false)
  const held = useRef(0)
  const landing = useRef('')
  const flash = (text, failed = false) => {
    clearTimeout(noticeTimer.current)
    setNotice({ text, failed })
    if (text && !failed) noticeTimer.current = setTimeout(() => setNotice({ text: '', failed: false }), 6000)
  }
  useEffect(() => () => clearTimeout(noticeTimer.current), [])
  const heldStart = () => {
    if (!hold.current) return false
    held.current += 1
    return true
  }
  const heldEnd = (isHeld) => {
    if (!isHeld || (held.current -= 1) > 0) return
    hold.current = false
    held.current = 0
    setSettling(false)
    if (landing.current) { flash(landing.current); landing.current = '' }
  }
  // 输入停一下才算一次搜索：边打字边请求，列表会一直闪。
  useEffect(() => {
    const timer = setTimeout(() => setTerms(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!sessionId) return undefined
    const controller = new AbortController()
    setSearching(true)
    const isHeld = heldStart()
    const params = {}
    if (terms) params.query = terms
    if (domain) params.domain = domain
    if (section) params.section = section
    if (mark) params.mark = mark
    if (showHidden) params.show_hidden = '1'
    request(sessionId, '', params, AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]))
      .then((data) => { if (!controller.signal.aborted) { setListing(data); setListError('') } })
      .catch((err) => { if (!controller.signal.aborted) setListError(err.message || '笔记本暂时无法读取。') })
      .finally(() => { if (!controller.signal.aborted) setSearching(false); heldEnd(isHeld) })
    return () => controller.abort()
  }, [sessionId, revision, terms, domain, section, mark, showHidden, bump])

  const entries = listing?.entries ?? []
  const words = wordsOf(terms)
  // 点过的题还在列表里就接着看它；不在了（被筛掉、被隐藏）就看列表里的第一道，右栏不空着。
  const active = entries.some((entry) => entry.question === picked) ? picked : (entries[0]?.question ?? '')

  useEffect(() => {
    if (!active || !sessionId) return undefined
    const controller = new AbortController()
    const isHeld = heldStart()
    request(sessionId, '/entry', { question_id: active }, AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]))
      .then((data) => { if (!controller.signal.aborted) { setDetail(data); setDetailError('') } })
      .catch((err) => { if (!controller.signal.aborted) setDetailError(err.message || '这道题的记录暂时无法读取。') })
      .finally(() => heldEnd(isHeld))
    return () => controller.abort()
  }, [active, sessionId, revision, bump])
  // 换了题，右栏从头看；轮询刷新不重置。
  useEffect(() => { rightRef.current?.scrollTo({ top: 0 }) }, [active])
  // 换了题，上一道题没做完的操作（改文字、打标记、看原文）都收起来。
  useEffect(() => { setEditing(null); setMarking(null); setExpanded(null) }, [active])

  /** 往学习日志追加标注。几条按顺序写；中途失败，前面写成的已经算数，两边照常重读，提示里说清楚写到第几条。 */
  const annotate = async (bodies, done) => {
    setWriting(true)
    let written = 0
    try {
      for (const body of bodies) {
        await send(sessionId, body)
        written += 1
      }
      landing.current = done
      setEditing(null)
      setMarking(null)
    } catch (err) {
      const reason = err.message || '请再试一次。'
      landing.current = ''
      flash(written ? `前 ${written} 条已经保存，第 ${written + 1} 条没有保存上：${reason}` : reason, true)
    } finally {
      if (written) { hold.current = true; setSettling(true); setBump((count) => count + 1) }
      setWriting(false)
    }
  }
  // 标注的对象：整道题只带题号；一条记录带它的事件序号（复测事件里的判定再带第几条）；当天收尾备注不属于某道题。
  const targetOf = (kind, record) => (kind === 'note' ? { target: record.seq }
    : { question_id: active, target: record.seq, ...(record.index !== undefined ? { index: record.index } : {}) })
  const marksEditor = (body, current) => <MarksEditor current={current} known={knownMarks} busy={busy}
    onSave={(draft) => annotate([{ action: 'mark', ...body, marks: draft }],
      draft.length ? `已打上标记：${draft.join('、')}。` : '已清掉标记。')}
    onClose={() => setMarking(null)} />
  const studio = {
    busy,
    isEditing: (record) => editing === recordKey(record),
    markingQuestion: () => marking === 'question',
    markQuestion: () => setMarking(marking === 'question' ? null : 'question'),
    hideQuestion: () => annotate([{ action: 'hide', question_id: active, hidden: !detail?.entry.hidden }],
      detail?.entry.hidden ? '已恢复这道题。' : '已隐藏这道题：笔记本和日历里不再显示。打开「显示已隐藏」随时能恢复。'),
    questionMarksEditor: () => marksEditor({ question_id: active }, detail?.entry.marks ?? []),
    editor: (kind, record) => <RecordEditor key={recordKey(record)} kind={kind} record={record} busy={busy}
      onCancel={() => setEditing(null)}
      onSave={(changes) => annotate(
        Object.entries(changes).map(([field, text]) => ({ action: 'revise', ...targetOf(kind, record), field, text })),
        `已保存 ${Object.keys(changes).length} 处修改，原文留着，随时能恢复。`)} />,
    outfit: (kind, record) => {
      const key = recordKey(record)
      return {
        tools: <CardTools open={marking === key} hidden={record.hidden} disabled={busy}
          onMark={() => setMarking(marking === key ? null : key)}
          onEdit={() => { setExpanded(null); setMarking(null); setEditing(key) }}
          onHide={() => annotate([{ action: 'hide', ...targetOf(kind, record), hidden: !record.hidden }],
            record.hidden ? '已恢复显示。' : '已隐藏：笔记本和日历里不再显示。打开「显示已隐藏」随时能恢复。')} />,
        edited: record.edited ? { expanded: expanded === key, onEdited: () => setExpanded(expanded === key ? null : key) } : null,
        after: <>
          {marking === key && marksEditor(targetOf(kind, record), record.marks ?? [])}
          {expanded === key && <Originals kind={kind} record={record} busy={busy}
            onRestore={(field) => annotate([{ action: 'revise', ...targetOf(kind, record), field }], '已恢复这一段的原文。')} />}
        </>,
      }
    },
  }

  const facets = listing?.facets ?? { domains: [], sections: [], marks: [] }
  const knownMarks = [...new Set([...QUICK_MARKS, ...(facets.marks ?? []).map((item) => item.name)])]
  // 专题跟着领域走：选了领域只列它下面的专题。不足两个时不列，但选中着的那个例外——
  // 选了的条件必须看得见、取消得了，不能悄悄藏起来还筛着。标记同理。
  const sections = facets.sections.filter((item) => !domain || item.domain === domain)
  const showSections = sections.length > 1 || sections.some((item) => item.id === section)
  const markChips = (facets.marks ?? []).map((item) => ({ ...item, id: item.name }))
  if (mark && !markChips.some((item) => item.id === mark)) markChips.push({ id: mark, name: mark, count: 0 })
  const showHiddenChip = (listing?.hidden ?? 0) > 0 || showHidden
  const chips = (items, current, onPick) => items.map((item) =>
    <button key={item.id} type="button" className="poplar-notebook-chip" aria-pressed={item.id === current}
      onClick={() => onPick(item.id === current ? '' : item.id)}>{item.name || item.id}<span>{item.count}</span></button>)
  const pickDomain = (id) => {
    setDomain(id)
    if (section && !facets.sections.some((item) => item.id === section && item.domain === id)) setSection('')
  }
  const filtered = Boolean(terms || domain || section || mark)
  return <div className="poplar-notebook">
    <div className="poplar-notebook-left">
      <input type="search" aria-label="搜索学过的题" value={query} placeholder="搜标题、我的回答、批改、口述原句、标记…"
        onChange={(event) => setQuery(event.target.value)} />
      {listError && <p role="status" className="poplar-notice">{listError}{listing ? '，当前显示上次读取的结果。' : ''}</p>}
      {!listing && !listError && <p className="poplar-notice">正在读取笔记本…</p>}
      {listing && <>
        <p className="poplar-notebook-count" role="status">{searching ? '读取中…' : `找到 ${listing.total} 道题`}</p>
        {(facets.domains.length > 1 || showSections || markChips.length > 0 || showHiddenChip) && <div className="poplar-notebook-facets">
          {facets.domains.length > 1 && <div className="poplar-notebook-facet"><span>领域</span>
            <div className="poplar-notebook-chips">{chips(facets.domains, domain, pickDomain)}</div></div>}
          {showSections && <div className="poplar-notebook-facet"><span>专题</span>
            <div className="poplar-notebook-chips">{chips(sections, section, setSection)}</div></div>}
          {markChips.length > 0 && <div className="poplar-notebook-facet"><span>标记</span>
            <div className="poplar-notebook-chips">{chips(markChips, mark, setMark)}</div></div>}
          {showHiddenChip && <div className="poplar-notebook-facet"><span>隐藏的</span>
            <div className="poplar-notebook-chips"><button type="button" className="poplar-notebook-chip" aria-pressed={showHidden}
              title="被你隐藏的题和记录淡显出来，可以恢复" onClick={() => setShowHidden(!showHidden)}>显示已隐藏<span>{listing.hidden}</span></button></div></div>}
        </div>}
        <ul className="poplar-notebook-list" aria-label="学过的题">
          {entries.map((entry) => {
            const badge = statusBadge(entry)
            const counts = entry.counts
            return <li key={entry.question}>
              <button type="button" className="poplar-notebook-item" data-hidden={entry.hidden || undefined}
                aria-current={entry.question === active || undefined} onClick={() => setPicked(entry.question)}>
                <span className="poplar-notebook-item-head"><b>{highlight(entry.question, words)}</b>
                  {badge && <span className="poplar-calendar-badge" data-tone={badge.tone}>{badge.text}</span>}
                  {entry.hidden && <span className="poplar-calendar-badge" data-tone="muted">已隐藏</span>}</span>
                <span className="poplar-notebook-item-title">{highlight(entry.title || '题库里没有这道题的标题', words)}</span>
                {entry.marks_all?.length > 0 && <span className="poplar-notebook-item-marks">
                  {entry.marks_all.map((name) => <i key={name} className="poplar-mark">{highlight(name, words)}</i>)}</span>}
                {entry.snippet
                  ? <Snippet snippet={entry.snippet} words={words} />
                  : <span className="poplar-notebook-item-meta">{metaLine([
                    entry.result, entry.last_day ? shortDay(entry.last_day) : '',
                    `作答 ${counts.verdicts}`, counts.recitals ? `复述 ${counts.recitals}` : '',
                  ])}</span>}
              </button>
            </li>
          })}
          {entries.length === 0 && <li className="poplar-notebook-empty">{filtered
            ? '没有符合条件的题：换个词，或者再点一下筛选条件把它取消。'
            : '还没有学过的题。在对话里说「开始学习」，学过的题会记在这里。'}</li>}
        </ul>
      </>}
    </div>
    <div className="poplar-notebook-right" ref={rightRef}>
      {/* 操作的结果贴在右栏顶上：滚到下面改文字，也看得到「保存了」还是「没保存上」。 */}
      {notice.text && <p role={notice.failed ? 'alert' : 'status'} className="poplar-notice poplar-notebook-flash" data-failed={notice.failed || undefined}>
        {notice.text}</p>}
      {/* 换题、轮询刷新时先留着上一次的内容压住版面，淡一点，读到新的再换。列表空了就不留。 */}
      <div className="poplar-notebook-detail" data-stale={active && detail && detail.entry.question !== active ? true : undefined}>
        {detailError && <p role="status" className="poplar-notice">{detailError}</p>}
        {active && !detail && !detailError && <p className="poplar-notice">正在读取这道题的记录…</p>}
        {listing && !active && !listError && <p className="poplar-notebook-placeholder">{filtered
          ? '左边没有列出题，右边就没有可看的内容。'
          : '从左边挑一道题，看当时问了什么、怎么答的、哪里批改过。'}</p>}
        {detail && detail.entry.question === active
          && <NoteDetail data={detail} words={words} showHidden={showHidden} studio={studio}
            onZoom={(image) => setLightbox({ ...image, alt: `${active} 机制画板` })} />}
      </div>
    </div>
    {lightbox && <PoplarLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
  </div>
}
