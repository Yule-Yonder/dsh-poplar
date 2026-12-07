import React, { useState } from 'react'

/**
 * 学习记录的共用渲染：日历按时间看、笔记本按知识看，看到的是同一份问答。
 * 一问一答一批改（Turn）、收尾复述与它的问题拆解（RecitalBody）、归档回顾（ArchiveCard）都从这里出。
 */

/** 搜索框里的话切成几个词：按空白分开，不分大小写。 */
export function wordsOf(query) {
  return String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
}

/** 把搜索词标成高亮：几个词、各处出现都标。没有搜索词就原样返回。 */
export function highlight(text, words = []) {
  const value = String(text ?? '')
  if (!value || !words.length) return text ?? ''
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return value.split(new RegExp(`(${pattern})`, 'gi')).map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part))
}

/** 判定的小标签：正确 / 部分正确 / 错误。 */
export function VerdictTag({ verdict }) {
  if (!verdict) return null
  return <em className="poplar-verdict-tag" data-verdict={verdict}>{verdict}</em>
}

/**
 * 学员在笔记本上做的标注留在这条记录上的痕迹：打的标记（暖色小片）、「已编辑」小旗、被隐藏时的「已隐藏」小旗。
 * `onEdited` 给了，「已编辑」就是按钮，点开看原文；不给（日历里）只是一枚提示。
 */
export function RecordFlags({ record, words = [], onEdited, expanded = false }) {
  const marks = record?.marks ?? []
  if (!marks.length && !record?.edited && !record?.hidden) return null
  return <>
    {record.hidden && <span className="poplar-turn-flag poplar-hidden-flag" title="这条记录被隐藏了：打开「显示已隐藏」才看得到">已隐藏</span>}
    {marks.map((mark) => <span key={mark} className="poplar-mark">{highlight(mark, words)}</span>)}
    {record.edited && (onEdited
      ? <button type="button" className="poplar-turn-flag poplar-flag-button" aria-expanded={expanded}
        title="这段文字改过：点开对照原文，也可以恢复" onClick={onEdited}>已编辑</button>
      : <span className="poplar-turn-flag" title="学员改过这段文字，原文留在学习日志里">已编辑</span>)}
  </>
}

/**
 * 提问和批改是 AI 写的，原话里带着 markdown 的加粗和行内代码：存的不动，显示时还原成样式。
 * 学员的原话不走这里——他写了星号也是原话，照原样显示。
 */
export function prose(text, words = []) {
  const value = String(text ?? '')
  if (!value.includes('**') && !value.includes('`')) return highlight(value, words)
  const codes = (piece, key) => piece.split(/(`[^`\n]+?`)/g)
    .map((part, index) => (index % 2 ? <code key={`${key}-${index}`}>{highlight(part.slice(1, -1), words)}</code> : highlight(part, words)))
  return value.split(/(\*\*[^*\n]+?\*\*)/g).map((part, index) => (index % 2
    ? <strong key={index}>{codes(part.slice(2, -2), index)}</strong>
    : <React.Fragment key={index}>{codes(part, index)}</React.Fragment>))
}

/**
 * 一问一答一批改；提示只有内容。没留原话的旧记录照常列出，标出「没有留下原话」。
 * `tools` 是卡片右上角的操作入口（笔记本里的标记、编辑、隐藏），`edited` 让「已编辑」小旗能点开原文，
 * `after` 是卡片底下附带的面板（打标记、对照原文）；日历三个都不给。
 */
export function Turn({ turn, words = [], tools = null, edited = null, after = null }) {
  if (turn.type === 'hint') {
    return <li className="poplar-turn" data-type="hint" data-hidden={turn.hidden || undefined}>
      <div className="poplar-turn-head"><span className="poplar-turn-kind">提示{turn.level ? ` · ${turn.level}` : ''}</span>
        <RecordFlags record={turn} words={words} {...edited} />{tools}</div>
      {turn.note && <p className="poplar-turn-line"><b>提示内容</b><span>{prose(turn.note, words)}</span></p>}
      {after}
    </li>
  }
  return <li className="poplar-turn" data-type="verdict" data-hidden={turn.hidden || undefined}>
    <div className="poplar-turn-head">
      <span className="poplar-turn-kind">{[turn.kind, turn.point].filter(Boolean).join(' · ') || '作答'}</span>
      <VerdictTag verdict={turn.verdict} />
      {turn.annotated && <span className="poplar-turn-flag" title="原话是事后补录的">补录</span>}
      <RecordFlags record={turn} words={words} {...edited} />{tools}
    </div>
    {turn.ask && <p className="poplar-turn-line"><b>问</b><span>{prose(turn.ask, words)}</span></p>}
    <p className={`poplar-turn-line poplar-turn-answer${turn.answer ? '' : ' poplar-turn-missing'}`}>
      <b>我的回答</b><span>{turn.answer ? highlight(turn.answer, words) : '没有留下原话'}</span>
    </p>
    {turn.reason && <p className="poplar-turn-line poplar-turn-reason"><b>批改</b><span>{prose(turn.reason, words)}</span></p>}
    {after}
  </li>
}

/** `tools`、`edited`、`after` 都是函数：给一条记录，返回它的操作入口、能不能点开原文、附带的面板（笔记本用）；不给就没有。 */
export function TurnList({ turns = [], words = [], tools = null, edited = null, after = null }) {
  return <ol className="poplar-turns">{turns.map((turn, index) => <Turn
    key={turn.seq !== undefined ? `${turn.seq}:${turn.index ?? 0}` : index} turn={turn} words={words}
    tools={tools?.(turn) ?? null} edited={edited?.(turn) ?? null} after={after?.(turn) ?? null} />)}</ol>
}

/** 问题拆解里有没有搜索词：有的话这块默认就展开，高亮才看得见。 */
function breakdownHit(recital, words) {
  return words.some((word) => (recital.corrections ?? []).some((item) =>
    String(item.quote ?? '').toLowerCase().includes(word) || String(item.note ?? '').toLowerCase().includes(word)))
}

/**
 * 一次收尾复述。学员口述的原文常显；「问题拆解」是逐句批改（原句 → 判定 → 批改），点按钮才展开。
 * 一次学习可以复述几次，没通过的也记着：第几次、过没过都标出来。
 * `tools` 是卡片右上角的操作入口（笔记本里的标记、编辑、隐藏），`onEdited` 让「已编辑」小旗能点开，
 * `after` 是卡片底下附带的面板（打标记、对照原文）；日历三个都不给。
 */
export function RecitalBody({ recital, words = [], tools = null, onEdited, expanded = false, after = null }) {
  const [open, setOpen] = useState(() => breakdownHit(recital, words))
  const corrections = recital.corrections ?? []
  return <div className="poplar-recital" data-hidden={recital.hidden || undefined}>
    <div className="poplar-turn-head">
      <span className="poplar-turn-kind">收尾复述{recital.round > 1 ? ` · 第 ${recital.round} 次` : ''}</span>
      <VerdictTag verdict={recital.verdict} />
      <span className="poplar-recital-passed" data-passed={recital.passed || undefined}>{recital.passed ? '通过' : '未通过'}</span>
      {recital.backfill && <span className="poplar-turn-flag" title="这次复述是后来追记的">补录</span>}
      <RecordFlags record={recital} words={words} onEdited={onEdited} expanded={expanded} />{tools}
    </div>
    {recital.ask && <p className="poplar-turn-line"><b>问</b><span>{prose(recital.ask, words)}</span></p>}
    <p className="poplar-turn-line poplar-turn-answer"><b>我的口述</b><span>{highlight(recital.answer, words)}</span></p>
    {corrections.length > 0 && <>
      <button type="button" className="poplar-recital-toggle" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        {open ? '收起问题拆解' : '查看问题拆解'}
      </button>
      {open && <ol className="poplar-corrections">{corrections.map((item, index) => <li key={index} data-verdict={item.verdict || undefined}>
        <blockquote className="poplar-correction-quote">{highlight(item.quote, words)}</blockquote>
        <p className="poplar-correction-note"><VerdictTag verdict={item.verdict} /><span>{prose(item.note, words)}</span></p>
      </li>)}</ol>}
    </>}
    {recital.note && <p className="poplar-turn-line poplar-turn-reason"><b>整段批注</b><span>{prose(recital.note, words)}</span></p>}
    {after}
  </div>
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inlineMd(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}

/** 回顾文档的极简渲染：标题、列表、加粗；表格等复杂结构按普通段落展示。 */
export function reviewHtml(text) {
  const out = []
  let inList = false
  for (const line of String(text ?? '').split('\n')) {
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const bullet = /^[-*]\s+(.*)$/.exec(line)
    const ordered = /^\d+\.\s+(.*)$/.exec(line)
    if (heading) {
      if (inList) { out.push('</ul>'); inList = false }
      out.push(`<h4>${inlineMd(heading[1])}</h4>`)
    } else if (bullet || ordered) {
      if (!inList) { out.push('<ul>'); inList = true }
      out.push(`<li>${inlineMd((bullet || ordered)[1])}</li>`)
    } else if (!line.trim()) {
      if (inList) { out.push('</ul>'); inList = false }
    } else {
      if (inList) { out.push('</ul>'); inList = false }
      out.push(`<p>${inlineMd(line)}</p>`)
    }
  }
  if (inList) out.push('</ul>')
  return out.join('')
}

/** 一道题的 history 归档：机制画板（点击原尺寸）+ 完整知识回顾（折叠）。 */
export function ArchiveCard({ heading, archive, onZoom }) {
  const source = archive.canvas_svg ? `data:image/svg+xml;utf8,${encodeURIComponent(archive.canvas_svg)}` : ''
  return <section className="poplar-archive">
    <h5>{heading}</h5>
    {source
      ? <button type="button" className="poplar-canvas-frame" title="点击查看原尺寸画板" onClick={() => onZoom({ src: source, alt: heading })}>
        <img src={source} alt={heading} />
      </button>
      : <p className="poplar-notice">{archive.canvas_error || '这个归档没有画板。'}</p>}
    {archive.review && <details>
      <summary>展开完整知识回顾</summary>
      <div className="poplar-archive-review" dangerouslySetInnerHTML={{ __html: reviewHtml(archive.review) }} />
    </details>}
  </section>
}
