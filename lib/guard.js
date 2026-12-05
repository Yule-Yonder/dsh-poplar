/**
 * 守卫：拦住对「引擎生成的文件」的直接修改，提示模型改用引擎工具。
 *
 * 受保护的是学习库里的三类路径（结构见主文档「数据与文件」一节）：
 *  - `vault/00-纲领/progress.md`、`vault/00-纲领/学科地图.md`
 *  - `vault/10-笔记/知识图谱/索引-*.md`
 *  - `vault/00-纲领/study/` 下的全部文件
 *
 * 这份清单的权威在学习库的适配层（`views.protected_layout`，由 `ping` 带回来）：学习库的布局变了，
 * 只改那一处。这里是同步判断，等不了 Python，所以把带回来的那一份缓存起来（{@link createLayoutCache}）；
 * 手里还没有的时候先用 {@link DEFAULT_LAYOUT} 兜底，两份要保持一致。
 *
 * 本模块只有判断逻辑，不 import 任何 dsh 包。守卫只能拒绝，不能改写调用；
 * shell 工具拦不住，由引擎的一致性检查兜底。
 *
 * 判断一定要有会话的工作目录：它是「这个文件在学习库里」的唯一依据。拿不到就不拦，
 * 宁可漏拦，也不能凭路径长得像就去拦别的项目里的文件（插件是整个 profile 级的）。
 */
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { studyRootOfSync } from './session.js'

/**
 * 保护清单的兜底一份：自检还没跑成（学习库里没有 Python、引擎还没装）时先用它。
 * 和学习库 `views.protected_layout` 保持一致，相对学习库根、用正斜杠。
 */
export const DEFAULT_LAYOUT = Object.freeze({
  files: Object.freeze(['vault/00-纲领/progress.md', 'vault/00-纲领/学科地图.md']),
  dirs: Object.freeze(['vault/00-纲领/study/']),
  names: Object.freeze([{ dir: 'vault/10-笔记/知识图谱', prefix: '索引-', suffix: '.md' }]),
})

/** Windows 的路径不区分大小写。 */
const fold = (value) => (process.platform === 'win32' ? value.toLowerCase() : value)
const slashed = (value) => value.split(sep).join('/')

/** 清单里的每一项都要是非空的正斜杠路径。 */
const allPaths = (list) => Array.isArray(list) && list.every((item) => typeof item === 'string' && item !== '' && !item.includes('\\'))

/** 目录一律写成以斜杠结尾。 */
const withSlash = (dir) => (dir.endsWith('/') ? dir : `${dir}/`)

/**
 * 把适配层带回的清单整理成守卫好用的形状（路径折成小写、目录补上结尾的斜杠）。
 * 形状不对就当没带：返回 undefined，调用方用兜底的那一份。坏清单不能让守卫乱拦。
 *
 * @param {unknown} raw - `ping` 返回的 `protected`。
 * @returns {{files: string[], dirs: string[], names: {dir: string, prefix: string, suffix: string}[]} | undefined}
 */
export function normalizeLayout(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  if (!allPaths(raw.files) || !allPaths(raw.dirs) || !Array.isArray(raw.names)) return undefined
  for (const item of raw.names) {
    if (item === null || typeof item !== 'object' || !allPaths([item.dir, item.prefix, item.suffix])) return undefined
  }
  return {
    files: raw.files.map(fold),
    dirs: raw.dirs.map((dir) => fold(withSlash(dir))),
    names: raw.names.map((item) => ({ dir: fold(withSlash(item.dir)), prefix: fold(item.prefix), suffix: fold(item.suffix) })),
  }
}

/**
 * 某个学习库的保护清单的缓存。键是学习库根。
 *
 * @returns {{remember: (root: string, layout: unknown) => boolean, get: (root: string) => object | undefined, size: () => number}}
 */
export function createLayoutCache() {
  /** @type {Map<string, {files: string[], dirs: string[], names: {dir: string, prefix: string, suffix: string}[]}>} */
  const byRoot = new Map()
  return {
    /** 记下 `ping` 带回来的清单。形状不对就不记，返回 false。 */
    remember(root, layout) {
      const clean = normalizeLayout(layout)
      if (clean === undefined || typeof root !== 'string' || root === '') return false
      byRoot.set(fold(resolve(root)), clean)
      return true
    },
    get(root) {
      return byRoot.get(fold(resolve(root)))
    },
    size: () => byRoot.size,
  }
}

/**
 * 相对学习库根的路径属于哪一类受保护的文件：progress（进度）、map（学科地图）、index（主题索引）、data（学习数据）。
 * 不是受保护的返回 undefined。
 *
 * @param {string} rel
 * @param {{files: string[], dirs: string[], names: {dir: string, prefix: string, suffix: string}[]}} [layout]
 */
export function kindOf(rel, layout = DEFAULT_LAYOUT) {
  const key = fold(rel)
  const name = key.slice(key.lastIndexOf('/') + 1)
  if (name !== '' && layout.files.some((file) => fold(file) === key)) {
    return name === 'progress.md' ? 'progress' : name === '学科地图.md' ? 'map' : 'data'
  }
  // 清单整理过与否都认：目录带不带结尾的斜杠、大小写如何，不影响判断。
  const index = layout.names.some((rule) => name !== '' && key === `${fold(withSlash(rule.dir))}${name}`
    && name.startsWith(fold(rule.prefix)) && name.endsWith(fold(rule.suffix)) && name.length > rule.prefix.length + rule.suffix.length)
  if (index) return 'index'
  if (layout.dirs.some((dir) => key.startsWith(fold(withSlash(dir))))) return 'data'
  return undefined
}

/**
 * 相对学习库根的路径命中了哪条保护规则；没命中返回 undefined。
 *
 * @param {string} rel - 相对学习库根、用斜杠分隔的路径。
 * @param {{files: string[], dirs: string[], names: {dir: string, prefix: string, suffix: string}[]}} [layout]
 * @returns {string | undefined} 命中时原样返回这个路径。
 */
export function ruleOf(rel, layout = DEFAULT_LAYOUT) {
  return kindOf(rel, layout) === undefined ? undefined : rel
}

/** 拒绝时给模型看的指引：按文件的类型说清楚该改用哪个工具。 */
const GUIDE = {
  progress: '进度和复测记录由引擎记：判定用 study_verdict、复测用 study_retest、闭环用 study_close。',
  map: '学科地图用 study_map_submit 写、用 study_map_confirm 审定。',
  index: '主题索引是引擎的视图：节点和连接变了用 study_node、study_edge，之后由引擎刷新。',
  data: '学习数据目录里的文件由引擎自己读写。',
}

/**
 * 拒绝的理由。
 *
 * @param {string} file - 要写的文件，路径原样。
 * @param {string} rel - 它相对学习库根的位置，用来判断是哪一类。
 * @param {object} [layout]
 */
export function denyReason(file, rel, layout = DEFAULT_LAYOUT) {
  const guide = GUIDE[kindOf(rel, layout) ?? 'data']
  return `${file} 由学习引擎「白杨 Poplar」生成，不要用写文件的工具直接改。${guide}请改用学习引擎的工具来记录；只是想看内容的话，读文件不受影响。`
}

/**
 * 一次工具调用写到的文件路径（写法原样，可能是相对路径）。
 *
 * `write`、`edit` 的路径在 `file_path`；`apply_patch` 的路径在补丁正文的文件头里。
 *
 * @param {string} name - 工具名。
 * @param {Record<string, unknown>} [args]
 * @returns {string[]}
 */
export function writtenPaths(name, args) {
  const input = args ?? {}
  if (name === 'write' || name === 'edit') {
    return typeof input.file_path === 'string' && input.file_path !== '' ? [input.file_path] : []
  }
  if (name === 'apply_patch' && typeof input.input === 'string') {
    // 补丁里的文件头形如 `*** Update File: 路径`、`*** Add File: 路径`、`*** Delete File: 路径`；
    // 更新块后面还可以跟一行 `*** Move to: 路径`，那是移动之后的写目标，也要算。
    const paths = []
    const header = /^\*\*\* (?:(?:Update|Add|Delete) File|Move to): (.+?)\s*$/gm
    for (const match of input.input.matchAll(header)) paths.push(match[1])
    return paths
  }
  return []
}

/**
 * 判断一次工具调用是否碰到受保护的文件。
 *
 * @param {string} name - 工具名。
 * @param {Record<string, unknown>} [args] - 工具的参数。
 * @param {string} [cwd] - 会话的工作目录。有它才能精确判断：相对路径按它解析，
 *   且只拦学习库根之内的文件。拿不到就不拦。
 * @param {(studyRoot: string) => object | undefined} [layoutOf] - 取这个学习库的保护清单（适配层带回、缓存的那份）；
 *   没有就用兜底的那一份。
 * @returns {{file: string, reason: string} | undefined}
 */
export function protectedCall(name, args, cwd, layoutOf) {
  if (cwd === undefined || cwd === null || cwd === '') return undefined
  for (const file of writtenPaths(name, args)) {
    const hit = hitInsideStudy(file, cwd, layoutOf)
    if (hit !== undefined) return hit
  }
  return undefined
}

function hitInsideStudy(file, cwd, layoutOf) {
  let studyRoot
  try {
    studyRoot = studyRootOfSync(cwd)
  } catch {
    return undefined // 会话不在学习库里：不管。
  }
  const rel = slashed(relative(studyRoot, resolve(cwd, file)))
  // 不在学习库根之内（包括用 .. 跑到外面去的）不管。
  if (rel === '' || rel.startsWith('../') || isAbsolute(rel)) return undefined
  let layout
  try {
    layout = layoutOf?.(studyRoot)
  } catch {
    layout = undefined // 取清单出了错：用兜底的那一份。
  }
  return ruleOf(rel, layout) === undefined ? undefined : { file, reason: denyReason(file, rel, layout) }
}

/**
 * 造给 `ctx.tools.guard` 用的同步守卫。
 *
 * @param {object} deps
 * @param {(exec: object) => string | undefined} deps.sessionCwdOf - 从工具调用里取会话的工作目录，取不到返回 undefined。
 * @param {(message: string) => void} [deps.onDeny]
 * @param {(studyRoot: string) => object | undefined} [deps.layoutOf] - 取学习库的保护清单。
 * @returns {(exec: {name?: string, arguments?: Record<string, unknown>}) => string | undefined}
 */
export function createGuard({ sessionCwdOf, onDeny, layoutOf }) {
  return (exec) => {
    if (exec === undefined || exec === null || typeof exec.name !== 'string') return undefined
    let cwd
    try {
      cwd = sessionCwdOf(exec)
    } catch {
      cwd = undefined
    }
    let hit
    try {
      hit = protectedCall(exec.name, exec.arguments, cwd, layoutOf)
    } catch {
      // 判断过程出了错就不拦：宁可漏拦，也不能让守卫把别的工具调用弄坏。
      return undefined
    }
    if (hit === undefined) return undefined
    onDeny?.(`${exec.name} → ${hit.file}`)
    return hit.reason
  }
}
