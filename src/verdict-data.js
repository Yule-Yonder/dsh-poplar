export function readVerdictResult(block) {
  if (block.isError || block.content?.length !== 1 || block.content[0]?.type !== 'text') return null
  try {
    const result = JSON.parse(block.content[0].text)
    if (result?.ok !== true || !result.data?.question) return null
    const question = result.data.question
    const records = block.name === 'study_verdict'
      ? question.attempt?.verdicts?.slice(-1)
      : [question.retest?.main, ...(question.retest?.followups ?? [])].filter(Boolean)
    const safe = (records ?? []).filter((item) => ['正确', '部分正确', '错误'].includes(item?.verdict))
    return safe.length ? { question: question.question, records: safe, retest: block.name === 'study_retest' } : null
  } catch { return null }
}

// 引擎尚未提供复测批次标识，保留各次结果以免误隐藏独立复测。
export function verdictCards(blocks) {
  return blocks.map((block) => ({ block, result: readVerdictResult(block) })).filter(({ result }) => result)
}
