import { open } from 'node:fs/promises'
import { join } from 'node:path'

const MAX_BYTES = 2 * 1024 * 1024
const MAX_VERDICTS = 200

/** 计入学习时长估算与近 7 天统计的事件类型：引擎 LEARNING_EVENTS 加复习评分。 */
const ACTIVITY_TYPES = new Set([
  'question.begin', 'question.verdict', 'question.hint', 'question.recite', 'question.close', 'question.retest',
  'question.revert', 'question.attribution', 'question.pass_noncore', 'session.wrap_up', 'srs.grade',
])

/** 只读有限窗口；领域分布和需重学状态由引擎提供，历史取自事件日志。 */
export async function readMastery(directory, status) {
  const result = { domains: status.domains ?? [], relearn: status.relearn ?? [], history: [], historyTruncated: false, historyError: null, activity: [] }
  let file
  try {
    file = await open(join(directory, 'events.jsonl'), 'r')
    const size = (await file.stat()).size
    const start = Math.max(0, size - MAX_BYTES)
    const buffer = Buffer.alloc(size - start)
    const { bytesRead } = await file.read(buffer, 0, buffer.length, start)
    let text = buffer.subarray(0, bytesRead).toString('utf8')
    if (text && !text.endsWith('\n')) { const last = text.lastIndexOf('\n'); text = last < 0 ? '' : text.slice(0, last + 1); result.historyTruncated = true }
    if (start > 0) { const first = text.indexOf('\n'); text = first < 0 ? '' : text.slice(first + 1); result.historyTruncated = true }
    const records = []
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      const data = event.data ?? {}
      // activity 供界面估算今日学习时长：带 at 时间戳的学习事件全量收集（2MiB 尾部窗口必然覆盖当天）。
      // 顺延或空操作的复测没有实际学习发生，沿用既有口径不算。
      const isRetest = event.type === 'question.retest'
      const retestHappened = !isRetest
        || (data.defer !== true && (data.done === true || (Array.isArray(data.verdicts) && data.verdicts.length > 0)))
      // 补录的收尾复述是往历史里追记，不算新的学习活动：引擎重放时也不把它记成学习日。
      const backfilled = event.type === 'question.recite' && data.backfill === true
      if (ACTIVITY_TYPES.has(event.type) && retestHappened && !backfilled) {
        result.activity.push({ day: event.day, type: event.type, at: event.at ?? null, verdict: data.verdict ?? null })
      }
      const verdicts = event.type === 'question.verdict' ? [data] : event.type === 'question.retest' && Array.isArray(data.verdicts) ? data.verdicts : []
      for (const verdict of verdicts) records.push({ question: data.question, day: event.day, at: event.at ?? null, kind: verdict.kind, verdict: verdict.verdict, point: verdict.point ?? '', reason: verdict.reason ?? '', mode: event.type === 'question.retest' ? '复测' : '学习' })
    }
    if (records.length > MAX_VERDICTS) result.historyTruncated = true
    result.history = records.slice(-MAX_VERDICTS).reverse()
  } catch (error) {
    if (error.code !== 'ENOENT') result.historyError = '判定历史暂时无法读取，请稍后重试。'
  } finally { await file?.close() }
  return result
}
