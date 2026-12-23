// The one list of things that happen in a match. The rules send them; effects, camera, stage, interface and sound listen.
//
//   round {n, final}   fight {}   timeup {by, match}   extra {}
//   swing {who, side, move, x, y, level, special}      a limb cuts the air
//   hit {x, y, dmg, side, by, kind, dir, combo, counter, level, launch, slam, air, dead, move, armor, opener, scene, last}
//        side = the one who takes it, by = the attacker. kind: light, solid, heavy, crush, lash
//   block {x, y, side, by, kind, dir}   parry {x, y, side, tech}   miss {x, y, side}   combo {side, hits, dmg}   (hits 0 = over)
//   dash {side, x, dir}   jump {side, x}   land {side, x, heavy, fall}   slam {x, y, power, side}   wall {x, y, side, dir}
//   throw {side, x, y}   charge {side, x, look, time}   shot {side, x, y, look}   burst {x, y, small, look}
//   super {who, side, x, name}   cinema {id, side, x, face, len}   cinemaEnd {id, side}
//   slow {why}   why: super, counter, ko, finish       ko {side, by, x, y, match}
//   finish {side}   finisher {id, side}   win {side, perfect}   ui {name}   cue {name, x}   named sounds of a cut scene
//
// side: 0 left player, 1 right player. x and y are metres in the world.
export function createEvents() {
  const all = new Map(), log = []
  let taping = false, clock = 0
  return {
    on(name, fn) { if (!all.has(name)) all.set(name, new Set()); all.get(name).add(fn); return () => all.get(name).delete(fn) },
    send(name, data = {}) {
      if (taping) log.push({ t: clock, name, data })
      for (const fn of all.get(name) || []) fn(data, name)
      for (const fn of all.get('*') || []) fn(data, name)
    },
    // the trailer keeps a tape: seconds of the finished film
    tape(on) { taping = on; if (on) log.length = 0 }, at(t) { clock = t }, log,
  }
}
