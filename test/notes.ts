import { parse, simpleTraverse, AST_NODE_TYPES, AST_TOKEN_TYPES } from '@typescript-eslint/typescript-estree'

type Range = [number, number]
export interface Note {
  file: string
  where: string
  text: string
  title: boolean
  fixed: boolean
}

const KEEP = /@vite-ignore|@__PURE__|@license|@preserve|SPDX|copyright|\(c\) \d{4}|Licen[cs]e\b|\bCC0\b|\bCC BY\b/
const KEYWORDS = new Set(
  'if for else while do switch case default return throw try catch finally new await import export this super delete typeof void yield break continue'.split(
    ' ',
  ),
)
const SHADER = /\bgl_|\bvec[234]\b|\buniform\b|\bfloat\b/
const SLOT = /^[A-Z][A-Z0-9_]+$/

interface Comment {
  range: Range
  value: string
  line: boolean
  shader: boolean
}

function shaderComments(start: number, raw: string): Comment[] {
  if (!SHADER.test(raw)) return []
  return [...raw.matchAll(/\/\/((?:(?!\\n)[^\n])*)/g)]
    .filter((m) => !SLOT.test(m[1].trim()) && !raw.slice(0, m.index).endsWith(':'))
    .map((m) => ({
      range: [start + m.index, start + m.index + m[0].length],
      value: m[1],
      line: true,
      shader: true,
    }))
}

export function declared(code: string): string {
  const start = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?/.exec(code)?.[0].length ?? 0
  const rest = code.slice(start)
  const named = /^(?:const|let|class|function\*?|static|get|set)\s+([\w$]+)/.exec(rest)
  const typed = /^(?:float|void|bool|int|u?vec[234]|mat[234])\s+(\w+)/.exec(rest)
  const given = /^(?:this\.)?([\w$]+)\s*[=:](?![=:])/.exec(rest)
  const method = /^([\w$]+)\s*\([^()]*\)\s*\{/.exec(rest)
  const name = (named ?? typed ?? given ?? method)?.[1] ?? ''
  return KEYWORDS.has(name) ? '' : name
}

export function strip(file: string, text: string, notes: Note[]): string {
  const ast = parse(text, { comment: true, loc: true, range: true, jsx: false, errorOnUnknownASTType: false })
  const spans: { range: Range; name: string }[] = []
  const found: Comment[] = (ast.comments ?? []).map((c) => ({
    range: c.range,
    value: c.value,
    line: c.type === AST_TOKEN_TYPES.Line,
    shader: false,
  }))
  simpleTraverse(ast, {
    enter(node, parent) {
      let name = ''
      if (node.type === AST_NODE_TYPES.TemplateElement) found.push(...shaderComments(node.range[0] + 1, node.value.raw))
      else if (node.type === AST_NODE_TYPES.FunctionDeclaration || node.type === AST_NODE_TYPES.ClassDeclaration)
        name = node.id?.name ?? ''
      else if (node.type === AST_NODE_TYPES.MethodDefinition && node.key.type === AST_NODE_TYPES.Identifier)
        name = node.key.name
      else if (
        (node.type === AST_NODE_TYPES.ArrowFunctionExpression || node.type === AST_NODE_TYPES.FunctionExpression) &&
        parent?.type === AST_NODE_TYPES.VariableDeclarator &&
        parent.id.type === AST_NODE_TYPES.Identifier
      )
        name = parent.id.name
      else if (
        (node.type === AST_NODE_TYPES.ArrowFunctionExpression || node.type === AST_NODE_TYPES.FunctionExpression) &&
        parent?.type === AST_NODE_TYPES.Property &&
        parent.key.type === AST_NODE_TYPES.Identifier
      )
        name = parent.key.name
      if (name) spans.push({ range: node.range, name })
    },
  })
  const drop = found
    .filter((c) => !KEEP.test(c.value) && !(c.range[0] === 0 && text.startsWith('#!')))
    .sort((a, b) => a.range[0] - b.range[0])
  const column = (at: number): number => at - text.lastIndexOf('\n', at - 1)
  let last: { end: number; column: number; note: Note } | null = null
  for (const c of drop) {
    const raw = c.value.replace(/^\s*\*+/gm, ' ').replace(/\s+/g, ' ')
    const words = raw.replace(/^[\s\-=*#]+|[\s\-=*#]+$/g, '')
    if (!/[A-Za-z]{2}/.test(words) || /^glsl$/i.test(words)) continue
    const title = /^\s*[-=]{3,}/.test(raw)
    const before = text.slice(text.lastIndexOf('\n', c.range[0] - 1) + 1, c.range[0]).trim()
    const joins =
      last &&
      !last.note.title &&
      !title &&
      c.line &&
      !before &&
      !text.slice(last.end, c.range[0]).trim() &&
      last.column === column(c.range[0])
    if (last && joins) {
      last.note.text += ' ' + words
      last.end = c.range[1]
      if (!last.note.fixed) last.note.where = placed(c, '')
      continue
    }
    const note = { file, where: placed(c, before), text: words, title, fixed: !!before }
    notes.push(note)
    last = { end: c.range[1], column: column(c.range[0]), note }
  }
  function placed(c: Comment, before: string): string {
    const inside = spans.filter((s) => s.range[0] <= c.range[0] && s.range[1] >= c.range[1]).map((s) => s.name)
    const own = declared(before || text.slice(c.range[1]))
    return [...inside, own].filter((x, i, all) => x && x !== all[i - 1]).join('.')
  }
  for (const note of notes) {
    const about = /^([A-Za-z_$][\w$]*): (.+)$/.exec(note.text)
    if (note.file !== file || !about || /\b\w+: /.test(about[2])) continue
    const place = note.where.split('.')
    if (place.at(-1) === about[1]) note.text = about[2]
    else if (new RegExp(`(?:const|let|,|\\{|^)\\s*${about[1].replaceAll('$', '\\$')}\\s*[=:]`, 'm').test(text)) {
      const inner = spans.some((s) => s.name === place.at(-1))
      note.where = [...(inner ? place : place.slice(0, -1)), about[1]].join('.')
      note.text = about[2]
    }
  }
  let out = text
  for (const c of [...drop].reverse()) {
    let [a, b] = c.range
    while (a > 0 && /[ \t]/.test(out[a - 1])) a--
    const alone = (a === 0 || out[a - 1] === '\n') && (b >= out.length || /^[ \t]*(\n|$)/.test(out.slice(b, b + 200)))
    if (alone) {
      const end = out.indexOf('\n', b)
      b = end < 0 ? out.length : end + 1
      out = out.slice(0, a) + out.slice(b)
    } else out = out.slice(0, a) + (c.shader ? '' : /\n/.test(c.value) ? '\n' : ' ') + out.slice(b)
  }
  return out
}

export function listed(notes: readonly Note[], paths: (text: string) => string): string {
  const lines: string[] = []
  let groups = new Map<string, string[]>()
  let heading = ''
  const flush = (): void => {
    if (heading && groups.size) lines.push('', `### ${heading}`, '')
    heading = ''
    for (const [where, texts] of groups) {
      if (!where) lines.push(...texts.map((t) => `- ${t}`))
      else if (texts.length === 1) lines.push(`- \`${where}\`: ${texts[0]}`)
      else lines.push(`- \`${where}\`:`, ...texts.map((t) => `  - ${t}`))
    }
    groups = new Map()
  }
  for (const note of notes) {
    const text = paths(note.text)
    if (note.title) {
      flush()
      heading = text[0].toUpperCase() + text.slice(1)
    } else groups.set(note.where, [...(groups.get(note.where) ?? []), text])
  }
  flush()
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
