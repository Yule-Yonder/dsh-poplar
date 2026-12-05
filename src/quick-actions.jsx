import React, { useState } from 'react'
import { quickOptions, quickPrompt } from './quick-prompts.js'

export function QuickActions({ progress, inputActions, useInput }) {
  const input = useInput(state => state)
  const [notice, setNotice] = useState('')
  function insert(action) {
    if (input.phase !== 'plain' || input.draft.trim() || input.attachmentIds.length || input.occurrences.length) {
      setNotice('请先发送或清空当前输入内容，再使用快捷指令。')
      return
    }
    if (!inputActions.insertText(quickPrompt(action, progress), inputActions.captureInsertion())) {
      setNotice('输入框暂时不可用，请稍后重试。')
      return
    }
    setNotice('已填入输入框，请检查后自行发送。')
  }
  const options = quickOptions(progress)
  const buttons = items => items.map(([action, label]) => <button type="button" key={action} onClick={() => insert(action)}>{label}</button>)
  return <section className="poplar-quick-actions" aria-label="学习快捷指令">
    <div className="poplar-quick-heading"><strong>学习快捷指令</strong><small>生成指令 · 自行发送</small></div>
    <div className="poplar-quick-grid">{buttons(options.primary)}</div>
    {options.learning.length > 0 && <><div className="poplar-quick-subtitle">学习中</div><div className="poplar-quick-grid">{buttons(options.learning)}</div></>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
