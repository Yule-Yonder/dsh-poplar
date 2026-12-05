import React, { useEffect, useMemo, useState } from 'react'

const states = [
  ['unlearned', '未学'], ['active', '学习中'], ['pending', '待复测'], ['passed', '已通过'], ['relearn', '需重学'],
]

export function Mastery({ sessionId, revision, read }) {
  const [data, setData] = useState(null)
  const [version, setVersion] = useState('')
  const [error, setError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!sessionId) return undefined
    const controller = new AbortController()
    read('version', sessionId, AbortSignal.any([controller.signal, AbortSignal.timeout(35000)])).then((result) => setVersion(result.version)).catch(() => {})
    return () => controller.abort()
  }, [sessionId])
  useEffect(() => {
    if (!sessionId || !revision) return undefined
    const controller = new AbortController()
    setLoading(true)
    read('mastery', sessionId, AbortSignal.any([controller.signal, AbortSignal.timeout(35000)])).then((result) => { if (!controller.signal.aborted) { setData(result); setError('') } }).catch((err) => {
      if (!controller.signal.aborted) setError(err.message || '掌握度暂时无法读取。')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [sessionId, revision, refreshCount])
  const groups = useMemo(() => {
    const items = new Map()
    for (const item of data?.history ?? []) {
      const key = item.question || '未知题目'
      if (!items.has(key)) items.set(key, [])
      items.get(key).push(item)
    }
    return [...items.entries()]
  }, [data])
  return <div className="poplar-mastery">
    <div className="poplar-mastery-intro"><div className="poplar-mastery-intro-row"><strong>学习状态</strong><button type="button" className="poplar-action poplar-mastery-refresh" disabled={loading || !revision} onClick={() => setRefreshCount((count) => count + 1)}>{loading ? '正在刷新…' : '刷新'}</button></div><span>按题库中的核心题统计</span></div>
    {error && <p role="status" className="poplar-notice">{error}{data ? '，当前显示上次读取的数据。' : ''}</p>}
    {!data && !error && <p className="poplar-notice">正在读取掌握度…</p>}
    {data && <>
      {data.domains.length === 0 && <p className="poplar-notice">题库中还没有可统计的领域。</p>}
      <div className="poplar-mastery-domains">{data.domains.map((domain) => <section className="poplar-mastery-domain" key={domain.id}>
        <div className="poplar-row"><strong>{domain.name || domain.id}</strong><small>核心题 {domain.core} 道</small></div>
        <div className="poplar-mastery-bar" aria-hidden="true">{states.map(([key]) => <span key={key} data-state={key} style={{ flexGrow: domain[key] || 0 }} />)}</div>
        <div className="poplar-mastery-counts">{states.map(([key, label]) => <span key={key}><i data-state={key} />{label} {domain[key] ?? 0}</span>)}</div>
      </section>)}</div>
      <section className="poplar-mastery-section"><h3>需重学</h3>{data.relearn.length === 0 ? <p>目前没有需要重学的题目。</p> : data.relearn.map((item) => <article key={item.question} className="poplar-mastery-item">
        <strong>{item.question} {item.title}</strong><p>{item.attribution?.analysis || '尚未记录归因。'}</p>
      </article>)}</section>
      <section className="poplar-mastery-section"><h3>判定记录</h3>
        {data.historyError && <p role="status">{data.historyError}</p>}
        {data.historyTruncated && <p>仅显示最近可读取的判定，较早记录未展示。</p>}
        {!data.historyError && groups.length === 0 && <p>还没有可显示的判定记录。</p>}
        {groups.map(([question, items]) => <details key={question} className="poplar-mastery-history"><summary>{question}<small>{items.length} 条</small></summary>
          <ol>{items.map((item, index) => <li key={index}><div><strong>{item.verdict || '未记录判定'}</strong><small>{item.day || '日期未知'} · {item.mode}{item.kind ? ` · ${item.kind}` : ''}</small></div>{item.point && <p>{item.point}</p>}{item.reason && <p>{item.reason}</p>}</li>)}</ol>
        </details>)}
      </section>
    </>}
    {version && <p className="poplar-mastery-version">白杨 Poplar · {version}</p>}
  </div>
}
