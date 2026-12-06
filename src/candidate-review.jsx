import React, { useState } from 'react'
import { parseCandidates } from './candidate-import.js'

const empty = () => ({ section_id: '', title: '', tier: '普通', type: '深挖', followups: '', tags: '' })
export function CandidateReview({ sessionId, record, setRecord }) {
  const [preview, setPreview] = useState(null)
  const [directory, setDirectory] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [importText, setImportText] = useState('')
  const candidates = record.candidates || []
  function update(items) { setRecord({ ...record, candidates: items }); setPreview(null); setNotice('') }
  async function run(action, input) {
    setBusy(true); setNotice('')
    try {
      const url = new URL('study/api/expansion', document.baseURI); url.searchParams.set('sessionId', sessionId)
      const response = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...input }), signal: AbortSignal.timeout(120000) })
      const result = await response.json()
      if (!result.ok) throw new Error(result.error?.message || result.error || '操作失败')
      if (action === 'preview') { setPreview(result.data); setNotice('预览完成，请逐项检查。') }
      else setNotice('离线事务已准备。请关闭 dsh 和 Obsidian，再按下方步骤在终端执行；此时尚未入库。')
    } catch (error) { setNotice(`操作未完成：${error.message}。请检查事务目录及状态，避免重复执行。`) } finally { setBusy(false) }
  }
  function field(index, key, value) { update(candidates.map((item, i) => i === index ? { ...item, [key]: value } : item)) }
  function importCandidates() {
    try { const parsed = parseCandidates(importText); update([...candidates, ...parsed]); setImportText(''); setNotice(`已导入 ${parsed.length} 道候选题，请检查并保存记录。`) } catch (error) { setNotice(error.message) }
  }
  return <section><h4>候选题整批审核</h4><p>可增删和调整题目；此处选择已有专题；新增领域请使用下方入口。专题编号请参考学科地图。编辑后请保存探索记录。</p>
    <details><summary>粘贴 AI 生成的候选题 JSON</summary><label>候选题数组<br /><textarea rows={6} value={importText} onChange={e => setImportText(e.target.value)} /></label><br /><button type="button" onClick={importCandidates}>校验并追加候选题</button></details>
    {candidates.map((item, i) => <fieldset key={i}><legend>候选题 {i + 1}</legend>
      <label>专题编号 <input value={item.section_id} onChange={e => field(i, 'section_id', e.target.value)} /></label>{' '}
      <label>题干 <input value={item.title} onChange={e => field(i, 'title', e.target.value)} /></label>{' '}
      <label>层级 <select value={item.tier} onChange={e => field(i, 'tier', e.target.value)}>{['核心','普通','自查'].map(x => <option key={x}>{x}</option>)}</select></label>{' '}
      <label>类型 <select value={item.type} onChange={e => field(i, 'type', e.target.value)}>{['基础','深挖','场景'].map(x => <option key={x}>{x}</option>)}</select></label>{' '}
      <label>追问 <input value={item.followups} onChange={e => field(i, 'followups', e.target.value)} /></label>{' '}
      <label>标签 <input value={item.tags} onChange={e => field(i, 'tags', e.target.value)} /></label>{' '}
      <label>层级理由 <input value={item.reason || ''} onChange={e => field(i, 'reason', e.target.value)} /></label>{' '}
      <label>来源与版本 <input value={item.source || ''} onChange={e => field(i, 'source', e.target.value)} /></label>{' '}
      <button type="button" onClick={() => update(candidates.filter((_, n) => n !== i))}>移除</button>
    </fieldset>)}
    <button type="button" onClick={() => update([...candidates, empty()])}>添加候选题</button>{' '}
    <button type="button" disabled={busy || !candidates.length} onClick={() => run('preview', { candidates })}>预览入库影响</button>
    {preview && <div><p>核心题总数：{preview.core_before} → {preview.core_after}。请核对题干、归属、层级和重复项；预览只检查完全相同题干，还需人工判断相近题。</p><ul>{preview.candidates.map(item => <li key={item.id}>{item.id} · {item.section_id} · {item.tier} · {item.title}{item.exact_matches.length ? `（已有相同题：${item.exact_matches.join('、')}）` : ''}</li>)}</ul>
      <label>学习库外的全新事务目录 <input value={directory} onChange={e => setDirectory(e.target.value)} placeholder="填写绝对路径" /></label>{' '}
      <button type="button" disabled={busy || !directory.trim() || preview.candidates.some(x => x.exact_matches.length)} onClick={() => { if (window.confirm('确认以上候选题，准备离线事务？正式题库此时不会改变。')) run('prepare', { candidates, fingerprint: preview.fingerprint, transaction_dir: directory.trim() }) }}>确认并准备离线事务</button>
      <p>准备成功后，关闭 dsh 和 Obsidian；在学习库根目录的 PowerShell 中设置 PYTHONPATH 为 _ai，运行以下命令。执行前请检查目录及命令；完成后重开应用核对题库。</p>
      <pre>{`$env:PYTHONPATH = (Resolve-Path .\\_ai).Path\n'${JSON.stringify({ transaction_dir: directory.trim() }).replaceAll("'", "''")}' | .\\.venv\\Scripts\\python.exe -m tutor.expansion_cli apply`}</pre>
    </div>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
