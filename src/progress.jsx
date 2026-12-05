import React, { useEffect, useState } from 'react'

export function currentTask(progress) {
  const learning = progress.active[0]
  if (learning) {
    const { verdicts, since, relearning } = learning
    const detail = verdicts > 0 ? `已记录 ${verdicts} 次判定` : '待记录首次判定'
    return { ...learning, action: relearning ? '继续重学' : '继续学习', why: since ? `${since} 开始 · ${detail}` : detail }
  }
  const retest = progress.queue[0]
  return retest ? { ...retest, action: retest.kind === '进行中' ? '继续复测' : '开始复测' } : null
}

export function nodesForQuestion(graph, question) {
  if (!question) return []
  return graph.nodes.filter((node) => node.questions.includes(question)).map((node) => node.id)
}

export function ProgressView({ data, openGraph, returnToChat }) {
  const { progress, graph, mapSummary } = data
  const task = currentTask(progress)
  const [copiedQuestion, setCopiedQuestion] = useState(null)
  const [copyError, setCopyError] = useState(null)
  useEffect(() => {
    setCopiedQuestion(null)
    setCopyError(null)
  }, [task?.question, task?.action])

  async function copyTask() {
    const command = task.action.includes('复测') ? `复测 ${task.question}` : `${task.action} ${task.question}`
    try {
      await navigator.clipboard.writeText(command)
      setCopiedQuestion(task.question)
      setCopyError(null)
    } catch {
      setCopyError(`请在对话里输入「${command}」。`)
    }
  }

  const today = new Date(`${progress.today}T12:00:00`)
  const days = Number.isNaN(today.getTime()) ? [] : Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - 6 + index)
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const events = (progress.activity ?? []).filter((item) => item.day === day)
    return { day, learn: events.some((item) => item.type === 'question.begin'), closed: events.filter((item) => item.type === 'question.close').length, review: events.some((item) => item.type === 'question.retest' || item.type === 'srs.grade') }
  })

  return <div className="poplar-progress">
    <section className="poplar-progress-section poplar-activity">
      <div className="poplar-row"><h3>最近 7 天</h3><small>学习足迹</small></div>
      <div className="poplar-activity-grid">{days.map((day) => <div className="poplar-activity-day" key={day.day}>
        <small>{day.day.slice(5)}</small><span data-active={day.learn}>学</span><span data-active={day.review}>复</span>
        <small>{day.closed ? `闭环 ${day.closed}` : '—'}</small>
      </div>)}</div>
      {days.length === 0 && <p>学习日期不可用，请稍后重试。</p>}
      <p>学：开始题目；复：记录复测或白杨闪卡评分。闭环不等于复测通过。</p>
      <p>{progress.activityIncomplete ? '历史读取不完整，空白不代表没有学习。' : '空白表示未记录；Obsidian 独立复习可能不显示。'}</p>
    </section>
    {task ? <section className="poplar-next">
      <div className="poplar-row"><h3>{task.action}</h3><small>{progress.today}</small></div>
      <strong className="poplar-question">{task.question}{task.title ? ` · ${task.title}` : ''}</strong>
      {task.why && <p>{task.why}</p>}
      <div className="poplar-actions">
        <button type="button" className="poplar-action poplar-action-primary" onClick={copyTask}>复制续学指令</button>
        {nodesForQuestion(graph, task.question).length > 0 && <button type="button" className="poplar-action" onClick={() => openGraph(task.question)}>查看相关图谱</button>}
      </div>
      {copiedQuestion === task.question && <p role="status">已复制。回到对话后粘贴并发送。</p>}
      {copyError && <p role="status">{copyError}</p>}
      {returnToChat && <button type="button" className="poplar-text-action" onClick={returnToChat}>回到对话</button>}
    </section> : <section className="poplar-next">
      <div className="poplar-row"><h3>今日学习</h3><small>{progress.today}</small></div>
      <p>{progress.canBegin ? '可以在对话里选择领域，开始下一题。' : mapSummary.complete
        ? '补齐已学机制的图谱缺口后开放新题。' : '完成学科地图审定后开放新题。'}</p>
    </section>}

    <section className="poplar-progress-section">
      <div className="poplar-row"><h3>今日复测</h3><small>{progress.queue.length} 道</small></div>
      {progress.queue.length > 0 ? <ul className="poplar-retest">
        {progress.queue.map((item) => <li key={item.question} className="poplar-row">
          <span>{item.question}</span><small data-retest={item.kind}>{item.kind}</small>
        </li>)}
      </ul> : <p>今天没有排定的复测。</p>}
    </section>

    {progress.paused?.length > 0 && <section className="poplar-progress-section">
      <div className="poplar-row"><h3>暂存的任务</h3><small>{progress.paused.length} 项</small></div>
      <ul className="poplar-retest">{progress.paused.map((item) => <li key={`${item.question}:${item.mode}`}>
        <div className="poplar-row"><strong>{item.question}</strong><small>{item.mode === 'retest' ? '复测' : '学习'}</small></div>
        <p>继续位置：{item.checkpoint.next_point}</p>
      </li>)}</ul>
      <p>在对话中说「恢复」并指定题号即可继续。</p>
    </section>}

    <section className="poplar-progress-section">
      <div className="poplar-row"><h3>核心题完成</h3><small>{progress.completion.passed} / {progress.completion.core}</small></div>
      <progress className="poplar-completion" aria-label="核心题完成度" value={progress.completion.passed} max={progress.completion.core || 1} />
      <details className="poplar-domains">
        <summary>各领域进度</summary>
        <ul>{progress.domains.map((domain) => <li key={domain.id} className="poplar-row">
          <span>{domain.name}</span><small>{domain.passed} / {domain.core}</small>
        </li>)}</ul>
      </details>
    </section>
  </div>
}
