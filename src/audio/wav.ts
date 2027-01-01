export function toWav(buffer: AudioBuffer): ArrayBuffer {
  const n = buffer.length,
    ch = buffer.numberOfChannels,
    v = new DataView(new ArrayBuffer(44 + n * ch * 2)),
    s = (p: number, t: string) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))),
    d = [...Array(ch).keys()].map((c) => buffer.getChannelData(c))
  s(0, 'RIFF')
  v.setUint32(4, 36 + n * ch * 2, true)
  s(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, ch, true)
  v.setUint32(24, buffer.sampleRate, true)
  v.setUint32(28, buffer.sampleRate * ch * 2, true)
  v.setUint16(32, ch * 2, true)
  v.setUint16(34, 16, true)
  s(36, 'data')
  v.setUint32(40, n * ch * 2, true)
  let p = 44
  for (let i = 0; i < n; i++)
    for (let c = 0; c < ch; c++) {
      v.setInt16(p, Math.max(-1, Math.min(1, d[c][i])) * 32767, true)
      p += 2
    }
  return v.buffer
}
