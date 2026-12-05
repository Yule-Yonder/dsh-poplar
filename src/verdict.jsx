import React from 'react'
import styles from './verdict.css'
import { verdictCards } from './verdict-data.js'

function VerdictTurn({ turn, useChat }) {
  const snapshot = useChat((value) => value)
  const blocks = snapshot.locations.getTurn(turn.turn).map((key) => snapshot.nodes.get(key))
    .filter((node) => node?.kind === 'tool-call').map((node) => node.data.root)
    .filter((root) => root?.kind === 'tool-result' && ['study_verdict', 'study_retest'].includes(root.name) && !root.isError)
  const cards = verdictCards(blocks)
  return <>{cards.map(({ block, result }) => {
    return <section key={block.callId} className="poplar-verdict" aria-label="学习判定">
      <div className="poplar-verdict-header"><strong>{result.retest ? '复测判定' : '学习判定'}</strong><span>{result.question}</span></div>
      {result.records.map((record, index) => <div className="poplar-verdict-row" key={index}>
        <div><strong data-verdict={record.verdict}>{record.verdict}</strong><span>{record.kind}{record.point && record.point !== '主问' ? ` · ${record.point}` : ''}</span></div>
        {record.reason && <p>{record.reason}</p>}
      </div>)}
    </section>
  })}</>
}

export function registerVerdict(ctx) {
  ctx.effect(() => {
    const sheet = document.createElement('style')
    sheet.textContent = styles
    document.head.append(sheet)
    return () => sheet.remove()
  }, '白杨判定样式')
  ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register(
    { name: 'conversation.chat.turnTail', id: 'dsh-poplar.verdict-card' }, VerdictTurn,
  )), '白杨判定卡片')
}
