// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createMaker } from '../src/ui/maker.ts'

const LINK = 'https://mergestorm.ai/?utm_source=last-rites&utm_medium=game&utm_campaign=built-by'
function page(OWA) {
  const heard = {},
    line = {
      text: '',
      set: {},
      append(t) {
        this.text += t
      },
      setAttribute(k, v) {
        this.set[k] = v
      },
      addEventListener(name, fn) {
        heard[name] = fn
      },
    }
  globalThis.document = { createElement: (tag) => Object.assign(line, { tag }) }
  globalThis.window = { OWA }
  createMaker()
  return {
    line,
    send(name, data = {}) {
      const e = {
        kept: false,
        stopped: false,
        preventDefault() {
          e.kept = true
        },
        stopPropagation() {
          e.stopped = true
        },
        ...data,
      }
      heard[name](e)
      return e
    },
  }
}
test.afterEach(() => {
  delete globalThis.document
  delete globalThis.window
})

test('the credit names Mergestorm and links to it in a new tab', () => {
  const { line } = page()
  assert.equal(line.tag, 'a')
  assert.equal(line.text, 'Built by Mergestorm')
  assert.deepEqual(line.set, { id: 'maker', href: LINK, target: '_blank', rel: 'noopener' })
})
test('the credit stands on the title and is out of reach as soon as the title leaves', () => {
  const code = readFileSync(new URL('../src/ui/screens.ts', import.meta.url), 'utf8'),
    from = code.indexOf('maker = createMaker()'),
    title = code.slice(code.lastIndexOf('\n  const ', from), code.indexOf('\n  const ', from)).replace(/\s+/g, ' ')
  assert.match(title, /maker = createMaker\(\)/)
  assert.match(title, /s\.box\.append\([^;]*, maker\)/)
  assert.match(title, /s\.put\(maker/)
  assert.match(title, /s\.came = \(\) => \{ maker\.inert = false/)
  assert.match(title, /s\.went = \(\) => \{ maker\.inert = true/)
})
test('on Open Web Arcade the site opens the link, everywhere else the browser does', () => {
  const opened = [],
    there = page({ open: (url) => opened.push(url) })
  assert.ok(there.send('click').kept)
  assert.deepEqual(opened, [LINK])
  for (const site of [undefined, {}]) assert.ok(!page(site).send('click').kept)
})
test('Enter and Space on the credit never reach the menu, all other keys do', () => {
  const { send } = page()
  for (const code of ['Enter', 'NumpadEnter']) {
    const e = send('keydown', { code })
    assert.ok(e.stopped && !e.kept, 'the browser follows the link')
    assert.ok(send('keydown', { code, repeat: true }).kept, 'once')
  }
  const e = send('keydown', { code: 'Space' })
  assert.ok(e.stopped && e.kept)
  for (const code of ['Tab', 'KeyS', 'ArrowDown']) assert.ok(!send('keydown', { code }).stopped)
})
