// The one list of things that happen in a match. The rules send them; effects, camera, stage, interface and sound listen.
//
//   round {n, final}   fight {}   timeup {by, match}   extra {}      by -1 = a draw, both get the round
//   swingPause {side, frame, next, wait}                   resume a multi-hit swing after this many simulation ticks
//   swing {who, side, move, x, y, level, special, hot}      a limb cuts the air. hot = the version that costs meter
//   hit {x, y, dmg, side, by, kind, dir, combo, counter, punish, level, launch, slam, air, dead, move, hot, armor, opener, scene, last, placed}
//        side = the one who takes it, by = the attacker. kind: light, solid, heavy, crush, lash. counter = into a blow that was on its way, punish = into a missed one. placed = x, y, z are already where it lands
//   block {x, y, side, by, kind, dir, move}   parry {x, y, side, by, move, tech}   miss {x, y, side}   combo {side, hits, dmg}   (hits 0 = over)
//   dash {side, x, dir}   jump {side, x, wall}   land {side, x, heavy, fall}   slam {x, y, power, side}   wall {x, y, side, dir}
//   throw {side, x, y}   charge {side, x, look, time}   shot {side, x, y, look, hot}   burst {x, y, small, look}
//   grow {kit, side, id, x, y}      the button was kept down: the cast goes on as the move `id`
//   super {who, side, x, name}   cinema {id, side, x, face, len}   cinemaEnd {id, side, tech}   tech = torn loose: the scene stops at once   heal {side}   (training)
//   slow {why}   why: super, counter, ko, finish       ko {side, by, fallen, x, y, match, double}
//        fallen = the sides that go down. double = both on the same step, nobody won: fallen [0, 1], side and by -1
//   finish {side}   the loser sways, `side` may choose   finisher {id, side, name}   win {side, perfect}   ui {name}   cue {name, x}   named sounds of a cut scene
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
