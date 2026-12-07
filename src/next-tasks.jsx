import React from 'react'

export function NextTasks({ progress, onSendTask, onCoaching, pending }) {
  const reviews = (progress.coaching?.reviews ?? []).filter(review => review.state !== 'done')
  const retests = progress.retestTasks ?? progress.queue ?? []
  const paused = progress.paused ?? []
  const pausedRetests = new Set(paused.filter(item => item.mode === 'retest').map(item => item.question))
  const tasks = [
    ...paused.map(item => ({
      key: `paused:${item.mode}:${item.question}`, question: item.question, label: item.mode === 'retest' ? '暂存复测' : '暂存学习',
      detail: item.checkpoint?.next_point, action: { kind: 'resume', question: item.question, mode: item.mode }, button: '恢复',
    })),
    ...retests.filter(item => !pausedRetests.has(item.question)).map(item => ({
      key: `retest:${item.question}`, question: item.question,
      label: item.state === 'waiting' ? '等待复测' : item.state === 'deferred' ? '已顺延' : item.kind === '进行中' ? '继续复测' : '待复测',
      detail: item.why,
      action: !item.state || item.state === 'ready' ? { kind: 'retest', question: item.question } : null,
      button: item.kind === '进行中' ? '继续复测' : '开始复测',
    })),
  ]
  const waiting = progress.coaching?.daysUntilReview
  const row = item => <div className="poplar-next-task" key={item.key}>
    <div><strong>{item.question}</strong><small>{item.label}</small>{item.detail && <p>{item.detail}</p>}</div>
    {item.action && <button type="button" disabled={pending} onClick={() => onSendTask(item.action)} aria-label={`${item.button} ${item.question}`}>{item.button}</button>}
  </div>
  return <section className="poplar-next-tasks" aria-label="学习待办">
    <div className="poplar-section-title"><strong>学习待办</strong><span>{reviews.length + tasks.length} 项</span></div>
    {reviews.map(review => <div className="poplar-next-task poplar-next-task-review" key={review.id}>
      <div><strong>学习方式复盘</strong><small>{review.state === 'draft' ? '待确认' : '待复盘'}</small><p>{review.days[0]} 至 {review.days.at(-1)}</p></div>
      <div className="poplar-next-task-actions">
        <button type="button" disabled={pending} onClick={() => onSendTask({ kind: 'coaching', review })}>
          {review.state === 'draft' || review.id === progress.coaching.activeReviewId ? '继续复盘' : '开始复盘'}
        </button>
        <button type="button" onClick={() => onCoaching(review.id)}>{review.state === 'draft' ? '查看草案' : '详情'}</button>
      </div>
    </div>)}
    {tasks.slice(0, 2).map(row)}
    {tasks.length > 2 && <details><summary>查看其余 {tasks.length - 2} 项</summary>{tasks.slice(2).map(row)}</details>}
    {!reviews.length && !tasks.length && <p className="poplar-next-empty">暂无学习待办</p>}
    {waiting > 0 && !reviews.length && <p className="poplar-next-empty">距下次复盘还有 {waiting} 个实际学习日</p>}
  </section>
}
