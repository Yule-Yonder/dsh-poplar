import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { createStudySelection } from './selection.js'
import { readMastery } from './mastery.js'
import { checkUpdate } from './update.js'
import { retestTasks } from './coaching.js'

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

/** 笔记本标注的三种操作 → 引擎命令，和各自另带的字段。命令名只在引擎那边有一份定义，这里是转调表。 */
const NOTEBOOK_ACTIONS = { mark: 'notebook_mark', hide: 'notebook_hide', revise: 'notebook_revise' }
const NOTEBOOK_FIELDS = { mark: ['marks'], hide: ['hidden'], revise: ['field', 'text'] }
const invalidNote = () => ({ ok: false, error: { code: 'BAD_REQUEST', message: '标注的对象或内容无效' } })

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
export function createStudyRoutes({ connection, resolveRoot, runAt, runExploration, runExpansion, coaching, capture, isCoachingSession, logger }) {
  const directories = new Map()
  const selectNodes = createStudySelection({ runAt })
  const coachingSession = async id => coaching && capture && (!isCoachingSession || await isCoachingSession(id))
  const unavailableCoaching = () => ({ ok: false, error: { code: 'REVIEW_SESSION', message: '请在主学习会话中打开学习方式复盘' } })
  const optionalCoaching = (load) => {
    try { return load() } catch { return undefined }
  }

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

  async function revision(directory, root) {
    const parts = await Promise.all(['events.jsonl', 'bank.json'].map((name) => fingerprint(join(directory, name))))
    return createHash('sha256').update([...parts, new Date().toDateString(), optionalCoaching(() => coaching?.revision(root))].join('|')).digest('hex')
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
        const methods = Array.isArray(method) ? method : [method]
        if (!methods.includes(request.method)) return fail(response, 405, 'METHOD', `请使用 ${methods.join(' 或 ')} 请求`)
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

  async function coachingView(root, _directory, signal, params, request) {
    const sessionId = params.get('sessionId').trim()
    if (!await coachingSession(sessionId)) return unavailableCoaching()
    const status = await runAt(root, 'status', {}, signal)
    if (!status.ok) return status
    const cycle = status.data.learning_cycle
    if (request.method === 'POST') {
      const parsed = await readJson(request, 8192)
      if (!parsed.ok) return parsed
      const input = parsed.data
      if (input?.action === 'capture' && typeof input.paused === 'boolean') {
        await capture.setPaused(root, sessionId, input.paused)
      } else {
        const result = coaching.changeReview(root, sessionId, cycle, input)
        if (!result.ok) return result
        if (input.action === 'start') capture.exclude(sessionId)
      }
    }
    return { ok: true, data: { ...coaching.list(root, sessionId, cycle, true), capture: await capture.status(root, sessionId) } }
  }

  return [
    route('/study/api/coaching', coachingView, ['GET', 'POST']),
    route('/study/api/coaching/source', async (root, _directory, _signal, params) => {
      if (!await coachingSession(params.get('sessionId').trim())) return unavailableCoaching()
      const reviewId = params.get('reviewId') ?? ''
      const evidenceId = params.get('evidenceId') ?? ''
      if (!/^[a-f0-9]{24}$/.test(reviewId) || !/^[a-f0-9]{64}$/.test(evidenceId)) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '请从复盘报告中选择一条证据' } }
      }
      const cited = coaching.citedSource(root, reviewId, evidenceId)
      const source = cited && await capture.readOne(root, cited.day, cited.id)
      if (!source) return { ok: false, error: { code: 'REVIEW_SOURCE', message: '本机未找到该原文，仍可查看报告中保存的片段' } }
      const previousRef = cited.previousTutorSource
      if (previousRef) {
        const previous = await capture.readOne(root, previousRef.day, previousRef.evidenceId)
        if (previous?.sessionId === source.sessionId) {
          source.previousTutor = previous.messages.find(message => message.id === previousRef.id)?.text
        }
      }
      return { ok: true, data: source }
    }),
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
    route('/study/api/calendar', (root, _directory, signal) => runAt(root, 'calendar', {}, signal)),
    route('/study/api/calendar/day', (root, _directory, signal, params) => {
      const day = params.get('day')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return { ok: false, error: { code: 'BAD_REQUEST', message: 'day 要写成 YYYY-MM-DD' } }
      return runAt(root, 'calendar_day', { day }, signal)
    }),
    // 笔记本：按知识看学过的题（清单可搜可筛），和按时间看的日历是同一份事件日志。这两条只读；
    // 学员在笔记本上的标注（打标记、隐藏、改文字）走下面的 notebook/edit。
    route('/study/api/notebook', (root, _directory, signal, params) => {
      const filters = [['query', 200], ['domain', 80], ['section', 80], ['mark', 80]]
      const args = {}
      for (const [key, limit] of filters) {
        const value = (params.get(key) ?? '').trim()
        if (value.length > limit) return { ok: false, error: { code: 'BAD_REQUEST', message: '筛选条件过长' } }
        if (value !== '') args[key] = value
      }
      // 学员隐藏的题默认不列；打开「显示已隐藏」才列出来，好让他恢复。
      const shown = params.get('show_hidden')
      if (shown === '1' || shown === 'true') args.show_hidden = true
      return runAt(root, 'notebook', args, signal)
    }),
    route('/study/api/notebook/entry', (root, _directory, signal, params) => {
      const question_id = (params.get('question_id') ?? '').trim()
      if (question_id === '' || question_id.length > 80) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '请从笔记本里选择一道题' } }
      }
      return runAt(root, 'notebook_entry', { question_id }, signal)
    }),
    // 笔记本上的标注：打标记、隐藏（学员眼里的「删除」）、改文字。每条只往事件日志追加一条事件，
    // 学习状态不变；对象和文字合不合规由引擎把关，这里只管请求的形状和字段白名单。
    route('/study/api/notebook/edit', async (root, _directory, signal, _params, request) => {
      const parsed = await readJson(request, 262144)
      if (!parsed.ok) return parsed
      const input = parsed.data
      const action = input && typeof input === 'object' && !Array.isArray(input) ? input.action : undefined
      if (typeof action !== 'string' || !Object.hasOwn(NOTEBOOK_ACTIONS, action)) {
        return { ok: false, error: { code: 'BAD_ACTION', message: '笔记操作不可用' } }
      }
      const allowed = new Set(['action', 'question_id', 'target', 'index', ...NOTEBOOK_FIELDS[action]])
      if (Object.keys(input).some((key) => !allowed.has(key))) {
        return { ok: false, error: { code: 'BAD_REQUEST', message: '笔记操作带有不认识的参数' } }
      }
      // 整道题只带题号；一条记录带它的事件序号；复测事件里的判定再带第几条。
      const args = {}
      if (input.question_id !== undefined) {
        const id = input.question_id
        if (typeof id !== 'string' || id === '' || id !== id.trim() || id.length > 80 || /[\u0000-\u001f\u007f]/.test(id)) return invalidNote()
        args.question_id = id
      }
      if (input.target !== undefined) {
        if (!Number.isSafeInteger(input.target) || input.target < 1) return invalidNote()
        args.target = input.target
      }
      if (input.index !== undefined) {
        if (args.target === undefined || !Number.isSafeInteger(input.index) || input.index < 0) return invalidNote()
        args.index = input.index
      }
      if (action === 'mark') {
        const marks = input.marks
        if (!Array.isArray(marks) || marks.length > 6 || marks.some((mark) => typeof mark !== 'string' || mark.length > 12 || /[\u0000-\u001f\u007f]/.test(mark))) {
          return { ok: false, error: { code: 'BAD_REQUEST', message: '标记无效：每个最多 12 个字，一条记录最多 6 个' } }
        }
        args.marks = marks.map((mark) => mark.trim()).filter(Boolean)
      }
      if (action === 'hide' && input.hidden !== undefined) {
        if (typeof input.hidden !== 'boolean') return invalidNote()
        args.hidden = input.hidden
      }
      if (action === 'revise') {
        // 改的是哪一段：问、回答、批改、备注，或收尾复述里第几条逐句批改的批注（corrections.3.note）。
        if (args.target === undefined || typeof input.field !== 'string' || !/^[a-z]+(?:\.\d+\.note)?$/.test(input.field)) return invalidNote()
        if (input.text !== undefined && (typeof input.text !== 'string' || input.text.length > 20000)) {
          return { ok: false, error: { code: 'BAD_REQUEST', message: '这段文字太长了，最多 20000 个字' } }
        }
        args.field = input.field
        if (input.text !== undefined) args.text = input.text
      }
      return runAt(root, NOTEBOOK_ACTIONS[action], args, signal)
    }, 'POST'),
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
    route('/study/api/rev', async (root, directory) => ({ ok: true, data: { rev: await revision(directory, root) } })),
    route('/study/api/state', async (root, directory, signal, params) => {
      // 读取过程中发生写入时，沿用读取前的版本，让浏览器在下一轮补拉。
      const rev = await revision(directory, root)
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
        retestTasks: retestTasks(queue),
        coaching: optionalCoaching(() => coaching?.list(root, params.get('sessionId').trim(), status.data.learning_cycle)),
      }
      return { ok: true, data: { rev, graph: graph.data, map: map.data, mapSummary, progress } }
    }),
  ]
}
