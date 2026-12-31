// The sandbox owns no account secrets. Only the arcade parent can supply a
// player card or a short-lived ticket for the Last Rites service.
import { RULES } from './replay.js'

const SERVER = 'wss://rt.openwebarcade.com/v1/last-rites'
const HOSTS = ['https://openwebarcade.com', 'https://last-rites.openwebarcade.com']
export const roomCode = (value) => {
  const code = String(value || '').trim().toUpperCase()
  return /^[A-Z0-9]{8}$/.test(code) ? code : ''
}
export const inviteLink = (code) => 'https://last-rites.openwebarcade.com/?room=' + roomCode(code)
let requestId = 0
export function arcadeHost(win = globalThis.window) {
  if (!win?.parent || win.parent === win) return null
  const local = ['localhost', '127.0.0.1'].includes(win.location.hostname)
  const ask = (owa, fields) => new Promise((resolve, reject) => {
    const id = 'lr-' + (++requestId)
    const finish = (reply) => {
      clearTimeout(timer)
      win.removeEventListener('message', receive)
      if (reply?.ok === true) resolve(reply)
      else reject(new Error('Open Web Arcade could not connect. Try again.'))
    }
    const receive = ({ source, origin, data }) => {
      if (source !== win.parent || !(HOSTS.includes(origin) || (local && origin === win.location.origin))) return
      if (data?.owa === owa && data.id === id) finish(data)
    }
    const timer = setTimeout(finish, 12000)
    win.addEventListener('message', receive)
    win.parent.postMessage({ owa, id, ...fields }, '*')
  })
  return {
    profile: (action, fighter) => ask('fighter-profile', { action, fighter }).then(r => r.profile),
    room: room => win.parent.postMessage({ owa: 'room', room }, '*'),
    async connect() {
      const { server, ticket } = await ask('realtime-ticket')
      if ((server !== SERVER && !(local && server === 'ws://127.0.0.1:8798/v1/last-rites')) ||
          typeof ticket !== 'string' || !ticket) throw new Error('Invalid match service.')
      return { socket: new win.WebSocket(server), ticket }
    },
  }
}

// The server sends consecutive pairs of inputs, not poses. Only these ticks
// advance combat. A packet arriving late can slow presentation but cannot
// change the order of moves, grant free hits or skip part of a combo.
export function frameStream() {
  const pending = []
  let next = 0, elapsed = 0, primed = false
  return {
    add({ tick, frames }) {
      if (!Number.isSafeInteger(tick) || tick < 0 || tick > next || !Array.isArray(frames) || !frames.length) return false
      if (tick + frames.length <= next) return true
      const fresh = frames.slice(next - tick)
      // a page behind another one draws nothing for a while: the fight goes on there, and is caught up with
      if (pending.length + fresh.length > 10800 || !fresh.every(row => Array.isArray(row) && row.length === 2 &&
        row.every(n => Number.isInteger(n) && n >= 0 && n <= 4095))) return false
      pending.push(...fresh)
      next += fresh.length
      return true
    },
    read(dt, step) {
      if (!primed && !pending.length) return 0
      primed = true
      elapsed = Math.min(4, elapsed + dt * 60)
      // Normally hold just one tick for jitter. Catch up after a stalled draw
      // without advancing the sim past the last confirmed pair.
      const count = Math.min(pending.length, Math.max(12, pending.length >> 4), Math.max(Math.floor(elapsed), pending.length - 3))
      for (let i = 0; i < count; i++) step(...pending.shift())
      elapsed = Math.max(0, elapsed - count)
      return Math.min(1, elapsed)
    },
  }
}

const errors = {
  missing: 'Room closed. Check the code or ask for a new invite.',
  full: 'That room already has two fighters.',
  busy: 'You’re already connected. Close your other fight first.',
  timeout: 'Room expired. Start a new fight.',
  version: 'Reload Last Rites for the latest version.',
  rate: 'Too many requests. Try again in a moment.',
}
const away = { busy: 'You are already here in three other windows.' }          // the open world
// rules: the server pairs only players whose rules are the same, or each would see another fight
export function duel(host, options, callbacks) {
  let socket, closed = false, stream, timer, stage = 'connecting', seq = 0, keys = -1, sent = -Infinity
  const send = (message) => { if (!closed && socket?.readyState === 1) socket.send(JSON.stringify(message)) }
  function close(reason, code) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    socket?.close()
    if (options.mode !== 'watch' && options.mode !== 'quick') host.room('')
    if (reason) callbacks.end(reason, code)
  }
  const lost = () => close('Connection lost. Try another fight.')
  const timeout = (ms) => { clearTimeout(timer); timer = setTimeout(lost, ms) }
  function receive({ data }) {
    if (closed) return
    let d
    try { d = JSON.parse(data) } catch { return lost() }
    if (d?.t === 'error') return close((options.mode === 'world' && away[d.code]) || errors[d.code] || 'Could not join. Try again.', d.code)
    if (d?.t === 'leave') return close('Your opponent left.')
    if (options.mode === 'watch') {
      if (d?.t !== 'available' || typeof d.waiting !== 'boolean') return lost()
      if (stage === 'connecting') { stage = 'watch'; timeout(122000) }
      callbacks.available(d.waiting)
      return
    }
    if (d?.t === 'floor' && stage === 'connecting' && options.mode === 'world') {
      if (typeof d.id !== 'string' || !Array.isArray(d.players)) return lost()
      stage = 'floor'
      clearTimeout(timer)
      callbacks.floor({ id: d.id, players: d.players.filter(known) })
    } else if (stage === 'floor' && d?.t !== 'match') hall(d)
    else if (d?.t === 'waiting' && stage === 'connecting') {
      stage = 'waiting'
      timeout(310000)
      const code = roomCode(d.code)
      if (code && options.mode !== 'quick') host.room(code)
      callbacks.wait(code)
    } else if (d?.t === 'match' && ['connecting', 'waiting', 'floor', 'rematch'].includes(stage)) {
      if (![0, 1].includes(d.side) || !Array.isArray(d.players) || d.players.length !== 2 ||
          !d.players.every(p => typeof p?.name === 'string' && p.name.length <= 24 && typeof p.fighter === 'string')) return lost()
      if (d.players.some(p => !options.roster.includes(p.fighter))) return close(errors.version)          // a fighter from a newer build
      stage = 'loading'
      timeout(125000)
      Promise.resolve().then(() => !closed && callbacks.load(d)).then(() => {
        if (!closed) { stage = 'ready'; send({ t: 'ready' }) }
      }).catch(() => close('Could not load both fighters. Try again.'))
    } else if (d?.t === 'start' && stage === 'ready') {
      stream = frameStream()
      seq = 0; keys = -1; sent = -Infinity; stage = 'playing'
      timeout(10000)
      callbacks.start()
    } else if (d?.t === 'frames' && stage === 'playing') {
      if (!stream.add(d)) return lost()
      timeout(10000)
    } else if (d?.t !== 'frames' || !['result', 'rematch'].includes(stage)) lost()
  }
  // The open world. Whoever brings a fighter this build does not have stays unseen.
  const known = p => typeof p?.id === 'string' && typeof p.name === 'string' && p.name.length <= 24 && options.roster.includes(p.fighter) &&
    place(p.at)
  const place = p => Array.isArray(p) && p.length === 5 && p.every(Number.isFinite)
  function hall(d) {
    if (d?.t === 'came') { if (known(d.player)) callbacks.came(d.player) }
    else if (d?.t === 'gone') callbacks.gone(d.id)
    else if (d?.t === 'at') { if (place(d.p) && Number.isFinite(d.s)) callbacks.at(d) }
    else if (d?.t === 'do') { if (Array.isArray(d.k) && Number.isFinite(d.x) && Number.isFinite(d.d)) callbacks.did(d) }
    else if (d?.t === 'ask') callbacks.asked(d.id, Number(d.ms) || 20000)
    else if (d?.t === 'unask') callbacks.unasked(d.id)
    else if (d?.t === 'no') callbacks.refused(d.id, d.late === true ? 'late' : d.version === true ? 'version' : '')
  }
  const floor = message => { if (stage === 'floor') send(message) }
  timeout(18000)
  host.connect().then(({ socket: ws, ticket }) => {
    if (closed) return ws.close()
    socket = ws
    ws.onclose = ws.onerror = lost
    ws.onmessage = receive
    ws.onopen = () => {
      const { mode, fighter, code, at } = options
      send({ t: 'hello', v: 1, ticket, mode, fighter, code, at: at?.(), rules: RULES })
    }
  }).catch(lost)
  return {
    close: () => close(),
    get roams() { return stage === 'floor' },
    say: floor,
    ask: to => floor({ t: 'ask', to }),
    unask: () => floor({ t: 'unask' }),
    yes: to => floor({ t: 'yes', to }),
    no: to => floor({ t: 'no', to }),
    input(value, now = performance.now()) {
      if (stage !== 'playing' || (keys === value && now - sent < 150)) return
      keys = value; sent = now
      send({ t: 'input', seq: seq++, keys })
    },
    read: (dt, step) => stage === 'playing' ? stream.read(dt, step) : 0,
    result() { clearTimeout(timer); stage = 'result' },
    rematch() {
      if (stage !== 'result') return
      stage = 'rematch'
      timeout(90000)
      send({ t: 'rematch' })
    },
  }
}
