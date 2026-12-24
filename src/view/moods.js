// What the faces show while the rules run: calm and watchful at rest, a shout with a heavy blow, tired when much is lost, empty after the last one. Cut scenes set moods of their own.
const LOUD = { heavy: 1, crush: 1 }

export class Moods {
  constructor(cast) { this.cast = cast; this.clear() }
  act(i) { const a = this.cast[i].body.act; return a?.stay ? a : null }
  clear() { this.out = [false, false]; this.wake = [0, 0] }
  listen(events) {
    events.on('swing', (e) => { const a = this.act(e.side); if (!a) return; if (e.special || LOUD[e.level]) a.react('shout', .92, .42); else a.react('effort', .9, .24) })
    events.on('hit', (e) => { if (e.scene && e.by !== undefined) this.act(e.by)?.react('shout', e.last ? 1 : .8, e.last ? .5 : .26) })
    // a super begins with closed eyes; then they snap open
    events.on('super', (e) => { const a = this.act(e.side); if (a) { a.flash = null; a.set('shut'); this.wake[e.side] = .30 } })
    events.on('throw', (e) => { this.act(e.side)?.react('effort', 1, .5); this.act(1 - e.side)?.react('fear', .9, .5) })
    events.on('parry', (e) => this.act(e.side)?.react('shout', .6, .3))
    events.on('block', (e) => this.act(e.side)?.flinch(.35))
  }
  // m: the match, over: what a scene puts in place of the fight, real: true seconds
  update(m, over, real) {
    for (let i = 0; i < 2; i++) {
      const a = this.act(i), f = m.f[i]; if (!a) continue; if (this.wake[i] > 0 && (this.wake[i] -= real) <= 0 && a.mood === 'shut') a.set('rage')
      if (over[i]) continue; const s = f.state, left = f.hp / (f.max || 1), gone = f.hp <= 0 || s === 'daze'
      if (gone !== this.out[i] || (a.mood === 'rage' && this.wake[i] <= 0 && s !== 'attack') || (gone && a.mood !== 'ko')) { this.out[i] = gone; if (gone) a.set('ko', s === 'daze' ? .72 : 1); else a.set('neutral') }
      if (s === 'float' || s === 'wall' || s === 'hit') a.stay('pain', .8); else if (s === 'down') a.stay('pain', .5); else if (s === 'guard' || s === 'rise' || s === 'attack') a.stay('effort', .75); else if (left < .32) a.stay('weary', 1); else a.stay('focus', 1)
    }
  }
}
