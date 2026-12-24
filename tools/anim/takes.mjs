// Receives the packed takes from dev/pack.html and writes them into a folder outside of this repository: node tools/anim/takes.mjs <folder>
import { createServer } from 'node:http'
import { createWriteStream } from 'node:fs'
import { join, basename } from 'node:path'

const folder = process.argv[2]; if (!folder) throw new Error('node tools/anim/takes.mjs <folder>'); let left = 2
const server = createServer((q, a) => {
  a.setHeader('Access-Control-Allow-Origin', 'http://localhost:5251'); if (q.method !== 'POST') return a.end(); const name = basename(q.url); if (!/^[a-z]+-takes\.bin$/.test(name)) { a.statusCode = 400; return a.end() }
  q.pipe(createWriteStream(join(folder, name))).on('error', (e) => { console.error(String(e)); a.statusCode = 500; a.end() }).on('finish', () => { console.log(name); a.end('ok'); if (!--left) server.close() })
}).listen(5299, '127.0.0.1')
