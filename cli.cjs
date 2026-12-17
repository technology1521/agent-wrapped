#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {parseArgs, TextDecoder} = require('node:util')

const MiB = 1024 * 1024
const limits = {line: 4 * MiB, file: 256 * MiB, total: 2048 * MiB, files: 20000, entries: 100000, lines: 1000000}
const options = {
  help: {type: 'boolean', short: 'h'}, demo: {type: 'boolean'}, local: {type: 'boolean'},
  year: {type: 'string'}, tz: {type: 'string'}, agent: {type: 'string'}, 'hide-hours': {type: 'boolean'},
  lang: {type: 'string'}, json: {type: 'boolean'}, html: {type: 'string'}, svg: {type: 'string'}
}
const usage = [
  'node cli.cjs --demo [--html wrapped.html]',
  'node cli.cjs --local',
  'node cli.cjs FILE.jsonl|DIRECTORY [...]',
  '  [--year YYYY] [--tz UTC] [--agent all|codex|claude] [--lang en|zh]',
  '  [--json] [--html REPORT.html | --svg YEAR.svg [--hide-hours]]'
].join('\n')
let zh = false
const label = (en, cn) => zh ? cn : en
class CliError extends Error {
  constructor(message, status) { super(message); this.status = status }
}
function fail(en, cn, status = 1) { throw new CliError(label(en, cn), status) }

function args(argv) {
  let parsed
  try {
    parsed = parseArgs({args: argv, options, allowPositionals: true, tokens: true})
  } catch {
    fail('Invalid option or missing value. Try --help.', '参数无效或缺少参数值，请查看 --help。', 2)
  }
  const {values: v, positionals: paths, tokens} = parsed
  zh = v.lang === 'zh'
  if (tokens.filter(t => t.kind === 'option').length !== Object.keys(v).length) {
    fail('Use each option once.', '同一参数只能使用一次。', 2)
  }
  const lang = v.lang ?? 'en'
  if (!['en','zh'].includes(lang)) fail('Choose --lang en or zh.', '--lang 请选择 en 或 zh。', 2)
  if (v.help) return {help: true}
  if (Number(!!v.demo) + Number(!!v.local) + Number(paths.length > 0) !== 1 || paths.some(p => !p.trim())) {
    throw new CliError(label('Choose --demo, --local or input paths.', '请选择 --demo、--local 或输入路径。') + '\n' + usage, 2)
  }
  const agent = v.agent ?? 'all'
  if (!['all','claude','codex'].includes(agent)) fail('Choose --agent all, codex or claude.', '--agent 请选择 all、codex 或 claude。', 2)
  if (v.year !== undefined && !/^[1-9]\d{3}$/.test(v.year)) fail('Use a year from 1000 to 9999.', '年份范围为 1000 到 9999。', 2)
  const timeZone = v.tz ?? 'UTC'
  let year = v.year === undefined ? undefined : Number(v.year)
  try {
    if (!/^[A-Za-z][\w.+/-]{0,99}$/.test(timeZone)) throw new RangeError()
    const calendar = new Intl.DateTimeFormat('en-US', {year: 'numeric', timeZone})
    if (v.demo && !year) year = Number(calendar.format(new Date()))
  } catch {
    fail('Use a valid IANA time zone such as UTC or Asia/Shanghai.', '请指定有效时区，例如 UTC 或 Asia/Shanghai。', 2)
  }
  if (v.html !== undefined && v.svg !== undefined) fail('Use either --html or --svg.', '--html 和 --svg 只能选择一个。', 2)
  if (v['hide-hours'] && (!v.svg || v.json)) fail('Use --hide-hours with --svg alone. Detailed reports include hours.', '--hide-hours 仅适用于单独导出 SVG，详细报告包含时段。', 2)
  const output = v.html ?? v.svg
  if (output !== undefined) {
    const ext = v.html !== undefined ? '.html' : '.svg'
    const device = process.platform === 'win32' && (output.slice(path.parse(output).root.length).includes(':') ||
      /^(?:con|prn|aux|nul|com\d|lpt\d)\./i.test(path.basename(output)))
    if (path.extname(output).toLowerCase() !== ext || device) {
      fail('Choose a new ' + ext + ' file.', '请指定新的 ' + ext + ' 文件。', 2)
    }
  }
  return {...v, paths, agent, timeZone, year, lang, output: output && path.resolve(output)}
}

function localPaths(agent) {
  const roots = []
  if (agent !== 'claude') {
    const codex = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
    roots.push(path.join(codex, 'sessions'), path.join(codex, 'archived_sessions'))
  }
  if (agent !== 'codex') {
    const claude = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
    roots.push(path.join(claude, 'projects'))
  }
  return roots
}

const blocked = name => /^(?:\.git|node_modules)$/i.test(name)
const jsonl = name => /\.jsonl$/i.test(name)
const identity = (info, file) => info.ino ? info.dev + '/' + info.ino : file
function linkedParent(file) {
  // An explicit nested path can otherwise bypass the directory walker.
  const parent = path.dirname(file)
  const base = path.parse(parent).root
  let segment = base
  for (const name of parent.slice(base.length).split(path.sep)) {
    segment = path.join(segment, name)
    if (fs.lstatSync(segment, {throwIfNoEntry: false})?.isSymbolicLink()) return true
  }
  return false
}

function collect(v) {
  const files = []
  const seen = new Set()
  let entries = 0, bytes = 0
  const pending = (v.local ? localPaths(v.agent) : v.paths).map(p => ({file: path.resolve(p), root: true}))
  while (pending.length) {
    const {file, root} = pending.pop()
    if (root && (file.split(path.sep).some(blocked) || linkedParent(file))) continue
    const info = fs.lstatSync(file, {bigint: true, throwIfNoEntry: false})
    if (!info) {
      if (root && v.local) continue
      fail('Input not found.', '找不到输入。')
    }
    if (info.isSymbolicLink()) continue
    const id = identity(info, file)
    if (seen.has(id)) continue
    seen.add(id)
    if (info.isDirectory()) {
      const directory = fs.opendirSync(file)
      try {
        let item
        while ((item = directory.readSync())) {
          if (++entries > limits.entries) fail('More than 100,000 directory entries. Select a smaller folder.', '超过 100,000 个目录项，请缩小范围。')
          if (!blocked(item.name) && !item.isSymbolicLink() && (item.isDirectory() || (item.isFile() && jsonl(item.name)))) {
            pending.push({file: path.join(file, item.name), root: false})
          }
        }
      } finally { directory.closeSync() }
    } else if (info.isFile() && jsonl(file)) {
      if (info.size > limits.file) fail('A file exceeds 256 MiB. Select smaller files.', '单个文件超过 256 MiB，请选择较小文件。')
      bytes += Number(info.size)
      if (bytes > limits.total || files.length >= limits.files) {
        fail('Select at most 20,000 files and 2 GiB in total.', '输入最多 20,000 个文件，总计不超过 2 GiB。')
      }
      files.push({file, id, size: Number(info.size)})
    } else if (root) {
      fail('Choose a regular .jsonl file or directory.', '请选择普通 .jsonl 文件或目录。', 2)
    }
  }
  if (!files.length) fail('No .jsonl files found. Try --demo or pass a log folder.', '未找到 .jsonl 文件，请试用 --demo 或指定日志目录。')
  return files.sort((a,b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
}

function readLogs(files) {
  const parser = require('./parse.js').createParser()
  const decoder = new TextDecoder('utf-8', {fatal: true})
  const chunk = Buffer.allocUnsafe(64 * 1024)
  const line = Buffer.allocUnsafe(limits.line)
  let count = 0, length = 0
  function emit() {
    if (++count > limits.lines) fail('More than 1,000,000 lines. Select fewer logs.', '超过 1,000,000 行，请减少日志数量。')
    let text
    try { text = decoder.decode(line.subarray(0, length)) }
    catch { fail('Expected UTF-8 JSONL.', '请使用 UTF-8 编码的 JSONL。') }
    parser.push(text.endsWith('\r') ? text.slice(0,-1) : text)
    length = 0
  }
  for (const {file, id, size} of files) {
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)
    try {
      const info = fs.fstatSync(fd, {bigint: true})
      if (!info.isFile() || identity(info,file) !== id || info.size < size) fail('Input changed. Retry.', '输入文件已变更，请重试。')
      parser.startFile()
      // Only read the original prefix of an active log, even if more lines arrive.
      let left = size
      while (left) {
        const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, left), null)
        if (!n) fail('Input changed. Retry.', '输入文件已变更，请重试。')
        left -= n
        const data = chunk.subarray(0,n)
        let start = 0
        while (start < n) {
          const nl = data.indexOf(10, start)
          const end = nl === -1 ? n : nl
          if (length + end - start > limits.line) fail('A line exceeds 4 MiB.', '单行超过 4 MiB。')
          length += data.copy(line, length, start, end)
          if (nl !== -1) emit()
          start = end + 1
        }
      }
      if (length) emit()
    } finally { fs.closeSync(fd) }
  }
  return parser.finish()
}

function terminal(s, demo) {
  const n = v => v.toLocaleString(zh ? 'zh-CN' : 'en-US')
  const hour = s.peakHour == null ? '—' : String(s.peakHour).padStart(2, '0') + ':00'
  const sample = demo ? label(' · fictional demo', ' · 虚构示例') : ''
  return [
    'Agent Wrapped · ' + s.year + ' · ' + s.timeZone + ' · ' + (s.agent === 'all' ? label('all','全部') : s.agent) + sample,
    label('Sessions ', '会话 ') + n(s.sessions) + label(' · Active days ', ' · 活跃天数 ') + n(s.activeDays) + label(' · Longest streak ', ' · 最长连续天数 ') + n(s.streak),
    label('Prompts ', '提问 ') + n(s.prompts) + label(' · Replies ', ' · 回复 ') + n(s.replies) + label(' · Tool calls ', ' · 工具调用 ') + n(s.tools),
    label('Tokens ', 'Token 数 ') + n(s.tokens) + label(' · Busiest day ', ' · 最活跃日 ') + (s.busiest || '—') + label(' · Peak hour ', ' · 高峰时段 ') + hour
  ].join('\n')
}

function main() {
  const v = args(process.argv.slice(2))
  if (v.help) {
    console.log(usage + '\n' + label(
      'Only --local looks in the default agent folders. UTC by default. HTML or SVG output requires a new file. See CLI.md.',
      '只有 --local 才查找默认日志目录。默认使用 UTC。HTML 或 SVG 需指定新文件。详见 CLI.md。'))
    return
  }
  // Reject unusable destinations before opening any session. Keep exclusive
  // creation at write time to protect against files created during parsing.
  if (v.output) {
    if (linkedParent(v.output)) fail('Choose an output folder without links.', '请选择不经过链接的输出目录。')
    if (fs.lstatSync(v.output, {throwIfNoEntry: false})) fail('Output exists. Choose a new file.', '文件已存在，请指定新文件。')
    if (!fs.lstatSync(path.dirname(v.output), {throwIfNoEntry: false})?.isDirectory()) {
      fail('Choose an existing output directory.', '请选择已有的输出目录。')
    }
  }
  const {demo, summarize} = require('./stats.js')
  let events
  if (v.demo) events = demo(v.year)
  else {
    const parsed = readLogs(collect(v))
    events = parsed.events
    const invalid = parsed.stats.invalid
    if (invalid) console.error(label('Invalid records skipped', '跳过无效记录') + ' · ' + invalid)
    if (!events.length) fail('No recognized activity in these logs.', '这些日志没有可识别的活动。')
  }
  const summary = summarize(events, {year: v.year, timeZone: v.timeZone, agent: v.agent})
  if (v.output) {
    if (linkedParent(v.output)) fail('Choose an output folder without links.', '请选择不经过链接的输出目录。')
    const markup = v.svg
      ? require('./art.js').poster(summary, {lang: v.lang, demo: !!v.demo, theme: 'lime', hideHours:v['hide-hours']})
      : require('./build.cjs').render({summary, demo: !!v.demo, lang: v.lang})
    try { fs.writeFileSync(v.output, markup, {encoding: 'utf8', flag: 'wx', mode: 0o600}) }
    catch (err) {
      if (err.code === 'EEXIST') fail('Output exists. Choose a new file.', '文件已存在，请指定新文件。')
      fail('Could not save report. Choose a writable folder.', '无法写入报告，请选择可写入的目录。')
    }
    console.error(v.svg ? label('Saved SVG poster.', '已保存 SVG 海报。') : label('Saved offline HTML.', '已保存离线 HTML。'))
  }
  if (!v['hide-hours']) console.log(v.json ? JSON.stringify(summary) : terminal(summary, v.demo))
}

try { main() }
catch (err) {
  // Never print the underlying exception, which can include paths or chat text.
  console.error(err instanceof CliError ? err.message : label('Report failed. Check input access and the installation.', '报告生成失败，请检查输入权限和安装文件。'))
  process.exitCode = err instanceof CliError ? err.status : 1
}
