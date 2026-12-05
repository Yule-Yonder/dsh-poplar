/**
 * 白杨 Poplar 的宿主配置：cordis 行的 schema 工厂，以及默认值与夹取。
 *
 * 本模块不 import 任何 dsh 包。index.js 把 dsh 自己的 schemastery
 * （`@deepseek-ai/schemastery`）传进 createConfigSchema；纯 Node（测试）可以直接
 * import 本文件，不需要任何已装依赖。
 */

/** 一次引擎调用的超时上限，单位毫秒。权威来源是 cordis 行的 `config.timeoutMs`。 */
export const TIMEOUT_MS_DEFAULT = 30000
export const TIMEOUT_MS_MIN = 5000
export const TIMEOUT_MS_MAX = 600000

/** 每个配置项的默认值。 */
export const CONFIG_DEFAULTS = Object.freeze({
  timeoutMs: TIMEOUT_MS_DEFAULT,
})

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

function clampInt(value, min, max, fallback) {
  if (!isFiniteNumber(value)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(value)))
}

/**
 * 给 cordis 行的原始 config 套上默认值与上下限。永不抛错：用不了的值退回默认值，
 * 这样即使宿主没有先过 schema，行为也是确定的。
 *
 * @param {unknown} raw - cordis 行的 `config` 对象。
 * @returns {{timeoutMs: number}}
 */
export function resolveConfig(raw) {
  const input = raw !== null && typeof raw === 'object' ? raw : {}
  return {
    timeoutMs: clampInt(input.timeoutMs, TIMEOUT_MS_MIN, TIMEOUT_MS_MAX, CONFIG_DEFAULTS.timeoutMs),
  }
}

/**
 * 用 schemastery 造插件导出的 `Config` schema。只认 dsh 自带的 schemastery，
 * 但任何同形状的对象都足以让测试走一遍这个工厂。
 *
 * @param {object} z - schemastery（`@deepseek-ai/schemastery`）的默认导出。
 * @returns {object} `dsh-poplar` 行的 schemastery schema。
 */
export function createConfigSchema(z) {
  // dsh 的 schemastery 默认导出就是 schema 工厂（可调用），不是命名空间对象；
  // CommonJS 互操作的外包装会长成 `{ default: Schema }`。两种形状都接受。
  const factory = typeof z === 'function' ? z : (typeof z?.object === 'function' ? z : z?.default)
  if (factory === null || factory === undefined || typeof factory.object !== 'function') {
    throw new TypeError('createConfigSchema 需要一个与 schemastery 兼容的 z')
  }
  return factory.object({
    timeoutMs: factory.number().step(1).min(TIMEOUT_MS_MIN).max(TIMEOUT_MS_MAX).default(CONFIG_DEFAULTS.timeoutMs),
  })
}
