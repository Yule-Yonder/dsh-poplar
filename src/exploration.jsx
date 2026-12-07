import React, { useEffect, useState } from 'react'
import { CandidateReview } from './candidate-review.jsx'
import { DomainReview } from './domain-review.jsx'

export function Exploration({ sessionId, onClose, core }) {
  const [records, setRecords] = useState([])
  const [record, setRecord] = useState(() => { try { return JSON.parse(sessionStorage.getItem(`poplar-exploration-draft:${sessionId}`) || 'null') } catch { return null } })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { try { if (record) sessionStorage.setItem(`poplar-exploration-draft:${sessionId}`, JSON.stringify(record)); else sessionStorage.removeItem(`poplar-exploration-draft:${sessionId}`) } catch {} }, [sessionId, record])
  async function call(action, input = {}) {
    const url = new URL('study/api/exploration', document.baseURI)
    url.searchParams.set('sessionId', sessionId)
    const response = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...input }), signal: AbortSignal.timeout(35000) })
    const result = await response.json()
    if (!result.ok) throw new Error(typeof result.error === 'string' ? result.error : result.error?.message || '操作失败')
    return result.result
  }
  async function refresh() { try { setRecords(await call('list')) } catch (error) { setNotice(error.message) } }
  useEffect(() => { refresh() }, [sessionId])
  async function save() {
    setBusy(true)
    try { await call('save', { record }); setRecord(null); await refresh(); setNotice('已保存探索记录。') } catch (error) { setNotice(error.message) } finally { setBusy(false) }
  }
  async function remove(item) {
    if (!window.confirm(`确定删除探索记录“${item.title}”吗？`)) return
    setBusy(true)
    try { await call('delete', { id: item.id, revision: item.revision }); if (record?.id === item.id) setRecord(null); await refresh(); setNotice('已删除探索记录。') } catch (error) { setNotice(error.message) } finally { setBusy(false) }
  }
  async function copyPrompt(resume = false) {
    const context = resume && record ? `\n续接探索：${record.title}\n已有摘要：${record.summary || '暂无'}\n请先核对摘要，与我确认从哪里继续。` : ''
    const prompt = `请与我共同探索补充学习内容。先让我选择自行提出方向，或请你推荐现有学习路线的缺口或相关新领域。默认讨论式，按需直接讲解；对照现有题库，候选题入库前由我整批审核；探索结束时询问是否保存。请不要修改当前学习进度。\n当我要求整理候选题时，请输出纯 JSON 数组，每项包含 section_id（已有专题编号）、title（单行题干）、tier（核心/普通/自查）、type（基础/深挖/场景）、followups（单行文字）、tags（单行文字）、reason（层级理由）、source（来源和版本）；所有字段均为字符串。题干、追问和标签不含换行或竖线。请根据实际题库查证专题编号，不确定时先询问，不编造。若需新领域请说明归入已有领域与新建领域的利弊，并建议领域名称、未占用的大写英文前缀和一道首题，由我审核。${context}`
    try { await navigator.clipboard.writeText(prompt); setNotice('已复制，请在独立会话中粘贴并发送。') } catch { setNotice('复制失败，请手动在独立会话中说明要探索补充学习内容。') }
  }
  return <div className="poplar-exploration" aria-label="追加学习知识">
    <p className="poplar-exploration-intro">在<strong>工作目录为学习库的独立会话</strong>中粘贴探索指令，与 AI 共同探索；当前学习会话不会被替换。编辑中的内容临时保留在本浏览器，完成后请保存或放弃。</p>
    <section className="poplar-exploration-step">
      <h4><i>1</i>复制探索指令</h4>
      <p>指令包含探索流程约定与候选题 JSON 格式要求，发给独立会话即可开始。</p>
      <button type="button" className="poplar-action poplar-action-primary" onClick={() => copyPrompt(false)}>复制探索指令</button>
    </section>
    <section className="poplar-exploration-step">
      <h4><i>2</i>编辑探索记录</h4>
      {!record && <p>探索讨论完成后，新建记录把候选题与领域草稿整理进来。</p>}
      <button type="button" className="poplar-action" disabled={!!record} onClick={() => { setRecord({ title: '', summary: '', status: '探索中' }); setNotice('') }}>新建记录</button>
      {record && <div className="poplar-exploration-editor">
        <p><label>标题 <input value={record.title || ''} maxLength={200} onChange={e => setRecord({ ...record, title: e.target.value })} /></label></p>
        <p><label>探索摘要与下次续接点<br /><textarea rows={6} value={record.summary || ''} onChange={e => setRecord({ ...record, summary: e.target.value })} /></label></p>
        <div className="poplar-exploration-actions">
          <button type="button" className="poplar-action" onClick={() => copyPrompt(true)}>复制摘要续接指令</button>
          <button type="button" className="poplar-action poplar-action-primary" disabled={busy || !record.title.trim()} onClick={save}>保存记录</button>
          <button type="button" className="poplar-action poplar-action-danger" onClick={() => setRecord(null)}>放弃未保存修改</button>
        </div>
        <CandidateReview sessionId={sessionId} record={record} setRecord={setRecord} />
        <DomainReview sessionId={sessionId} record={record} setRecord={setRecord} core={core} />
      </div>}
    </section>
    <section className="poplar-exploration-step">
      <h4><i>3</i>已保存的探索</h4>
      {records.length === 0 && <p>暂无记录。</p>}
      {records.map(item => <div key={item.id} className="poplar-exploration-item">
        <strong>{item.title}</strong>
        <span className="poplar-exploration-item-actions">
          <button type="button" className="poplar-action" disabled={!!record} onClick={() => { setRecord(item); setNotice('') }}>继续整理</button>
          <button type="button" className="poplar-action poplar-action-danger" disabled={busy || !!record} onClick={() => remove(item)}>删除</button>
        </span>
      </div>)}
    </section>
    {notice && <p role="status">{notice}</p>}
  </div>
}
