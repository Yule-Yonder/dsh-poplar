import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { textOfContent } from './turn-state.js'

const dayFormat = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' })
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const defaultHome = () => join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'poplar')
const isDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
const isEvidenceId = (id) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function jsonNames(dir) {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith('.json') && isEvidenceId(name.slice(0, -5)))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

// 同一轮次只发布一个文件。临时文件先写完整，再用同卷硬链接原子发布，重复事件不会覆盖原证据。
async function publish(dir, id, value) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const temporary = join(dir, `${randomUUID()}.pending`)
  try {
    await writeFile(temporary, `${JSON.stringify(value)}\n`, { flag: 'wx', mode: 0o600 })
    await link(temporary, join(dir, `${id}.json`))
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  } finally {
    await rm(temporary, { force: true })
  }
}

function textMessage(role, message, event, sessionId) {
  if (typeof message?.id !== 'string' || message.id === '' || !Number.isSafeInteger(event.seq)) return undefined
  const text = textOfContent(message.content)
  if (text.trim() === '') return undefined
  return { role, text, id: digest([sessionId, role, message.id]), seq: event.seq, time: event.time }
}

function pairedEvidence(record, seen = new Set()) {
  const messages = record.messages.filter(({ id }) => !seen.has(id))
  const learner = messages.filter(({ role }) => role === 'learner')
  const tutor = messages.filter(({ role }) => role === 'tutor')
  if (learner.length === 0 || tutor.length === 0) return undefined
  return {
    id: record.id,
    day: record.day,
    sessionId: record.sessionId,
    sources: messages.map(({ id, role, seq }) => ({ id, role, seq })),
    learner: learner.map(({ text }) => text).join('\n\n'),
    tutor: tutor.map(({ text }) => text).join('\n\n'),
  }
}

/** DSH 主会话的本地学习档案。原文文件夹按规范化的库路径划分，文件名只含哈希。 */
export function createStudyCapture({ resolveRoot, isReviewing = () => false, logger, home = defaultHome() }) {
  const active = new Map()
  const finishing = new Map()
  const pauseWrites = new Map()

  async function folder(root) {
    const canonical = await realpath(resolve(root))
    const key = process.platform === 'win32' ? canonical.toLowerCase() : canonical
    return join(home, 'study', digest(key))
  }

  const pausePath = (directory, sessionId) => join(directory, `paused-${digest(sessionId)}`)

  async function status(root, sessionId) {
    await pauseWrites.get(sessionId)
    return { paused: await exists(pausePath(await folder(root), sessionId)) }
  }

  function exclude(sessionId) {
    for (const turn of [active.get(sessionId), ...(finishing.get(sessionId) ?? [])]) {
      if (turn) {
        turn.excluded = true
        turn.messages.clear()
      }
    }
  }

  function setPaused(root, sessionId, paused) {
    if (typeof paused !== 'boolean') throw new TypeError('暂停留档的状态必须为布尔值')
    if (paused) exclude(sessionId)
    const saved = Promise.resolve(pauseWrites.get(sessionId)).catch(() => {}).then(async () => {
      const directory = await folder(root)
      const marker = pausePath(directory, sessionId)
      if (paused) {
        await mkdir(directory, { recursive: true, mode: 0o700 })
        await writeFile(marker, '', { mode: 0o600 })
      } else {
        await rm(marker, { force: true })
      }
      return { paused }
    })
    pauseWrites.set(sessionId, saved)
    return saved.finally(() => {
      if (pauseWrites.get(sessionId) === saved) pauseWrites.delete(sessionId)
    })
  }

  async function eligible(session) {
    await pauseWrites.get(session.id)
    const root = await resolveRoot(session)
    if (!root) return undefined
    const directory = await folder(root)
    if (await exists(pausePath(directory, session.id)) || await isReviewing(root, session.id)) return undefined
    return { root, directory }
  }

  async function finish(session, turn, event) {
    const scope = await turn.scope
    if (!scope || turn.excluded || turn.messages.size === 0) return
    if (await exists(pausePath(scope.directory, session.id)) || await isReviewing(scope.root, session.id)) return
    if (turn.excluded) return
    const messages = [...turn.messages.values()].sort((a, b) => a.seq - b.seq)
    const firstUser = messages.find(({ role }) => role === 'learner')
    if (!firstUser || !Number.isFinite(firstUser.time)) return
    const day = dayFormat.format(firstUser.time)
    const id = digest([session.id, turn.id, turn.start])
    await publish(join(scope.directory, day), id, {
      version: 1, id, day, sessionId: session.id, turn: turn.id,
      end: event.data.reason?.kind, messages,
    })
  }

  function report(error) {
    logger?.warn?.('dsh-poplar: 学习对话留档失败（%s）', error?.code ?? error?.name ?? '未知错误')
  }

  function observe(session, event) {
    const sessionId = session?.id
    if (typeof sessionId !== 'string' || sessionId === '' || session.header?.origin === 'subagent'
      || session.header?.parentSession !== undefined || session.header?.isSeeded === true) return
    const data = event.data ?? {}
    if (event.type === 'turn/start') {
      if (data.turn === undefined || !Number.isSafeInteger(event.seq)) return
      const previous = active.get(sessionId)
      if (previous?.start === event.seq) return
      active.set(sessionId, {
        id: data.turn, start: event.seq, messages: new Map(),
        scope: eligible(session).catch(report),
      })
      return
    }
    const turn = active.get(sessionId)
    if (!turn || (data.turn !== undefined && data.turn !== turn.id)) return
    if (event.type === 'turn/end') {
      active.delete(sessionId)
      const pending = finishing.get(sessionId) ?? new Set()
      pending.add(turn)
      finishing.set(sessionId, pending)
      return finish(session, turn, event).catch(report).finally(() => {
        pending.delete(turn)
        if (pending.size === 0) finishing.delete(sessionId)
      })
    }
    if (turn.excluded) return
    let message
    if (event.type === 'user/message' && data.source?.kind === 'user') {
      message = textMessage('learner', data, event, sessionId)
    } else if (event.type === 'assistant/message' && data.interrupted !== true) {
      message = textMessage('tutor', data.message, event, sessionId)
    }
    if (message && !turn.messages.has(message.id)) turn.messages.set(message.id, message)
  }

  async function read(root, days) {
    const directory = await folder(root)
    const entries = []
    const seen = new Set()
    const previousBySession = new Map()
    for (const day of [...new Set(days)].filter(isDay).sort()) {
      const dir = join(directory, day)
      const records = await Promise.all((await jsonNames(dir)).map(async (name) => JSON.parse(await readFile(join(dir, name), 'utf8'))))
      records.sort((a, b) => a.messages[0].time - b.messages[0].time || a.id.localeCompare(b.id))
      for (const record of records) {
        const evidence = pairedEvidence(record, seen)
        if (!evidence) continue
        const previous = previousBySession.get(record.sessionId)
        if (previous) {
          evidence.previousTutor = previous.text
          evidence.previousTutorSource = previous.source
        }
        const lastTutor = record.messages.findLast(({ role, id }) => role === 'tutor' && !seen.has(id))
        previousBySession.set(record.sessionId, {
          text: lastTutor.text,
          source: { day, evidenceId: record.id, id: lastTutor.id, seq: lastTutor.seq },
        })
        for (const { id } of evidence.sources) seen.add(id)
        entries.push(evidence)
      }
    }
    return entries
  }

  async function readOne(root, day, evidenceId) {
    if (!isDay(day) || !isEvidenceId(evidenceId)) return undefined
    const path = join(await folder(root), day, `${evidenceId}.json`)
    let record
    try {
      record = JSON.parse(await readFile(path, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return undefined
      throw error
    }
    if (record.day !== day || record.id !== evidenceId) return undefined
    const evidence = pairedEvidence(record)
    return evidence && { ...evidence, messages: record.messages.map(({ id, role, seq, text }) => ({ id, role, seq, text })) }
  }

  return { status, setPaused, exclude, read, readOne, observe, forget: (sessionId) => active.delete(sessionId) }
}
