const str = (s: string) => [...s].map((c) => c.charCodeAt(0))

export function toCaf(raw: ArrayBuffer): ArrayBuffer {
  const b = new Uint8Array(raw),
    packets: Uint8Array[] = []
  const codec: { head?: Uint8Array } = {}
  const id = (p: number) => {
    let n = 1,
      m = 128
    while (n < 5 && !(b[p] & m)) {
      n++
      m >>= 1
    }
    let v = 0
    for (let i = 0; i < n; i++) v = v * 256 + b[p + i]
    return [v, n]
  }
  const size = (p: number) => {
    let n = 1,
      m = 128
    while (n < 9 && !(b[p] & m)) {
      n++
      m >>= 1
    }
    let v = b[p] & (m - 1),
      open = v === m - 1
    for (let i = 1; i < n; i++) {
      v = v * 256 + b[p + i]
      open &&= b[p + i] === 255
    }
    return [open ? Infinity : v, n]
  }
  const walk = (p: number, end: number) => {
    while (p < end) {
      const [k, a] = id(p),
        [len, c] = size(p + a),
        at = p + a + c,
        stop = Math.min(end, at + len)
      if ([0x18538067, 0x1654ae6b, 0xae, 0x1f43b675, 0xa0].includes(k)) walk(at, stop)
      else if (k === 0x63a2) codec.head = b.subarray(at, stop)
      else if (k === 0xa3 || k === 0xa1) {
        const [, n] = size(at)
        packets.push(b.subarray(at + n + 3, stop))
      }
      p = stop
    }
  }
  walk(0, b.length)
  const { head } = codec
  if (!head || !packets.length) throw new Error('no Opus in this file')
  const channels = head[9],
    skip = head[10] + head[11] * 256,
    frame = 960,
    lens: number[] = []
  for (const p of packets) {
    const n = p.length
    let k = 4
    while (k > 0 && n < 2 ** (7 * k)) k--
    for (; k > 0; k--) lens.push(((n >> (7 * k)) & 127) | 128)
    lens.push(n & 127)
  }
  const data = packets.reduce((n, p) => n + p.length, 0),
    out = new Uint8Array(8 + 12 + 32 + 12 + 24 + lens.length + 12 + 4 + data),
    v = new DataView(out.buffer)
  let p = 0
  const text = (s: string) => {
      out.set(str(s), p)
      p += 4
    },
    u16 = (x: number) => {
      v.setUint16(p, x)
      p += 2
    },
    u32 = (x: number) => {
      v.setUint32(p, x)
      p += 4
    },
    long = (x: number) => {
      v.setBigInt64(p, BigInt(x))
      p += 8
    }
  text('caff')
  u16(1)
  u16(0)
  text('desc')
  long(32)
  v.setFloat64(p, 48000)
  p += 8
  text('opus')
  u32(0)
  u32(0)
  u32(frame)
  u32(channels)
  u32(0)
  text('pakt')
  long(24 + lens.length)
  long(packets.length)
  long(packets.length * frame - skip)
  u32(skip)
  u32(0)
  out.set(lens, p)
  p += lens.length
  text('data')
  long(4 + data)
  u32(0)
  for (const x of packets) {
    out.set(x, p)
    p += x.length
  }
  return out.buffer
}
