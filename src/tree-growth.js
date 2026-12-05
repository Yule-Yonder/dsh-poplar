export function treeGrowthStage(passed, core) {
  if (!Number.isFinite(passed) || !Number.isFinite(core) || core <= 0 || passed <= 0) return 0
  const ratio = Math.min(1, passed / core)
  return ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1
}

export function treeGrowthNext(passed, core) {
  if (!Number.isFinite(passed) || !Number.isFinite(core) || core <= 0) return null
  const stage = treeGrowthStage(passed, core)
  if (stage === 4) return 0
  const target = stage === 0 ? 1 : Math.ceil(core * [0, 0.25, 0.5, 0.75][stage])
  return Math.max(0, target - Math.max(0, passed))
}
