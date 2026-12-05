/** 会话定位：工作目录怎么取，学习库根怎么找。 */

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  createPersistedCwd,
  createSessionResolver,
  pythonOf,
  sessionCwdOf,
  studyRootOf,
} from '../lib/session.js'

/** 造一个临时目录，测试结束后删掉。 */
function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'poplar-session-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

test('实时工作目录优先，其次是会话头；服务抛错算没有目录', () => {
  const session = { header: { id: 's1', cwd: 'D:/header' } }
  assert.equal(sessionCwdOf(session, { get: () => 'D:/live' }), 'D:/live')
  assert.equal(sessionCwdOf(session, undefined), 'D:/header')
  assert.equal(sessionCwdOf({ header: {} }, undefined), undefined)
  assert.equal(sessionCwdOf(undefined, { get: () => 'D:/live' }), undefined)
  assert.equal(sessionCwdOf(session, { get() { throw new Error('boom') } }), 'D:/header')
})

test('会话头里没有工作目录时，不采用宿主答的默认目录', () => {
  // 宿主的 get 在会话头没有工作目录时返回默认目录，也就是进程目录；采用它等于回退到 process.cwd()。
  const defaultDirectory = process.cwd()
  const workingDirectory = { get: () => defaultDirectory }
  assert.equal(sessionCwdOf({ id: 's1', header: {} }, workingDirectory), undefined)
  assert.equal(sessionCwdOf({ id: 's1' }, workingDirectory), undefined)
  assert.equal(sessionCwdOf(undefined, workingDirectory), undefined)
  // 会话头里有工作目录：宿主的实时值才作数。
  assert.equal(sessionCwdOf({ id: 's1', header: { cwd: 'D:\\proj' } }, workingDirectory), defaultDirectory)
})

test('从会话工作目录向上找第一个含 _ai/tutor 的目录', async (t) => {
  const root = tempRoot(t)
  mkdirSync(join(root, '_ai', 'tutor'), { recursive: true })
  const nested = join(root, 'vault', '00-纲领', 'deep')
  mkdirSync(nested, { recursive: true })
  assert.equal(await studyRootOf(nested), root)
  assert.equal(await studyRootOf(root), root)
})

test('不在学习库里就拒绝，不猜', async (t) => {
  const root = tempRoot(t)
  await assert.rejects(studyRootOf(root), { name: 'SessionError', code: 'no-study-root' })
})

test('没有绝对工作目录就拒绝，绝不回退到进程目录', async () => {
  await assert.rejects(studyRootOf('relative/path'), { code: 'no-session' })
  await assert.rejects(studyRootOf(''), { code: 'no-session' })
  await assert.rejects(studyRootOf(undefined), { code: 'no-session' })
})

test('解释器路径：Windows 用 Scripts，其余用 bin', () => {
  const python = pythonOf('D:/study')
  assert.ok(python.replaceAll('\\', '/').endsWith(process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'))
})

test('会话解析：实时目录、持久化表、都没有就拒绝', async () => {
  const resolver = createSessionResolver({
    getSession: (id) => (id === 's1' ? { header: { id: 's1', cwd: 'D:/header' } } : undefined),
    getWorkingDirectory: () => ({ get: (session) => (session.header.id === 's1' ? 'D:/live' : undefined) }),
    persistedCwd: async (id) => (id === 's2' ? 'D:/persisted' : undefined),
  })
  assert.deepEqual(await resolver.resolve('s1'), { sessionId: 's1', cwd: 'D:/live' })
  assert.deepEqual(await resolver.resolve({ header: { id: 's1', cwd: 'D:/header' } }), { sessionId: 's1', cwd: 'D:/live' })
  assert.deepEqual(await resolver.resolve('s2'), { sessionId: 's2', cwd: 'D:/persisted' })
  await assert.rejects(resolver.resolve('s3'), { code: 'no-session' })
  await assert.rejects(resolver.resolve(undefined), { code: 'no-session' })
  assert.equal(resolver.lastSessionId(), 's2')
})

test('持久化表：会话 id 对应到工作区路径，表读不到就答 undefined', async (t) => {
  const home = tempRoot(t)
  mkdirSync(join(home, 'storages'), { recursive: true })
  writeFileSync(join(home, 'storages', 'workspace.json'), JSON.stringify({
    tables: { workspaces: { w1: { path: 'D:/one', sessionIds: ['a', 'b'] }, w2: { path: 'D:/two', sessionIds: ['c'] } } },
  }))
  const persistedCwd = createPersistedCwd({ home })
  assert.equal(await persistedCwd('b'), 'D:/one')
  assert.equal(await persistedCwd('c'), 'D:/two')
  assert.equal(await persistedCwd('zz'), undefined)

  const empty = createPersistedCwd({ home: join(home, 'nowhere') })
  assert.equal(await empty('a'), undefined)
  // 读到了但不是合法 JSON，也算没有。
  const broken = createPersistedCwd({ home, readFileImpl: async () => '{' })
  assert.equal(await broken('a'), undefined)
})
