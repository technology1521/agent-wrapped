// Streaming JSONL reader. Keep only numeric events and opaque matching keys.
;(function (root) {
  'use strict'

  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
  const string = x => typeof x === 'string' && /\S/.test(x)
  const count = x => Number.isSafeInteger(x) && x >= 0
  const knownContext = /^\s*(?:#\s*AGENTS\.md instructions for\b|<(?:environment_context|instructions|permissions instructions|turn_aborted|subagent_notification|system-reminder|command-name|command-message|local-command-caveat|local-command-stdout|local-command-stderr|ide_opened_file|ide_selection|task-notification|skills_instructions|collaboration_mode)\b)/i
  const calls = new Set(['function_call', 'custom_tool_call', 'local_shell_call',
    'web_search_call', 'tool_search_call', 'computer_call', 'image_generation_call'])

  // Non-cryptographic fingerprints are private to this parse. Never emit them.
  function key(value) {
    let a = 0x811c9dc5, b = 0x243f6a88
    for (let i = 0; i < value.length; i++) {
      const unit = value.charCodeAt(i)
      a = Math.imul(a ^ unit, 16777619)
      b = Math.imul(b ^ unit, 0x5bd1e995)
      b ^= b >>> 15
    }
    return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36)
  }

  function family(value) {
    if (!string(value) || value.length > 96) return 'other'
    const name = value.toLowerCase()
    if (/^gpt-5(?:\.\d+)?(?:-codex)?(?:-mini|-nano|-pro|-max|-spark)?(?:-\d{4}-\d\d-\d\d)?$/.test(name)) return 'GPT-5'
    if (/^gpt-4(?:o|\.\d+)?(?:-mini|-turbo|-nano)?(?:-\d{4}-\d\d-\d\d)?$/.test(name)) return 'GPT-4'
    if (/^o[134](?:-mini|-pro)?(?:-\d{4}-\d\d-\d\d)?$/.test(name)) return 'o-series'
    const claude = /^claude-(?:\d(?:[-.]\d)?-)?(opus|sonnet|haiku)(?:-\d(?:[-.]\d)?)?(?:-\d{8}|-latest)?$/.exec(name)
    if (claude) return {opus:'Claude Opus', sonnet:'Claude Sonnet', haiku:'Claude Haiku'}[claude[1]]
    return 'other'
  }

  function timestamp(v) {
    if (count(v)) return v <= 253402300799999 ? v : null
    if (typeof v !== 'string' || v.length > 48) return null
    const m = /^(\d{4})-(\d\d)-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(v)
    if (!m) return null
    const ts = Date.parse(v)
    if (!count(ts) || ts > 253402300799999) return null
    // Date.parse normalizes dates such as February 31 in some engines.
    return +m[3] <= new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() ? ts : null
  }

  function hidden(row) {
    return row.isMeta || row.isSidechain || row.isCompactSummary || row.isSynthetic ||
      row.isVisible === false || row.hidden || row.isApiErrorMessage || row.phase === 'analysis' ||
      row.channel === 'analysis' || row.visibility === 'hidden' || row.status === 'in_progress'
  }

  function fingerprint(content, speaker) {
    const parts = []
    for (const item of Array.isArray(content) ? content : [content]) {
      let value
      if (string(item)) value = item
      else if (object(item) && !hidden(item) && !item.thought &&
               ['text','input_text','output_text'].includes(item.type)) value = item.text
      if (string(value) && (speaker !== 'user' || !knownContext.test(value))) parts.push(value)
    }
    return parts.length ? key(parts.join('\n').trim().replace(/\r\n?/g, '\n')) : ''
  }

  function sum(values) {
    if (values.some(v => v != null && !count(v))) return null
    const total = values.reduce((n, v) => n + (v ?? 0), 0)
    return count(total) ? total : null
  }

  function claudeTokens(usage) {
    if (!object(usage)) return null
    let write = usage.cache_creation_input_tokens
    if (write == null && object(usage.cache_creation)) {
      const detail = usage.cache_creation
      write = sum([detail.ephemeral_5m_input_tokens, detail.ephemeral_1h_input_tokens])
      if (write == null) return null
    }
    return sum([usage.input_tokens, usage.output_tokens, write, usage.cache_read_input_tokens])
  }

  function codexTokens(usage) {
    if (!object(usage)) return null
    if (usage.total_tokens != null) return count(usage.total_tokens) ? usage.total_tokens : null
    if (usage.input_tokens == null && usage.output_tokens == null) return null
    return sum([usage.input_tokens, usage.output_tokens])
  }

  function createParser() {
    const stats = {files:0, lines:0, invalid:0, skipped:0, duplicates:0}
    const events = [], ids = new Map(), emitted = new Map(), counters = new Map()
    let file, result

    function startFile() {
      if (result) throw new Error('Parser is finished')
      stats.files++
      file = {codex:'', claude:'', model:'other', speaker:'', pairs:new Map()}
    }

    function sessionNumber(agent, id) {
      const label = agent + '/' + id
      if (!ids.has(label)) ids.set(label, ids.size + 1)
      return ids.get(label)
    }

    // One accepted assistant row can supply text, tools and usage together.
    function emit(agent, session, ts, model, kind, identity, tokens = 0) {
      const id = session + '/' + kind + '/' + identity
      const previous = emitted.get(id)
      if (previous) {
        if (kind === 'usage') previous.tokens = Math.max(previous.tokens, tokens)
        if (previous.model === 'other') previous.model = model
        previous.ts = Math.min(previous.ts, ts)
        return false
      }
      const event = {ts, agent, session, kind, tokens, model}
      emitted.set(id, event)
      events.push(event)
      return true
    }

    function claude(row, ts, fallback) {
      const msg = row.message
      if (!object(msg) || hidden(msg) || (msg.role != null && msg.role !== row.type) ||
          msg.model === '<synthetic>' || msg.error) return 'skipped'
      const sid = row.sessionId || row.session_id
      if (string(sid)) file.claude = key(sid)
      if (!file.claude) file.claude = 'file.' + fallback()
      const session = sessionNumber('claude', file.claude)
      const model = family(msg.model)
      const text = fingerprint(msg.content, row.type)
      const message = row.type === 'assistant' ? [msg.id, row.requestId, row.uuid] : [row.uuid, msg.id]
      const primary = message.find(string)
      const identity = primary ? key(primary) : ts + '/' + fallback()
      let seen = false, added = false
      function add(kind, id, tokens) {
        seen = true
        if (emit('claude',session,ts,model,kind,id,tokens)) added = true
      }
      if (text) add(row.type, identity)
      if (row.type === 'assistant') {
        let index = 0
        if (Array.isArray(msg.content)) for (const block of msg.content) {
          if (!object(block) || hidden(block) || !['tool_use','server_tool_use'].includes(block.type)) continue
          add('tool', string(block.id) ? key(block.id) : identity + '/' + index)
          index++
        }
        const tokens = claudeTokens(msg.usage)
        if (tokens > 0) add('usage', identity, tokens)
      }
      return added ? '' : seen ? 'duplicates' : 'skipped'
    }

    function tokenCount(session, ts, model, info) {
      if (!object(info)) return 'skipped'
      const total = codexTokens(info.total_token_usage)
      const last = codexTokens(info.last_token_usage)
      if (!(total > 0 || (total == null && last > 0))) return 'skipped'
      if (!counters.has(session)) counters.set(session, [])
      counters.get(session).push({ts, model, total, last})
      return ''
    }

    // A rollout often records both event_msg and response_item for one turn.
    function mirrored(source, role, text) {
      if (file.speaker !== role) {
        file.pairs.clear()
        file.speaker = role
      }
      const balance = file.pairs.get(text) || 0
      const step = source === 'event_msg' ? 1 : -1
      file.pairs.set(text, balance + step)
      return balance * step < 0
    }

    function codex(row, ts, fallback) {
      const p = row.payload
      if (!object(p) || hidden(p)) return 'skipped'
      if (row.type === 'session_meta') {
        const sid = [p.id,p.session_id].find(string)
        file.codex = sid ? key(sid) : 'file.' + fallback()
        file.speaker = ''
        file.model = family(p.model)
        return 'skipped'
      }
      if (row.type === 'turn_context') {
        file.model = family(p.model)
        file.speaker = ''
        return 'skipped'
      }
      if (['task_started','task_complete','turn_aborted'].includes(p.type)) file.speaker = ''
      if (!file.codex) file.codex = 'file.' + fallback()
      const session = sessionNumber('codex', file.codex)
      const model = string(p.model) ? family(p.model) : file.model
      if (row.type === 'event_msg' && p.type === 'token_count') {
        return tokenCount(session, ts, model, p.info)
      }
      if (row.type === 'response_item' && calls.has(p.type)) {
        const call = [p.call_id, p.id].find(string)
        const id = call ? key(call) : ts + '/' + fallback()
        return emit('codex',session,ts,model,'tool',id) ? '' : 'duplicates'
      }
      let role, content
      if (row.type === 'event_msg') {
        if (p.type === 'user_message') role = 'user'
        else if (p.type === 'agent_message') role = 'assistant'
        else return 'skipped'
        content = p.message
      } else if (p.type === 'message' && (p.role === 'user' || p.role === 'assistant')) {
        if (p.recipient && p.recipient !== 'all') return 'skipped'
        role = p.role
        content = p.content
      } else return 'skipped'
      const text = fingerprint(content, role)
      if (!text) return 'skipped'
      if (mirrored(row.type,role,text)) return 'duplicates'
      const identity = string(p.id) ? key(p.id) : ts + '/' + text
      return emit('codex',session,ts,model,role,identity) ? '' : 'duplicates'
    }

    function read(row, line) {
      if (!object(row)) return 'invalid'
      if (hidden(row)) return 'skipped'
      const isCodex = ['event_msg','response_item','session_meta','turn_context'].includes(row.type)
      if (!isCodex && row.type !== 'user' && row.type !== 'assistant') return 'skipped'
      const ts = timestamp(row.timestamp)
      if (ts == null && row.type !== 'session_meta' && row.type !== 'turn_context') return 'invalid'
      const fallback = () => key(line)
      return isCodex ? codex(row,ts,fallback) : claude(row,ts,fallback)
    }

    function push(line) {
      if (result) throw new Error('Parser is finished')
      if (!file) startFile()
      if (typeof line === 'string') {
        line = line.trim()
        if (!line) return
      }
      stats.lines++
      if (typeof line !== 'string') { stats.invalid++; return }
      let row
      try { row = JSON.parse(line) } catch { stats.invalid++; return }
      const status = read(row,line)
      if (status) stats[status]++
    }

    function finish() {
      if (result) return result
      // Restore order across overlapping files before differencing counters.
      for (const [session, records] of counters) {
        records.sort((a,b) => a.ts - b.ts || (a.total ?? 0) - (b.total ?? 0))
        let high = 0
        for (const {ts, model, total, last} of records) {
          const tokens = total == null ? last : total - high
          const id = total == null ? 'last/' + ts + '/' + last : 'total/' + total
          if (tokens <= 0 || !emit('codex',session,ts,model,'usage',id,tokens)) stats.duplicates++
          else high += tokens
        }
      }
      events.sort((a,b) => a.ts - b.ts)
      result = {events,stats}
      ids.clear()
      emitted.clear()
      counters.clear()
      file = null
      return result
    }

    return {startFile,push,finish}
  }

  const api = Object.freeze({createParser})
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.AWParse = api
})(globalThis)
