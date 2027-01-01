import { validIndex } from '../src/audio/bank.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = (f: string) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'),
  guide = read('REMIX.md')
const NEW = [...guide.matchAll(/^```ts (src\/\S+)$/gm)].map((m) => m[1])
const prose = guide.replace(/^```[\s\S]*?^```$/gm, ''),
  spans = [...prose.matchAll(/`([^`\n]+)`/g)].map((m) => m[1])

test('every file named in the guide is there', () => {
  const files = [
    ...new Set(
      spans
        .map((s) => s.split('?')[0])
        .filter(
          (s) =>
            /^(src|test|dev|docs|public|tools)\/[\w./-]*$/.test(s) || /^(LICENSE|[\w-]+\.(html|md|jpg|json))$/.test(s),
        ),
    ),
  ].filter((f) => !NEW.includes(f) && f !== 'remix.md')
  for (const f of ['LICENSE', 'openwebarcade.json', 'cover.jpg', 'public/fonts/archivo-OFL.txt'])
    assert.ok(files.includes(f), `${f} is not looked at`)
  assert.ok(files.length > 40, `only ${files.length} files found`)
  assert.equal(NEW.length, 2)
  for (const f of files) assert.ok(existsSync(new URL('../' + f, import.meta.url)), `${f} is not there`)
})

test('every value in the table of numbers is in the file it names', () => {
  const rows = guide
    .split('## Change the numbers')[1]
    .split('\n## ')[0]
    .split('\n')
    .filter((l) => /^\| `/.test(l))
  assert.ok(rows.length > 12)
  for (const row of rows) {
    const [, names, where] = row.split('|'),
      code = read(present(/`([^`]+)`/.exec(where))[1])
    for (const [, n] of names.matchAll(/`([^`]+)`/g))
      assert.match(code, new RegExp(`\\b${n}\\b`), `${n} is not in ${where.trim()}`)
  }
})

test('the constants and functions the guide sends people to are where it says', () => {
  const AT = {
    'src/sim/moves.ts': ['FIGHTERS'],
    'src/sim/kits/free.ts': ['SEEN'],
    'src/sim/kits/scenes.ts': ['FINISHERS'],
    'src/fighter/mako/index.ts': ['createMako', 'LOOK'],
    'src/fighter/sable/index.ts': ['createSable', 'LOOK'],
    'src/ui/facts.ts': ['LINES'],
    'src/ui/calls.ts': ['BIG', 'finish:'],
    'src/ui/logo.ts': ["'LAST'", "'RITES'", 'draw'],
    'src/ui/ui.css': ['--bone', '--dim', '--hot', '--ember'],
    'src/game/hints.ts': ['LESSONS'],
    'src/stage/index.ts': ['MOODS', 'key', 'pour', 'door', 'moon'],
    'src/stage/workers.ts': ['JACKET', 'SHIRT', 'SCARF'],
    'src/fx/liquid.ts': ['WET'],
    'src/game/flow.ts': ['FIGHT'],
  }
  for (const [file, names] of Object.entries(AT)) {
    const code = read(file)
    for (const n of names) {
      assert.ok(code.includes(n), `${n} is not in ${file}`)
      assert.ok(guide.includes(n.replace(/^'|'$|:$/g, '')), `the guide does not name ${n}`)
    }
  }
  const bank: unknown = JSON.parse(read('public/audio/bank.json'))
  assert.ok(validIndex(bank))
  const { sounds } = bank
  for (const n of [
    'call_mako',
    'chant_mako',
    'mako_win',
    'call_sable',
    'chant_sable',
    'sable_win',
    'throw_blade',
    'chain',
    'cheer',
    'gasp',
    'ooh',
    'boo',
    'menu',
    'tension',
    'fight_1',
    'fight_5',
    'victory',
    'call_rites',
  ])
    assert.ok(sounds[n], n)
})

test('what the worked example replaces is in the code, once and word for word', () => {
  const AT = {
    'src/fighter/create.ts': [
      "Omit<FighterModel, 'url'>",
      'look = {},',
      "if (quality !== 'low') roundBody(body.meshes)",
    ],
    'src/fighter/mako/index.ts': ["look: LOOK[quality === 'low' ? 'low' : 'high'],"],
    'src/fighter/sable/index.ts': ['look: LOOK })'],
    'src/sim/kits/mako.ts': ["name: 'MAKO',"],
    'src/audio/bank.ts': ['return { sounds, files }'],
    'test/flow.test.ts': ["['Mako', 'Sable']"],
  }
  for (const [file, texts] of Object.entries(AT))
    for (const x of texts) {
      assert.ok(guide.includes('`' + x + '`'), `the guide does not say ${x}`)
      assert.equal(read(file).split(x).length, 2, `${file}: ${x}`)
    }
})
