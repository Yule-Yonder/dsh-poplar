import React, { useState } from 'react'

export function DomainReview({ sessionId, record, setRecord, core }) {
  const domain = record.new_domain || { name: '', prefix: '', title: '', tier: '普通', kind: '深挖' }
  const [proposal, setProposal] = useState(null)
  const [directory, setDirectory] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  function change(key, value) { setRecord({ ...record, new_domain: { ...domain, [key]: value } }); setProposal(null); setNotice('') }
  async function run(action) {
    setBusy(true); setNotice('')
    try {
      const url = new URL('study/api/expansion', document.baseURI); url.searchParams.set('sessionId', sessionId)
      const body = { action, domain }
      if (action === 'prepare-domain') Object.assign(body, { fingerprint: proposal.fingerprint, transaction_dir: directory.trim() })
      const result = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) }).then(r => r.json())
      if (!result.ok) throw new Error(result.error?.message || result.error || '操作失败')
      if (action === 'preview-domain') { setProposal(result.data); setNotice('预览已生成，请核对领域与首题。') }
      else setNotice('已准备离线事务，正式题库尚未改变。关闭 dsh、Obsidian 等写入程序后再执行以下命令。')
    } catch (error) { setNotice(`操作未完成：${error.message}。请检查事务目录及状态，避免重复执行。`) } finally { setBusy(false) }
  }
  return <details><summary>提议建立新领域</summary><p>新领域需要先指定一道首题。请先与 AI 比较放入已有领域和新建领域的利弊；此处仅准备离线事务。</p>
    <p><label>领域名称 <input value={domain.name} onChange={e => change('name', e.target.value)} /></label>{' '}<label>题号前缀（至少两个大写字母） <input value={domain.prefix} onChange={e => change('prefix', e.target.value)} /></label></p>
    <p><label>首题题干 <input value={domain.title} onChange={e => change('title', e.target.value)} /></label>{' '}<label>层级 <select value={domain.tier} onChange={e => change('tier', e.target.value)}>{['核心','普通','自查'].map(x => <option key={x}>{x}</option>)}</select></label>{' '}<label>类型 <select value={domain.kind} onChange={e => change('kind', e.target.value)}>{['基础','深挖','场景'].map(x => <option key={x}>{x}</option>)}</select></label></p>
    <button type="button" disabled={busy} onClick={() => run('preview-domain')}>预览新领域</button>
    {proposal && <div><p>领域：{proposal.name}；首题编号：{proposal.question_id}；题干：{domain.title}；层级：{domain.tier}。核心题总数预计：{core} → {core + (domain.tier === '核心' ? 1 : 0)}。</p>
      <label>学习库外的全新事务目录 <input value={directory} onChange={e => setDirectory(e.target.value)} /></label>{' '}<button type="button" disabled={busy || !directory.trim()} onClick={() => { if (window.confirm('确认此领域与首题，准备离线事务？正式题库此时不会改变。')) run('prepare-domain') }}>确认并准备离线事务</button>
      <p>准备成功后关闭 dsh、Obsidian 等写入程序，在学习库根目录的 PowerShell 执行：</p><pre>{`$env:PYTHONPATH = (Resolve-Path .\\_ai).Path\n'${JSON.stringify({ transaction_dir: directory.trim() }).replaceAll("'", "''")}' | .\\.venv\\Scripts\\python.exe -m tutor.expansion_cli apply`}</pre>
    </div>}{notice && <p role="status">{notice}</p>}
  </details>
}
