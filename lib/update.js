import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const repository = 'https://github.com/Yule-Yonder/dsh-poplar.git'
const parts = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number)
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

// 复用 Git 的本机认证；不弹出认证窗口，不重试，最多等待 8 秒。
// `currentVersion` 平时不用给（读 package.json）；测试传固定值，免得每升一次版本测试就跟着坏。
export async function checkUpdate({ runGit = run, currentVersion } = {}) {
  const version = currentVersion ?? JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version
  try {
    const { stdout } = await runGit('git', ['ls-remote', '--tags', '--refs', repository], { timeout: 8000, maxBuffer: 1024 * 1024, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' } })
    const versions = stdout.split(/\r?\n/).map(line => parts(line.split('refs/tags/')[1] ?? '')).filter(Boolean).sort(compare)
    const current = parts(version)
    if (!current) return { status: 'unavailable', message: '当前版本格式无效' }
    if (!versions.length) return { status: 'unavailable', message: '远程仓库尚无版本标签' }
    const latest = versions.at(-1)
    return { status: compare(latest, current) > 0 ? 'available' : 'current', latest: latest.join('.') }
  } catch {
    return { status: 'unavailable', message: '无法检查更新，请检查网络、仓库地址及 GitHub 登录状态' }
  }
}
