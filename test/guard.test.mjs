/** 守卫：哪些写入要拦；拿不到会话目录就不拦。 */

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { callEngine, PING_ARGV } from '../lib/python.js'
import {
  DEFAULT_LAYOUT, createGuard, createLayoutCache, kindOf, normalizeLayout, protectedCall, ruleOf, writtenPaths,
} from '../lib/guard.js'

const STUDY_ROOT = process.env.POPLAR_STUDY_ROOT
const needsStudy = STUDY_ROOT === undefined && '没有设 POPLAR_STUDY_ROOT，跳过依赖真实学习库的用例'

/** 造一个像学习库的临时目录：`_ai/tutor` 加上受保护的几个文件。 */
function fakeStudy(t) {
  const root = mkdtempSync(join(tmpdir(), 'poplar-guard-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dirs = ['_ai/tutor', 'vault/00-纲领/study', 'vault/10-笔记/知识图谱', 'vault/10-笔记/知识图谱/子目录']
  for (const dir of dirs) mkdirSync(join(root, dir), { recursive: true })
  const files = [
    'vault/00-纲领/progress.md',
    'vault/00-纲领/学科地图.md',
    'vault/00-纲领/study/events.jsonl',
    'vault/00-纲领/study/state.json',
    'vault/10-笔记/知识图谱/索引-MySQL.md',
    'vault/10-笔记/知识图谱/InnoDB行格式.md',
    'vault/00-纲领/context.md',
    '_ai/tutor/cli.py',
  ]
  for (const file of files) writeFileSync(join(root, file), 'x')
  return root
}

test('规则：相对学习库根的路径逐类命中', () => {
  assert.equal(ruleOf('vault/00-纲领/progress.md'), 'vault/00-纲领/progress.md')
  assert.equal(ruleOf('vault/00-纲领/学科地图.md'), 'vault/00-纲领/学科地图.md')
  assert.equal(ruleOf('vault/00-纲领/study/events.jsonl'), 'vault/00-纲领/study/events.jsonl')
  assert.equal(ruleOf('vault/10-笔记/知识图谱/索引-MySQL.md'), 'vault/10-笔记/知识图谱/索引-MySQL.md')
  assert.equal(ruleOf('vault/00-纲领/context.md'), undefined)
  assert.equal(ruleOf('vault/10-笔记/知识图谱/InnoDB行格式.md'), undefined)
  // study 目录本身也命中：写文件的工具不会以目录为目标，多拦这一种没有代价。
  assert.equal(ruleOf('vault/00-纲领/study/'), 'vault/00-纲领/study/')
  assert.equal(ruleOf('vault/00-纲领/progress.md.bak'), undefined)
})

test('取写入的路径：write、edit 看 file_path，apply_patch 看补丁里的文件头', () => {
  assert.deepEqual(writtenPaths('write', { file_path: 'a.md', content: 'x' }), ['a.md'])
  assert.deepEqual(writtenPaths('edit', { file_path: 'a.md', old_string: 'x', new_string: 'y' }), ['a.md'])
  assert.deepEqual(writtenPaths('write', { content: 'x' }), [])
  const patch = [
    '*** Begin Patch',
    '*** Update File: notes.md',
    '@@',
    '-old',
    '+new',
    '*** Move to: vault/00-纲领/progress.md',
    '*** Add File: vault/00-纲领/study/new.json',
    '*** Delete File: vault/10-笔记/知识图谱/索引-旧.md',
    '*** End Patch',
  ].join('\n')
  assert.deepEqual(writtenPaths('apply_patch', { input: patch }), [
    'notes.md',
    'vault/00-纲领/progress.md',
    'vault/00-纲领/study/new.json',
    'vault/10-笔记/知识图谱/索引-旧.md',
  ])
  assert.deepEqual(writtenPaths('read', { file_path: 'vault/00-纲领/progress.md' }), [])
})

test('有会话目录：拦学习库之内的受保护文件，相对路径按会话目录解析', async (t) => {
  const root = fakeStudy(t)
  const vault = join(root, 'vault')
  // 会话开在子目录里，写的是相对路径：向上找得到学习库根，照样拦。
  const hit = protectedCall('write', { file_path: '00-纲领/progress.md' }, vault)
  assert.ok(hit !== undefined)
  assert.equal(hit.file, '00-纲领/progress.md')
  assert.match(hit.reason, /学习引擎的工具/)
  assert.match(hit.reason, /不要用写文件的工具直接改/)

  assert.ok(protectedCall('edit', { file_path: join(root, 'vault', '00-纲领', 'study', 'state.json') }, root) !== undefined)
  assert.ok(protectedCall('write', { file_path: 'vault/10-笔记/知识图谱/索引-MySQL.md' }, root) !== undefined)
  assert.ok(protectedCall('write', { file_path: 'vault/00-纲领/学科地图.md' }, root) !== undefined)
  // 用 .. 绕回学习库里也要拦。
  assert.ok(protectedCall('write', { file_path: '../00-纲领/progress.md' }, join(root, 'vault', '10-笔记')) !== undefined)
})

test('有会话目录：不受保护的文件，和学习库之外的同类文件，都不拦', async (t) => {
  const root = fakeStudy(t)
  assert.equal(protectedCall('write', { file_path: 'vault/00-纲领/context.md' }, root), undefined)
  assert.equal(protectedCall('write', { file_path: 'vault/10-笔记/知识图谱/InnoDB行格式.md' }, root), undefined)
  assert.equal(protectedCall('write', { file_path: '_ai/tutor/cli.py' }, root), undefined)
  assert.equal(protectedCall('edit', { file_path: 'vault/10-笔记/知识图谱/子目录/索引-MySQL.md' }, root), undefined)
  // 跑到学习库外面去的，哪怕同名也不归引擎管。
  assert.equal(protectedCall('write', { file_path: '../progress.md' }, root), undefined)
})

test('会话不在学习库里：什么都不拦', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'poplar-nostudy-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  assert.equal(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, root), undefined)
})

test('拿不到会话目录：什么都不拦', () => {
  // 插件是整个 profile 级的。没有会话目录就分不清「这个文件在学习库里」还是「别的项目里的同名文件」，
  // 凭路径长得像去拦会误伤别的项目，所以一律放行。
  for (const cwd of [undefined, null, '']) {
    assert.equal(protectedCall('write', { file_path: 'D:\\某处\\java-study\\vault\\00-纲领\\progress.md' }, cwd), undefined)
    assert.equal(protectedCall('edit', { file_path: 'vault/00-纲领/study/events.jsonl' }, cwd), undefined)
    assert.equal(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, cwd), undefined)
  }
})

test('守卫函数：拦下的返回理由，其余返回 undefined；取不到会话目录就不拦', async (t) => {
  const root = fakeStudy(t)
  const denied = []
  const guard = createGuard({ sessionCwdOf: () => join(root, 'vault'), onDeny: (detail) => denied.push(detail) })
  const reason = guard({ name: 'write', arguments: { file_path: '00-纲领/progress.md', content: 'x' } })
  assert.equal(typeof reason, 'string')
  assert.match(reason, /白杨 Poplar/)
  assert.deepEqual(denied, ['write → 00-纲领/progress.md'])
  assert.equal(guard({ name: 'read', arguments: { file_path: '00-纲领/progress.md' } }), undefined)
  assert.equal(guard({ name: 'write', arguments: { file_path: '00-纲领/context.md' } }), undefined)
  assert.equal(guard(undefined), undefined)
  assert.equal(guard({}), undefined)
  assert.equal(guard({ name: 'write' }), undefined)

  // 取会话目录时抛错：当作没有会话目录，不拦，也不能把这次工具调用弄坏。
  const broken = createGuard({ sessionCwdOf: () => { throw new Error('boom') } })
  assert.equal(broken({ name: 'write', arguments: { file_path: 'vault/00-纲领/progress.md' } }), undefined)
  // 会话目录不是绝对路径：学习库根找不到，按「不在学习库里」处理，什么都不拦。
  const badCwd = createGuard({ sessionCwdOf: () => 'not-absolute' })
  assert.equal(badCwd({ name: 'write', arguments: { file_path: 'vault/00-纲领/progress.md' } }), undefined)
})

/** 适配层的 ping 带回来的那种清单。 */
const BROUGHT = {
  files: ['vault/00-纲领/progress.md', 'vault/00-纲领/学科地图.md'],
  dirs: ['vault/00-纲领/study/'],
  names: [{ dir: 'vault/10-笔记/知识图谱', prefix: '索引-', suffix: '.md' }],
}

test('清单由适配层带回：形状对就整理好收下，形状不对就当没带', () => {
  assert.deepEqual(normalizeLayout(BROUGHT), {
    files: [...BROUGHT.files],
    dirs: ['vault/00-纲领/study/'],
    names: [{ dir: 'vault/10-笔记/知识图谱/', prefix: '索引-', suffix: '.md' }],
  })
  // 目录少了结尾的斜杠、大小写不同：补上、折成小写，判断时不挑写法。
  const sloppy = normalizeLayout({ files: ['VAULT/00-纲领/PROGRESS.MD'], dirs: ['vault/00-纲领/study'], names: [] })
  assert.deepEqual(sloppy, { files: ['vault/00-纲领/progress.md'], dirs: ['vault/00-纲领/study/'], names: [] })
  for (const bad of [undefined, null, 'x', [], {}, { files: 'x', dirs: [], names: [] }, { files: [''], dirs: [], names: [] },
    { files: [], dirs: ['a\\b'], names: [] }, { files: [], dirs: [], names: [{ dir: 'a', prefix: '' }] }, { files: [], dirs: [], names: ['x'] }]) {
    assert.equal(normalizeLayout(bad), undefined, JSON.stringify(bad))
  }
})

test('清单的缓存：按学习库根存取，根的写法不同也认；坏清单不记', () => {
  const cache = createLayoutCache()
  assert.equal(cache.size(), 0)
  assert.equal(cache.remember('D:\\某处\\java-study', BROUGHT), true)
  assert.equal(cache.remember('D:\\某处\\java-study', { files: 1 }), false, '坏清单不记，原来那份还在')
  assert.equal(cache.remember('', BROUGHT), false)
  assert.equal(cache.size(), 1)
  assert.deepEqual(cache.get('d:/某处/java-study/'), cache.get('D:\\某处\\java-study'))
  assert.equal(cache.get('D:\\某处\\别的学习库'), undefined)
})

test('判断用的是带回来的清单：清单里有的才拦，内置的那份只是兜底', async (t) => {
  const root = fakeStudy(t)
  const custom = { files: ['vault/00-纲领/context.md'], dirs: [], names: [] }
  const layoutOf = () => normalizeLayout(custom)
  // 清单里多了一个、少了几个：以清单为准。
  assert.ok(protectedCall('write', { file_path: 'vault/00-纲领/context.md' }, root, layoutOf) !== undefined)
  assert.equal(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, root, layoutOf), undefined)
  assert.equal(protectedCall('write', { file_path: 'vault/00-纲领/study/events.jsonl' }, root, layoutOf), undefined)
  // 没有清单（自检还没跑成）、或者取清单时出了错：用兜底的那份。
  assert.ok(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, root) !== undefined)
  assert.ok(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, root, () => undefined) !== undefined)
  assert.ok(protectedCall('write', { file_path: 'vault/00-纲领/progress.md' }, root, () => { throw new Error('boom') }) !== undefined)
  // 守卫函数一样认清单。
  const guard = createGuard({ sessionCwdOf: () => root, layoutOf })
  assert.equal(typeof guard({ name: 'write', arguments: { file_path: 'vault/00-纲领/context.md' } }), 'string')
  assert.equal(guard({ name: 'write', arguments: { file_path: 'vault/00-纲领/progress.md' } }), undefined)
})

test('拒绝的理由按文件的类型给指引', async (t) => {
  const root = fakeStudy(t)
  const reasonOf = (file) => protectedCall('write', { file_path: file }, root).reason
  const table = [
    ['vault/00-纲领/progress.md', /study_verdict.*study_retest.*study_close/],
    ['vault/00-纲领/学科地图.md', /study_map_submit.*study_map_confirm/],
    ['vault/10-笔记/知识图谱/索引-MySQL.md', /study_node.*study_edge/],
    ['vault/00-纲领/study/events.jsonl', /学习数据目录/],
  ]
  for (const [file, guide] of table) {
    const reason = reasonOf(file)
    assert.match(reason, /由学习引擎「白杨 Poplar」生成，不要用写文件的工具直接改/, file)
    assert.match(reason, guide, file)
    assert.match(reason, /请改用学习引擎的工具/, file)
    assert.match(reason, /读文件不受影响/, file)
  }
  assert.equal(kindOf('vault/00-纲领/context.md'), undefined)
  assert.equal(kindOf('vault/10-笔记/知识图谱/子目录/索引-MySQL.md'), undefined, '主题索引只认直接放在那一层')
  assert.equal(kindOf('vault/10-笔记/知识图谱/索引-.md'), undefined, '前缀和后缀之间要有名字')
})

test('兜底的清单和真实学习库带回来的一致', { skip: needsStudy }, async () => {
  const result = await callEngine({ cwd: STUDY_ROOT, argv: PING_ARGV, input: {}, timeoutMs: 30000 })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.deepEqual(normalizeLayout(result.data.protected), normalizeLayout(DEFAULT_LAYOUT), '适配层的保护清单变了，这边的兜底清单要跟着改')
})
