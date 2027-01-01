// @ts-nocheck
export function createEvents() {
  const all = new Map(),
    log = []
  let taping = false,
    clock = 0
  return {
    on(name, fn) {
      if (!all.has(name)) all.set(name, new Set())
      all.get(name).add(fn)
      return () => all.get(name).delete(fn)
    },
    send(name, data = {}) {
      if (taping) log.push({ t: clock, name, data })
      for (const fn of all.get(name) || []) fn(data, name)
      for (const fn of all.get('*') || []) fn(data, name)
    },
    tape(on) {
      taping = on
      if (on) log.length = 0
    },
    at(t) {
      clock = t
    },
    log,
  }
}
