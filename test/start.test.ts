import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

import ts from 'typescript'

const ROOT = resolve(import.meta.dirname, '..')
function eagerImports(file: string, text: string): string[] {
  const names: string[] = []
  for (const statement of ts.createSourceFile(file, text, ts.ScriptTarget.Latest).statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue
    if (
      ts.isImportDeclaration(statement)
        ? statement.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword
        : statement.isTypeOnly
    )
      continue
    const path = statement.moduleSpecifier
    if (path && ts.isStringLiteral(path) && path.text.startsWith('.')) names.push(path.text.split('?')[0])
  }
  return names
}
test('the title follows static imports and re-exports, including side effects', () => {
  const code = [
    "import type { Rig } from './rig.ts'",
    "import './initial.ts'",
    "export type { Actor } from './cast.ts'",
    "export { mount } from './boot.ts'",
    "import { go } from './menu.ts?mode=title'",
    "const later=import('./later.ts')",
  ].join('\n')
  assert.deepEqual(eagerImports('main.ts', code), ['./initial.ts', './boot.ts', './menu.ts'])
})
function start(file: string) {
  const seen = new Map<string, string | null>(),
    todo: [string, string | null][] = [[resolve(ROOT, file), null]]
  while (todo.length) {
    const entry = todo.pop()
    if (!entry) break
    const [f, by] = entry
    if (seen.has(f) || !existsSync(f)) continue
    seen.set(f, by)
    if (/\.(m?js|ts)$/.test(f))
      for (const to of eagerImports(f, readFileSync(f, 'utf8'))) todo.push([resolve(dirname(f), to), f])
  }
  return seen
}
const way = (seen: ReturnType<typeof start>, f: string | null | undefined) => {
  const l = []
  for (; f; f = seen.get(f)) l.unshift(relative(ROOT, f))
  return l.join(' > ')
}

test('the title does not wait for data that only one fighter needs', () => {
  const seen = start('src/main.ts'),
    files = [...seen.keys()]
  assert.ok(files.length > 60 && files.some((f) => f.endsWith('src/view/world.ts')), `${files.length} files found`)
  const large = files.filter((f) => statSync(f).size > 200000)
  assert.deepEqual(
    large.map((f) => way(seen, f)),
    [],
    'too large for the start, load it with import() where it is needed',
  )
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 4e6)
})
