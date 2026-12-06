import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { createStudySelection } from './selection.js'
import { readMastery } from './mastery.js'
import { checkUpdate } from './update.js'

function send(response, status, payload) {
  if (response.destroyed) return
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

function fail(response, status, code, message) {
  send(response, status, { ok: false, error: { code, message } })
}

const reviewRatings = new Set(['简单', '记得', '较难', 'Again'])

function reviewIdentity(cardId, revision) {
  return typeof cardId === 'string' && cardId !== '' && cardId.length <= 160
    && cardId === cardId.trim() && !/[\u0000-\u001f\u007f]/.test(cardId)
    && typeof revision === 'string' && /^[0-9a-f]{64}$/.test(revision)
}

async function readJson(request, limit = 4096) {
  if (String(request.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return { ok: false, error: { code: 'BAD_REQUEST', message: '请求格式无效' } }
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    const part = Buffer.from(chunk)
    bytes += part.length
    if (bytes > limit) return { ok: false, error: { code: 'BAD_REQUEST', message: '请求内容过长' } }
    chunks.push(part)
  }
  let input
  try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return { ok: false, error: { code: 'BAD_REQUEST', message: '请求内容无效' } } }
  return { ok: true, data: input }
}

async function fingerprint(path) {
  try {
    const info = await stat(path, { bigint: true })
    return [info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':')
  } catch (error) {
    if (error?.code === 'ENOENT') return ''
    throw error
  }
}

/** 读取引擎权威数据。轮询只检查事件日志和题库的文件元数据。 */
export function createStudyRoutes({ connection, resolveRoot, runAt, runExploration, runExpansion, logger }) {
  const directories = new Map()
  const selectNodes = createStudySelection({ runAt })

  async function studyDirectory(root, signal) {
    const cached = directories.get(root)
    if (cached !== undefined) return cached
    const ping = await runAt(root, 'ping', {}, signal)
    if (!ping.ok) return ping
    const directory = ping.data?.studyDir
    if (typeof directory !== 'string' || !isAbsolute(directory)) {
      return { ok: false, error: { code: 'STUDY_DIRECTORY', message: '引擎没有返回学习数据目录' } }
    }
    directories.set(root, directory)
    return directory
  }

  async function revision(directory) {
    const parts = await Promise.all(['events.jsonl', 'bank.json'].map((name) => fingerprint(join(directory, name))))
    return createHash('sha256').update([...parts, new Date().toDateString()].join('|')).digest('hex')
  }

  const route = (path, load, method = 'GET') => ({
    kind: 'exact', path,
    async handler(request, response) {
      const controller = new AbortController()
      const cancel = () => controller.abort()
      response.once('close', cancel)
      let studySession = false
      try {
        if (connection.requestRejection(request) !== undefined) {
          return fail(response, 403, 'FORBIDDEN', '请求未通过 dsh 的浏览器校验')
        }
        if (request.method !== method) return fail(response, 405, 'METHOD', `请使用 ${method} 请求`)
        const params = new URL(request.url, 'http://localhost').searchParams
        const sessionId = params.get('sessionId')?.trim()
        if (!sessionId) return fail(response, 400, 'SESSION_REQUIRED', '请在学习库会话中打开图谱')
        const root = await resolveRoot(sessionId)
        studySession = true
        const directory = await studyDirectory(root, controller.signal)
        const result = typeof directory === 'string' ? await load(root, directory, controller.signal, params, request) : directory
        send(response, result.ok ? 200 : 503, result.ok || !['/study/api/rev', '/study/api/state'].includes(path) ? result : { ...result, studySession: true })
      } catch (error) {
        if (controller.signal.aborted) return
        if (error?.name === 'SessionError') {
          return fail(response, 404, 'STUDY_SESSION', '当前会话没有连接到学习库')
        }
        logger?.warn?.('dsh-poplar: 图谱路由读取失败：%s', String(error?.message ?? error))
        send(response, 500, { ok: false, studySession, error: { code: 'STUDY_READ', message: '读取学习数据失败' } })
      } finally {
        response.off('close', cancel)
      }
    },
  })

  return [
    route('/study/api/expansion', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request, 131072)
      if (!parsed.ok) return parsed
      const { action, ...input } = parsed.data ?? {}
      if (!['preview', 'prepare', 'preview-domain', 'prepare-domain'].includes(action) || typeof runExpansion !== 'function') return { ok: false, error: { code: 'BAD_ACTION', message: '题库操作不可用' } }
      return runExpansion(root, action, input, signal)
    }, 'POST'),
    route('/study/api/exploration', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request, 131072)
      if (!parsed.ok) return parsed
      const { action, ...input } = parsed.data ?? {}
      if (!['list', 'get', 'save', 'delete'].includes(action) || typeof runExploration !== 'function') return { ok: false, error: { code: 'BAD_ACTION', message: '探索操作不可用' } }
      return runExploration(root, action, input, signal)
    }, 'POST'),
    route('/study/api/update', async () => ({ ok: true, data: await checkUpdate() })),
    route('/study/api/version', async () => {
      const metadata = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
      if (typeof metadata.version !== 'string' || !metadata.version.trim()) throw new Error('插件版本无效')
      return { ok: true, data: { version: metadata.version } }
    }),
    route('/study/api/mastery', async (root, directory, signal) => {
      const status = await runAt(root, 'status', {}, signal)
      if (!status.ok) return status
      return { ok: true, data: await readMastery(directory, status.data) }
    }),
    route('/study/api/checkpoint', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request)
      if (!parsed.ok) return parsed
      const input = parsed.data
      if (!input || !['pause', 'resume'].includes(input.action) || !['learn', 'retest'].includes(input.mode)
        || typeof input.question_id !== 'string' || !input.question_id.trim() || input.question_id.length > 80) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '任务信息无效' } }
      }
      if (input.action === 'pause' && (typeof input.next_point !== 'string' || !input.next_point.trim() || input.next_point.length > 300)) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '请填写下次继续的位置' } }
      }
      const args = { question_id: input.question_id, mode: input.mode }
      if (input.action === 'pause') args.next_point = input.next_point
      return runAt(root, input.action === 'pause' ? 'question_pause' : 'question_resume', args, signal)
    }, 'POST'),
    route('/study/api/selection', async (root, _directory, signal, params) => {
      const action = params.get('action')
      if (action !== 'learn' && action !== 'review') {
        return { ok: false, error: { code: 'BAD_ACTION', message: '请选择学习或复习' } }
      }
      const result = await selectNodes({ root, nodeIds: params.getAll('node'), signal })
      if (!result.ok) return result
      return { ok: true, data: { ...result.data, candidates: result.data.candidates[action] } }
    }),
    route('/study/api/review', (root, _directory, signal) => runAt(root, 'srs_review', {}, signal)),
    route('/study/api/review/recover', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request)
      if (!parsed.ok) return parsed
      if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data) || Object.keys(parsed.data).length) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '恢复请求不能包含额外参数' } }
      }
      return runAt(root, 'srs_recover', {}, signal)
    }, 'POST'),
    route('/study/api/review/answer', (root, _directory, signal, params) => {
      const card_id = params.get('card_id')
      const revision = params.get('revision')
      if (!reviewIdentity(card_id, revision)) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '请从当前复习队列选择一张卡' } }
      }
      return runAt(root, 'srs_review', { card_id, revision }, signal)
    }),
    route('/study/api/review/grade', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request)
      if (!parsed.ok) return parsed
      const input = parsed.data
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 3
        || !reviewIdentity(input.card_id, input.revision) || !reviewRatings.has(input.rating)) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '卡片、评分或修订标识无效' } }
      }
      const { card_id, rating, revision } = input
      return runAt(root, 'srs_grade', { card_id, rating, revision }, signal)
    }, 'POST'),
    route('/study/api/rev', async (_root, directory) => ({ ok: true, data: { rev: await revision(directory) } })),
    route('/study/api/state', async (root, directory, signal) => {
      // 读取过程中发生写入时，沿用读取前的版本，让浏览器在下一轮补拉。
      const rev = await revision(directory)
      const [graph, map, status] = await Promise.all([
        runAt(root, 'graph_check', {}, signal),
        runAt(root, 'curriculum_map', {}, signal),
        runAt(root, 'status', {}, signal),
      ])
      const failed = [graph, map, status].find((result) => !result.ok)
      if (failed) return failed
      const { active, paused = [], queue, completion, domains, today, gates, map: mapSummary } = status.data
      const activity = await readMastery(directory, status.data)
      const progress = {
        activity: activity.activity, activityIncomplete: activity.historyTruncated || !!activity.historyError,
        today, completion, domains, canBegin: gates.ok, paused,
        active: active.map(({ question, title, attempt, relearning }) => ({
          question, title, since: attempt?.start_day, verdicts: attempt?.verdicts.length ?? 0, relearning,
          latestVerdict: attempt?.verdicts?.at(-1) ?? null,
        })),
        queue: queue.queue.map(({ question, kind, why }) => ({ question, kind, why })),
      }
      return { ok: true, data: { rev, graph: graph.data, map: map.data, mapSummary, progress } }
    }),
  ]
}
