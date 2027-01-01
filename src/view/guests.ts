// @ts-nocheck
import { ashAt } from './skills.ts'
import { walk, settle } from './roam.ts'

const SPARE = 2

export function createGuests({ gl, scene, load, dress, light = () => ({}), most }) {
  const live = new Map(),
    spare = [],
    breath = () => new Promise((go) => setTimeout(go, 12))
  let busy = null,
    broken = 0,
    age = 0
  const leave = (h) => {
    settle(h)
    scene.remove(h.body.group)
    if (spare.push(h) > (most > 1 ? SPARE : 0)) spare.shift().body.dispose()
  }
  function free(g) {
    live.delete(g.id)
    if (g.h) leave(g.h)
    g.h = null
  }

  function bring(g) {
    const at = spare.findIndex((h) => h.id === g.kit)
    if (at >= 0) return place(g, spare.splice(at, 1)[0])
    if (busy) return
    const wanted = () => live.get(g.id) === g && !g.h,
      born = age
    busy = (async () => {
      const h = await load(g.kit)
      await feed(h.body.group, wanted)
      try {
        if (wanted()) await dress([h.body], wanted)
      } catch (e) {
        console.warn('guest', e)
      }
      if (wanted()) place(g, h)
      else if (born === age) leave(h)
      else h.body.dispose()
    })()
      .catch((e) => {
        broken++
        g.failed = true
        console.warn('guest', e)
      })
      .finally(() => {
        busy = null
      })
  }
  async function feed(group, wanted) {
    const all = new Set(),
      look = (v) => {
        if (v?.isTexture && !v.isRenderTargetTexture && !v.isDataTexture) all.add(v)
      }
    group.traverse((o) => {
      for (const m of [o.material].flat())
        if (m) {
          Object.values(m).forEach(look)
          for (const u of Object.values(m.uniforms || {})) look(u?.value)
        }
    })
    for (const t of all) {
      if (!wanted()) return
      try {
        gl.initTexture(t)
      } catch {}
      await breath()
    }
  }
  function place(g, h) {
    g.h = h
    h.id ??= g.kit
    h.anim.cut()
    h.body.reset()
    h.body.craft?.reset()
    h.body.group.visible = true
    h.body.mirror?.(false)
    Object.assign(h, { seen: false, face: 0, clock: g.row * 47 + 13, cycle: 0, stateKey: '', roams: null })
    g.shadow.drop()
    scene.add(h.body.group)
  }

  function draw(g, dt, real) {
    const { h, shadow, trace } = g,
      { a, df, f } = shadow
    walk(h, trace.now, f, { a, df: df || real * 60, dt, real, foe: shadow.foe })
    h.body.craft?.ash(ashAt(f, f.pf + (f.f - f.pf) * a), 1)
    h.body.watch?.(null)
    h.body.update(dt, real)
    h.body.light?.(light())
  }

  return {
    live,
    get most() {
      return most
    },
    set most(n) {
      most = n
    },
    update(list, dt, real) {
      const here = new Set(list.map((p) => p.id))
      let room = most
      for (const g of [...live.values()]) {
        if (here.has(g.id) && !g.over) {
          if (room-- > 0) continue
          g.over = true
          if (g.h) g.shadow = g.shadow.ghost()
        }
        if (!g.h || g.shadow.gone) free(g)
        else if (!g.leaves) {
          g.leaves = true
          g.shadow.leap()
        }
      }
      for (const p of list) {
        const g = live.get(p.id)
        if (g && !g.over && g.shadow !== p.shadow) {
          if (g.kit !== p.kit) free(g)
          else {
            if (g.leaves && g.h) p.shadow.drop(Math.max(g.shadow.f.y, 0.01))
            g.leaves = false
            g.shadow = p.shadow
            g.trace = p.trace
          }
        }
        if (live.has(p.id) || live.size >= most || broken > 3) continue
        live.set(p.id, { ...p, row: live.size, h: null })
      }
      for (const g of live.values())
        if (g.h) {
          if (g.leaves) g.shadow.step(real)
          draw(g, dt, real)
        } else if (!g.failed && !busy) bring(g)
    },
    head(g) {
      const h = live.get(g.id)?.h,
        m = g.trace.now
      if (!h) return [m.x, m.y + 2.05, m.z]
      const p = h.body.where('head')
      return [p[0], p[1] + 0.4, p[2]]
    },
    shown: (id) => !!live.get(id)?.h,
    clear() {
      for (const g of [...live.values()]) free(g)
      broken = 0
    },
    drop() {
      age++
      this.clear()
      for (const h of spare.splice(0)) h.body.dispose()
    },
  }
}
