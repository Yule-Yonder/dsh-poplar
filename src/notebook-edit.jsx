import React, { useEffect, useRef, useState } from 'react'

/**
 * 笔记本里学员自己的操作：给整道题或一张卡打标记、隐藏（学员眼里的「删除」）、改卡上的文字。
 * 每个操作只往学习日志追加一条事件（走 study/api/notebook/edit），学习状态不变；
 * 这里只管草稿和界面状态，对象和文字合不合规由引擎把关。
 */

/** 一点就行的常用标记；别的标记学员自己起名。 */
export const QUICK_MARKS = ['重点', '易错', '待复习']

/** 一类记录上能改的文字，和界面上的叫法。逐句批改的批注另算，见 editableFields。 */
const FIELDS = {
  verdict: [['ask', '问'], ['answer', '我的回答'], ['reason', '批改']],
  hint: [['note', '提示内容']],
  recital: [['ask', '问'], ['answer', '我的口述'], ['note', '整段批注']],
  note: [['note', '备注']],
}
const CORRECTION = /^corrections\.(\d+)\.note$/

/** 一条记录的键：事件序号，复测事件里的判定再带第几条。 */
export const recordKey = (record) => `${record.seq}:${record.index ?? 0}`

/** 这类记录上能改的几段文字。收尾复述的每条逐句批改的批注也在里面（corrections.3.note）。 */
export function editableFields(kind, record) {
  const fields = [...FIELDS[kind]]
  if (kind === 'recital') {
    (record.corrections ?? []).forEach((_item, number) => fields.push([`corrections.${number}.note`, `批注 ${number + 1}`]))
  }
  return fields
}

/** 记录上一段文字现在显示的样子（改过就是改过之后的）。 */
export function fieldText(record, field) {
  const hit = CORRECTION.exec(field)
  return hit ? String(record.corrections?.[Number(hit[1])]?.note ?? '') : String(record[field] ?? '')
}

/** 改文字的表单里，一段文字旁边的说明：批注带上它评的那一句。 */
function fieldHint(record, field) {
  const hit = CORRECTION.exec(field)
  return hit ? `评的是这句：${record.corrections?.[Number(hit[1])]?.quote ?? ''}` : ''
}

/** 往学习日志追加一条标注事件。引擎的拒绝原样带出，这里不重试：写操作重试可能写两次。 */
export async function send(sessionId, body) {
  const url = new URL('study/api/notebook/edit', document.baseURI)
  url.searchParams.set('sessionId', sessionId)
  const response = await fetch(url, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(35000),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || !result.ok) {
    const error = new Error(result.error?.message || '没有保存上，请再试一次。')
    error.code = result.error?.code
    throw error
  }
  return result.data
}

/** 卡片右上角的三个入口。平时不显眼，鼠标移到卡上或键盘进去才出来；触屏没有悬停，常显。 */
export function CardTools({ onMark, onEdit, onHide, hidden, disabled, open }) {
  return <span className="poplar-record-tools">
    <button type="button" data-marks-trigger="1" data-open={open || undefined} disabled={disabled} title="给这条记录打标记" onClick={onMark}>标记</button>
    {onEdit && <button type="button" disabled={disabled} title="改这条记录上的文字" onClick={onEdit}>编辑</button>}
    <button type="button" data-hidden={hidden || undefined} disabled={disabled}
      title={hidden ? '回到笔记本和日历里' : '从笔记本和日历里隐藏，随时能恢复'} onClick={onHide}>{hidden ? '恢复' : '隐藏'}</button>
  </span>
}

/**
 * 打标记：常用的一点就行，自己起的写下来再加；一次给全，点「保存」才写。
 * `known` 是笔记本里已经用过的标记，列出来方便沿用。点到面板外面等于取消。
 */
export function MarksEditor({ current, known, busy, onSave, onClose }) {
  const [draft, setDraft] = useState(() => [...current])
  const [typed, setTyped] = useState('')
  const ref = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const outside = (event) => {
      // 「标记」按钮本身不算外面：开着的时候再点一下，是收起，不是收起又打开。
      if (ref.current && !ref.current.contains(event.target) && !event.target.closest?.('[data-marks-trigger]')) close.current()
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [])
  const toggle = (mark) => setDraft((list) => (list.includes(mark) ? list.filter((item) => item !== mark) : [...list, mark]))
  const add = () => {
    const mark = typed.trim()
    if (mark && draft.length < 6 && !draft.includes(mark)) setDraft((list) => [...list, mark])
    setTyped('')
  }
  const custom = draft.filter((mark) => !QUICK_MARKS.includes(mark))
  const used = known.filter((mark) => !QUICK_MARKS.includes(mark) && !draft.includes(mark))
  const chip = (mark, pressed, title) => <button key={mark} type="button" className="poplar-notebook-chip" aria-pressed={pressed}
    title={title} disabled={busy} onClick={() => toggle(mark)}>{mark}</button>
  return <div className="poplar-marks-editor" ref={ref} role="group" aria-label="打标记">
    <div className="poplar-notebook-chips">
      {QUICK_MARKS.map((mark) => chip(mark, draft.includes(mark), '再点一下去掉'))}
      {custom.map((mark) => chip(mark, true, '再点一下去掉'))}
      {used.map((mark) => chip(mark, false, '笔记本里用过的标记'))}
    </div>
    <div className="poplar-marks-add">
      <input type="text" aria-label="新标记" placeholder="自己起一个标记，回车添加" maxLength={12} value={typed} disabled={busy || draft.length >= 6}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); add() }
          if (event.key === 'Escape') close.current()
        }} />
      <button type="button" disabled={busy || !typed.trim() || draft.length >= 6} onClick={add}>添加</button>
    </div>
    <div className="poplar-editor-actions">
      <span>{draft.length} / 6</span>
      <button type="button" disabled={busy} onClick={close.current}>取消</button>
      <button type="button" className="poplar-action-primary" disabled={busy} onClick={() => onSave(draft)}>
        {busy ? '保存中…' : '保存'}
      </button>
    </div>
  </div>
}

/**
 * 改一条记录上的文字。判定、过没过是引擎的状态，这里改不了，只列能改的文字。
 * 点「保存」把改动过的几段依次写进去；原文留在学习日志里，随时能恢复。
 */
export function RecordEditor({ kind, record, busy, onSave, onCancel }) {
  const fields = editableFields(kind, record)
  const [draft, setDraft] = useState(() => Object.fromEntries(fields.map(([field]) => [field, fieldText(record, field)])))
  const changed = fields.filter(([field]) => draft[field] !== fieldText(record, field))
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  useEffect(() => {
    const escape = (event) => { if (event.key === 'Escape' && !busy) cancel.current() }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [busy])
  return <form className="poplar-record-editor" aria-label="改文字"
    onSubmit={(event) => { event.preventDefault(); if (changed.length && !busy) onSave(Object.fromEntries(changed.map(([field]) => [field, draft[field]]))) }}>
    {fields.map(([field, label]) => {
      const hint = fieldHint(record, field)
      const lines = Math.max(1, ...draft[field].split('\n').map((line) => Math.ceil(line.length / 36)))
      return <label key={field} className="poplar-editor-field">
        <b>{label}{hint && <small>{hint}</small>}</b>
        <textarea value={draft[field]} maxLength={20000} disabled={busy} rows={Math.min(18, lines + 1)}
          onChange={(event) => setDraft((current) => ({ ...current, [field]: event.target.value }))} />
      </label>
    })}
    <p className="poplar-editor-hint">提问和批改里的 **加粗**、`代码` 照 markdown 写，显示时会还原成样式。</p>
    <div className="poplar-editor-actions">
      <button type="button" disabled={busy} onClick={cancel.current}>取消</button>
      <button type="submit" className="poplar-action-primary" disabled={busy || changed.length === 0}>
        {busy ? '保存中…' : changed.length ? `保存 ${changed.length} 处修改` : '保存'}
      </button>
    </div>
  </form>
}

/** 改过的几段文字和它们的原文：对照着看，哪一段想改回去就点「恢复」。 */
export function Originals({ kind, record, busy, onRestore }) {
  const labels = Object.fromEntries(editableFields(kind, record))
  const edited = Object.keys(record.edited ?? {})
  if (!edited.length) return null
  return <div className="poplar-originals" aria-label="原文">
    {edited.map((field) => <div key={field} className="poplar-original">
      <b>{labels[field] ?? field}<span>原文</span></b>
      <p>{record.edited[field] || '（原来没有留下文字）'}</p>
      <button type="button" disabled={busy} onClick={() => onRestore(field)}>恢复这一段</button>
    </div>)}
  </div>
}
