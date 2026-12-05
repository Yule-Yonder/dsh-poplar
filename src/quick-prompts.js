export function quickOptions(progress) {
  const retesting = (progress?.queue ?? []).some(item => item.kind === '进行中')
  const learning = Boolean(progress?.active?.length) && !retesting
  return {
    primary: [['start', learning || retesting ? '继续学习' : '开始学习'], ['module', '选择学习模块'], ['review', '只复习'], ['end', '结束学习']],
    learning: learning ? [['hint', '给我一点提示'], ['explain', '直接讲解'], ['draw', '帮我画图']] : [],
  }
}

export function quickPrompt(action, progress) {
  const active = progress?.active?.[0]
  const current = active ? `当前进行中的学习题是 ${active.question}。` : ''
  const queue = progress?.queue?.length
  const status = Number.isInteger(queue) ? `当前待复测 ${queue} 题。` : ''
  const prompts = {
    start: `请核对当前白杨学习状态并按学习协议开始今天的学习。${current}${status}如有进行中的任务先协助我继续，否则以文字列出领域及其专题供我选择，选择专题后通过 study_pick 的 section_id 选题。`,
    end: `请核对当前白杨学习状态并按协议结束本次会话。${current}处理进行中的题并记录收尾，不要假定已闭环。`,
    review: `请核对当前白杨学习状态，安排一次单独复习。${status}只进行复习，不开启新题；先核对到期复测和闪卡，由我选择，遵循闭卷复测规则并记录实际结果。`,
    module: `请核对当前白杨学习状态，结合学科地图以文字列出可选学习领域、专题及其核心题数，由我选择；选择专题后通过 study_pick 的 section_id 选题。${current}如有进行中任务先说明并按暂存规则处理，不要替我选择领域。`,
    hint: `请先核对当前学习状态和我是否已有真实尝试；如果还没有，先让我尝试。如果已有尝试，请按白杨提示层级给我一个提示，不直接透露答案。`,
    explain: `请先核对当前学习状态，对当前知识点直接讲解，结合原理和设计取舍，并遵循白杨学习与画布规则。`,
    draw: `请先核对当前学习状态，按白杨画布规范用图解释当前知识点及各部分关系，并配文字说明。`,
  }
  return prompts[action]
}
