import React, { useState } from 'react'

export function NextTasks({ progress, onResume, pending }) {
  const [notice, setNotice] = useState('')
  const tasks = [
    ...(progress.paused ?? []).map(item => ({ key: `paused:${item.mode}:${item.question}`, question: item.question, label: item.mode === 'retest' ? '暂存复测' : '暂存学习', detail: item.mode === 'retest' ? '恢复后继续复测' : item.checkpoint?.next_point, original: item })),
    ...(progress.queue ?? []).filter(item => !(progress.paused ?? []).some(paused => paused.mode === 'retest' && paused.question === item.question)).map(item => ({ key: `retest:${item.question}`, question: item.question, label: item.kind === '进行中' ? '继续复测' : '待复测', detail: item.why, command: `复测 ${item.question}` })),
  ]
  async function copy(command) {
    try { await navigator.clipboard.writeText(command); setNotice('已复制，请粘贴到对话中发送。') }
    catch { setNotice(`请在对话中输入「${command}」。`) }
  }
  const row = item => <div className="poplar-next-task" key={item.key}>
    <div><strong>{item.question}</strong><small>{item.label}</small>{item.detail && <p>{item.detail}</p>}</div>
    {item.original ? <button type="button" disabled={pending || !onResume} onClick={() => onResume(item.original)} aria-label={`恢复 ${item.question}`}>恢复 ↗</button> : <button type="button" onClick={() => copy(item.command)} aria-label={`复制 ${item.question} 的复测指令`}>复制 ↗</button>}
  </div>
  return <section className="poplar-next-tasks" aria-label="接下来要做">
    <div className="poplar-section-title"><strong>接下来要做</strong><span>{tasks.length} 项</span></div>
    {tasks.length ? <>{tasks.slice(0, 2).map(row)}{tasks.length > 2 && <details><summary>查看其余 {tasks.length - 2} 项</summary>{tasks.slice(2).map(row)}</details>}</> : <p className="poplar-next-empty">暂无待复测或暂存任务</p>}
    {notice && <p className="poplar-next-notice" role="status">{notice}</p>}
  </section>
}
