export function parseCandidates(text) {
  let value
  try { value = JSON.parse(text) } catch { throw new Error('JSON 格式无效，请检查后重试。') }
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new Error('请提供 1 到 100 道题组成的 JSON 数组。')
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`第 ${index + 1} 题必须是对象。`)
    const { section_id, title, tier, type, followups = '', tags = '', reason = '', source = '' } = item
    if (typeof section_id !== 'string' || !section_id.trim() || typeof title !== 'string' || !title.trim()) throw new Error(`第 ${index + 1} 题的专题编号和题干不能为空。`)
    if (!['核心', '普通', '自查'].includes(tier) || !['基础', '深挖', '场景'].includes(type)) throw new Error(`第 ${index + 1} 题的层级或类型无效。`)
    if ([followups, tags, reason, source].some(x => typeof x !== 'string')) throw new Error(`第 ${index + 1} 题的追问、标签、理由和来源必须是文字。`)
    if ([title, followups, tags].some(x => /[\r\n|]/.test(x))) throw new Error(`第 ${index + 1} 题的题干、追问和标签不能包含换行或竖线。`)
    return { section_id: section_id.trim(), title: title.trim(), tier, type, followups, tags, reason, source }
  })
}
