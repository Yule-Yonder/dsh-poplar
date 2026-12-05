import test from 'node:test'
import assert from 'node:assert/strict'
import { checkUpdate } from '../lib/update.js'

test('私有仓库更新检查读取版本标签并比较版本', async () => {
  const result = await checkUpdate({ runGit: async (_command, args, options) => {
    assert.equal(args.at(-1), 'https://github.com/Yule-Yonder/dsh-poplar.git')
    assert.equal(options.timeout, 8000)
    assert.equal(options.env.GIT_TERMINAL_PROMPT, '0')
    return { stdout: 'a\trefs/tags/v0.9.0\nb\trefs/tags/v0.10.0\nc\trefs/tags/v9.0.0-beta\n' }
  } })
  assert.deepEqual(result, { status: 'available', latest: '0.10.0' })
  assert.equal((await checkUpdate({ runGit: async () => ({ stdout: 'a\trefs/tags/v0.9.0\n' }) })).status, 'current')
})

test('没有标签或认证失败时不能误报已是最新版本', async () => {
  assert.equal((await checkUpdate({ runGit: async () => ({ stdout: '' }) })).status, 'unavailable')
  assert.equal((await checkUpdate({ runGit: async () => { throw new Error('认证失败') } })).status, 'unavailable')
})
