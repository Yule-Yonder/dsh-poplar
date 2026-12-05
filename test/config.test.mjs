/** 宿主配置：默认值与上下限。 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CONFIG_DEFAULTS, resolveConfig, TIMEOUT_MS_MAX, TIMEOUT_MS_MIN } from '../lib/config.js'

test('没有 config 时用默认超时', () => {
  assert.deepEqual(resolveConfig(undefined), { timeoutMs: CONFIG_DEFAULTS.timeoutMs })
  assert.deepEqual(resolveConfig(null), { timeoutMs: CONFIG_DEFAULTS.timeoutMs })
  assert.deepEqual(resolveConfig('not an object'), { timeoutMs: CONFIG_DEFAULTS.timeoutMs })
})

test('超时被夹在上下限之间，用不了的值退回默认', () => {
  assert.equal(resolveConfig({ timeoutMs: 1 }).timeoutMs, TIMEOUT_MS_MIN)
  assert.equal(resolveConfig({ timeoutMs: 10 ** 12 }).timeoutMs, TIMEOUT_MS_MAX)
  assert.equal(resolveConfig({ timeoutMs: 12345.9 }).timeoutMs, 12345)
  assert.equal(resolveConfig({ timeoutMs: '30000' }).timeoutMs, CONFIG_DEFAULTS.timeoutMs)
  assert.equal(resolveConfig({ timeoutMs: NaN }).timeoutMs, CONFIG_DEFAULTS.timeoutMs)
})

test('清单里的补丁行给出的超时在合法范围内', () => {
  // 补丁行里写死的值必须能过 schema 的上下限，否则插件挂载时被夹掉而没人知道。
  assert.equal(resolveConfig({ timeoutMs: 30000 }).timeoutMs, 30000)
  assert.ok(TIMEOUT_MS_MIN <= 30000 && 30000 <= TIMEOUT_MS_MAX)
})
