import type { View } from './fighter.ts'
const at = new URL(location.href)
at.searchParams.set('who', 'mako')
history.replaceState(null, '', at)
const { views } = await import('./fighter.ts')

const LOOK: Record<string, View> = {
  face: ['head', [0.02, 0.065, 0], [0.92, 0.02, 0.55], 20],
  front: ['head', [0.02, 0.065, 0], [1.08, 0.02, 0.1], 20],
  profile: ['head', [0.02, 0.065, 0], [0.1, 0.02, 1.08], 20],
  nape: ['head', [-0.02, 0.03, 0], [-0.95, 0.16, 0.5], 22],
  eyes: ['head', [0.06, 0.085, 0], [0.44, 0.02, 0.16], 16],
  one: [null, [0, 1, 0], [4.4, 1.25, 3.5], 26],
  two: [null, [0, 1, 0], [0, 1.2, 5.6], 26],
  three: [null, [0, 1, 0], [-4.4, 1.35, 3.5], 26],
  four: [null, [0, 1, 0], [0, 1.2, -5.6], 26],
  chest: ['chest', [0, 0.14, 0], [1.35, 0.15, 0.85], 24],
  back: ['chest', [0, 0.1, 0], [-1.6, 0.25, 0.9], 24],
  belt: ['waist', [0, 0, 0], [1.35, 0.1, 0.75], 24],
  handR: ['handR', [0, -0.06, 0], [0.35, 0.12, 0.75], 20],
  handL: ['handL', [0, -0.06, 0], [0.75, 0.2, 0.3], 20],
  foreR: ['foreR', [0, -0.12, 0], [0.35, 0.2, 0.95], 22],
  foreL: ['foreL', [0, -0.12, 0], [0.6, 0.3, -0.7], 22],
  boots: ['footR', [0.08, 0.02, -0.1], [1.25, 0.4, 1.25], 24],
}
const FIGHT: [string, number][] = [
  ['A', 8],
  ['B', 11],
  ['C', 20],
  ['dC', 16],
  ['jB', 12],
  ['S', 18],
  ['T', 20],
  ['G', 10],
  ['hitHigh', 6],
  ['down', 30],
]
Object.assign(window, {
  look(name: string, clip = 'idle', frame = 0, settle = 2) {
    views.pose(clip, frame, settle)
    views.shot(LOOK[name])
    return name
  },
  fight(i: number, from = 'body') {
    views.pose(...FIGHT[i], 3)
    views.shot(from)
    return FIGHT[i].join(' ')
  },
})
