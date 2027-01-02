import { createServer } from 'node:http'
import { createWriteStream } from 'node:fs'
import { join, basename } from 'node:path'

const args = process.argv.slice(2)
const countFlag = args.indexOf('--count')
let left = Infinity
if (countFlag >= 0) {
  left = Number(args[countFlag + 1])
  if (!Number.isInteger(left) || left < 1) throw new Error('Invalid --count value')
  args.splice(countFlag, 2)
}
const folder = args[0]
if (!folder) throw new Error('node tools/anim/takes.ts <folder> [--count N]')
const server = createServer((q, a) => {
  a.setHeader('Access-Control-Allow-Origin', 'http://localhost:5251')
  if (q.method !== 'POST') return a.end()
  const name = basename(q.url ?? '')
  if (name === 'done') {
    a.end('ok')
    server.close()
    return
  }
  if (!/^[a-z]+-takes\.bin$/.test(name)) {
    a.statusCode = 400
    return a.end()
  }
  q.pipe(createWriteStream(join(folder, name)))
    .on('error', (e) => {
      console.error(String(e))
      a.statusCode = 500
      a.end()
    })
    .on('finish', () => {
      console.log(name)
      a.end('ok')
      if (!--left) server.close()
    })
}).listen(5299, '127.0.0.1')
