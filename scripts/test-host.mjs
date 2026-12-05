#!/usr/bin/env node
/**
 * 在 dsh 自带的运行时里跑接线测试（test/wiring.test.mjs）。
 *
 * 用法：POPLAR_DSH_EXE="<dsh 的可执行文件>" npm run test:host
 * 依赖真实学习库的用例另需 POPLAR_STUDY_ROOT。
 *
 * 为什么不直接用 node：dsh 的官方包（cordis、dsh-tools 等）只在安装包的 app.asar 里，
 * 只有 dsh 自带的运行时（Electron 的 Node 模式）能直接加载它们。
 * 整个过程不起界面、不调模型、不碰任何 profile。
 */

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const executable = process.env.POPLAR_DSH_EXE
if (executable === undefined || executable === '') {
  console.error('没有设 POPLAR_DSH_EXE。把它指向 dsh 的可执行文件，例如：')
  console.error('  POPLAR_DSH_EXE="D:/dev/tool/dsh/DeepSeek Harness.exe" npm run test:host')
  process.exit(2)
}
if (!existsSync(executable)) {
  console.error(`POPLAR_DSH_EXE 指的文件不存在：${executable}`)
  process.exit(2)
}
// 官方包在安装目录的 app.asar 里；位置不一样时用 POPLAR_DSH_MODULES 覆盖。
const modules = process.env.POPLAR_DSH_MODULES
  ?? join(dirname(executable), 'resources', 'app.asar', 'dsh', 'node_modules')

const result = spawnSync(
  executable,
  ['--expose-internals', '--test', join(root, 'test', 'wiring.test.mjs')],
  {
    stdio: 'inherit',
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', POPLAR_DSH_MODULES: modules, POPLAR_HOME: root },
  },
)
process.exit(result.status ?? 1)
