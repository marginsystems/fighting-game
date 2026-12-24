// Mako under film light: the page of the fighter code (dev/fighter.js) with the looks he has to hold up in. Same address options.
// For the picture tool: look('face'), look('handR', 'crouch'), fight(3) ... for example
//   node tools/shoot.mjs shots/mako.jpg --url 'dev/mako.html?still' --size 900x900 --cols 3 --js "look('face')" --js "look('back')" --js "fight(0)"
const at = new URL(location.href); at.searchParams.set('who', 'mako'); history.replaceState(null, '', at)
await import('./fighter.js')

const LOOK = {   // a bone (or null for the floor under him), a place beside it, where the camera stands from there, field of view
  face: ['head', [.02, .065, 0], [.92, .02, .55], 20], front: ['head', [.02, .065, 0], [1.08, .02, .10], 20], profile: ['head', [.02, .065, 0], [.10, .02, 1.08], 20], nape: ['head', [-.02, .03, 0], [-.95, .16, .50], 22], eyes: ['head', [.06, .085, 0], [.44, .02, .16], 16],
  one: [null, [0, 1, 0], [4.4, 1.25, 3.5], 26], two: [null, [0, 1, 0], [0, 1.2, 5.6], 26], three: [null, [0, 1, 0], [-4.4, 1.35, 3.5], 26], four: [null, [0, 1, 0], [0, 1.2, -5.6], 26],
  chest: ['chest', [0, .14, 0], [1.35, .15, .85], 24], back: ['chest', [0, .10, 0], [-1.6, .25, .9], 24], belt: ['waist', [0, 0, 0], [1.35, .10, .75], 24],
  handR: ['handR', [0, -.06, 0], [.35, .12, .75], 20], handL: ['handL', [0, -.06, 0], [.75, .20, .30], 20], foreR: ['foreR', [0, -.12, 0], [.35, .20, .95], 22], foreL: ['foreL', [0, -.12, 0], [.60, .30, -.70], 22], boots: ['footR', [.08, .02, -.1], [1.25, .40, 1.25], 24],
}
const FIGHT = [['A', 8], ['B', 11], ['C', 20], ['dC', 16], ['jB', 12], ['S', 18], ['T', 20], ['G', 10], ['hitHigh', 6], ['down', 30]]
Object.assign(window, {
  look(name, clip = 'idle', frame = 0, settle = 2) { pose(clip, frame, settle); shot(LOOK[name]); return name },
  fight(i, from = 'body') { pose(...FIGHT[i], 3); shot(from); return FIGHT[i].join(' ') },
})
