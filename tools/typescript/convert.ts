import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, normalize } from 'node:path'
import prettier from 'prettier'
import { listed, strip, type Note } from './notes.ts'

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 })
const files = git('ls-files').trim().split('\n')
const code = files.filter((f) => /\.m?js$/.test(f) && !f.startsWith('public/'))
const already = files.filter((f) => /\.ts$/.test(f) && !f.startsWith('tools/typescript/') && !/config\.ts$/.test(f))
const known = new Set(code)
const ends = new Map<string, string>()
for (const f of code)
  for (let p = f; ; p = p.slice(p.indexOf('/') + 1)) {
    ends.set(p, f)
    if (!p.includes('/')) break
  }
const toTs = (p: string) => p.replace(/\.m?js$/, '.ts')

export function paths(text: string, from: string) {
  return text
    .replace(/[\w@./*-]*[\w*]\.m?js\b/g, (hit, at: number) => {
      if (
        /(?:^|\/)(?:three|node_modules)\/|three\.js$/i.test(hit) ||
        /https?:\/\/\S*$/.test(text.slice(Math.max(0, at - 90), at))
      )
        return hit
      const clean = hit.replace(/^\/+/, '')
      if (hit.includes('*')) return toTs(hit)
      if (known.has(normalize(join(dirname(from), hit))) || known.has(clean) || known.has('src/' + clean))
        return toTs(hit)
      return ends.has(clean.replace(/^(?:\.\.?\/)+/, '')) ? toTs(hit) : hit
    })
    .replace(/(\$\{[^}`]*\})\.m?js\b/g, '$1.ts')
    .replace(/endsWith\((['"])\.m?js\1\)/g, "endsWith('.ts')")
}

const notes: Note[] = []
const options = { ...(await prettier.resolveConfig('tools/typescript/convert.ts')), parser: 'typescript' }
for (const file of [...code, ...already]) {
  const text = readFileSync(file, 'utf8'),
    target = toTs(file)
  const bare = paths(strip(target, text, notes), file)
  let done: string
  try {
    done = await prettier.format(bare, options)
  } catch (e) {
    throw new Error(`${file} could not be read`, { cause: e })
  }
  if (target !== file) renameSync(file, target)
  writeFileSync(target, done)
}
for (const file of files.filter(
  (f) => /\.(html|py|sh|md|json|yml|css)$/.test(f) && !/package(-lock)?\.json$/.test(f) && !f.startsWith('public/'),
)) {
  const text = readFileSync(file, 'utf8'),
    next = paths(text, file)
  if (next !== text) writeFileSync(file, next)
}
mkdirSync('docs/notes', { recursive: true })
const areas = new Map<string, Note[]>()
for (const n of notes) {
  const p = n.file.split('/'),
    area = p[0] === 'src' ? (p.length > 2 ? p[1] : 'src') : p[0].replace(/\.ts$/, '')
  areas.set(area, [...(areas.get(area) ?? []), n])
}
for (const [area, list] of areas) {
  const byFile = new Map<string, Note[]>()
  for (const n of list) byFile.set(n.file, [...(byFile.get(n.file) ?? []), n])
  const body = [...byFile]
    .map(([file, list]) => `## ${file}\n\n${listed(list, (text) => paths(text, file))}\n`)
    .join('\n')
  writeFileSync(
    `docs/notes/${area}.md`,
    `# Notes on ${area === 'src' ? 'the files right under src' : area}\n\nWhat the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.\n\n${body}`,
  )
}
console.log(
  `${code.length} files renamed, ${notes.length} notes in docs/notes (${[...areas.keys()].map((a) => basename(a)).join(', ')})`,
)
