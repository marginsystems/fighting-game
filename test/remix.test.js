// REMIX.md is a guide for agents that change this game. It may only name files and values that are there.
// This test is for the repository of the original game: if a change turns it red here, the guide sends people to something that moved, so put the new place into REMIX.md.
// A remix changes those very places on purpose, so it deletes this file. All tests of the game itself stay.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), guide = read('REMIX.md')
// the files that the worked example makes, and the one that only the published game has
const NEW = [...guide.matchAll(/^```js\n\/\/ (src\/\S+)$/gm)].map((m) => m[1])
const prose = guide.replace(/^```[\s\S]*?^```$/gm, ''), spans = [...prose.matchAll(/`([^`\n]+)`/g)].map((m) => m[1])

test('every file named in the guide is there', () => {
  const files = [...new Set(spans.map((s) => s.split('?')[0]).filter((s) => /^(src|test|dev|docs|public|tools)\/[\w./-]*$/.test(s) || /^(LICENSE|[\w-]+\.(html|md|jpg|json))$/.test(s)))].filter((f) => !NEW.includes(f) && f !== 'remix.md')
  for (const f of ['LICENSE', 'openwebarcade.json', 'cover.jpg', 'public/fonts/archivo-OFL.txt']) assert.ok(files.includes(f), `${f} is not looked at`)
  assert.ok(files.length > 40, `only ${files.length} files found`); assert.equal(NEW.length, 2)
  for (const f of files) assert.ok(existsSync(new URL('../' + f, import.meta.url)), `${f} is not there`)
})

test('every value in the table of numbers is in the file it names', () => {
  const rows = guide.split('## Change the numbers')[1].split('\n## ')[0].split('\n').filter((l) => /^\| `/.test(l)); assert.ok(rows.length > 12)
  for (const row of rows) {
    const [, names, where] = row.split('|'), code = read(/`([^`]+)`/.exec(where)[1])
    for (const [, n] of names.matchAll(/`([^`]+)`/g)) assert.match(code, new RegExp(`\\b${n}\\b`), `${n} is not in ${where.trim()}`)
  }
})

test('the constants and functions the guide sends people to are where it says', () => {
  const AT = {
    'src/sim/moves.js': ['FIGHTERS', 'SEEN', 'FINISHERS'], 'src/fighter/mako/index.js': ['createMako', 'LOOK'], 'src/fighter/sable/index.js': ['createSable', 'LOOK'],
    'src/ui/facts.js': ['LINES'], 'src/ui/calls.js': ['BIG', 'finish:'], 'src/ui/logo.js': ["'LAST'", "'RITES'", 'draw'], 'src/ui/ui.css': ['--bone', '--dim', '--hot', '--ember'], 'src/game/hints.js': ['LESSONS'], 'src/stage/index.js': ['MOODS', 'key', 'pour', 'door', 'moon'],
    'src/stage/workers.js': ['JACKET', 'SHIRT', 'SCARF'], 'src/fx/liquid.js': ['WET'], 'src/game/flow.js': ['FIGHT'],
  }
  for (const [file, names] of Object.entries(AT)) { const code = read(file); for (const n of names) { assert.ok(code.includes(n), `${n} is not in ${file}`); assert.ok(guide.includes(n.replace(/^'|'$|:$/g, '')), `the guide does not name ${n}`) } }
  const { sounds } = JSON.parse(read('public/audio/bank.json')); for (const n of ['call_mako', 'chant_mako', 'mako_win', 'call_sable', 'chant_sable', 'sable_win', 'throw_blade', 'chain', 'cheer', 'gasp', 'ooh', 'boo', 'menu', 'tension', 'fight_1', 'fight_5', 'victory', 'call_rites']) assert.ok(sounds[n], n)
})

test('what the worked example replaces is in the code, once and word for word', () => {
  const AT = {
    'src/fighter/create.js': ['look = {} }) {', "if (quality !== 'low') roundBody(body.meshes)"], 'src/fighter/mako/index.js': ["look: LOOK[quality === 'low' ? 'low' : 'high'] })"], 'src/fighter/sable/index.js': ['look: LOOK })'],
    'src/sim/moves.js': ['// The free bodies strike with clips made by hand'], 'src/audio/bank.js': ['return { sounds, files }'], 'test/flow.test.js': ["['Mako', 'Sable']"],
  }
  for (const [file, texts] of Object.entries(AT)) for (const x of texts) { assert.ok(guide.includes('`' + x + '`'), `the guide does not say ${x}`); assert.equal(read(file).split(x).length, 2, `${file}: ${x}`) }
})
