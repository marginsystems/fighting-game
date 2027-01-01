import type { Finisher, ScenePlans } from '../types.ts'

export const CINEMA: ScenePlans = {
  lastlight: {
    len: 214,
    hits: [
      [26, 0.05],
      [38, 0.05],
      [50, 0.05],
      [60, 0.05],
      [69, 0.05],
      [77, 0.05],
      [84, 0.05],
      [90, 0.05],
      [95, 0.05],
      [100, 0.05],
      [104, 0.05],
      [152, 0.45],
    ],
    end: { gap: 1.9, fall: [3.0, 3.6], y: 0.5 },
  },
  steelmill: {
    len: 236,
    hits: [
      [34, 0.12],
      [72, 0.16],
      [110, 0.16],
      [150, 0.16],
      [196, 0.4],
    ],
    end: { gap: 1.7, fall: [2.2, 4.2], y: 0.3 },
  },
  throwSable: {
    len: 74,
    hits: [
      [14, 0.2],
      [38, 0.8],
    ],
    end: { gap: 1.75, fall: [2.0, 2.6], y: 0.35 },
    tech: 9,
  },
  throwMako: { len: 86, hits: [[52, 1]], end: { gap: 1.35, fall: [1.4, 3.0], y: 0.1 }, tech: 9 },
}
export const CINEMA_RECORDED: ScenePlans = {
  lastlight: {
    len: 300,
    hits: [
      [20, 0.1],
      [44, 0.1],
      [58, 0.1],
      [92, 0.1],
      [132, 0.1],
      [230, 0.5],
    ],
    end: { own: -0.73, gap: 0.38, lie: true },
  },
  steelmill: {
    len: 232,
    hits: [
      [26, 0.25],
      [56, 0.15],
      [88, 0.4],
      [140, 0.2],
    ],
    end: { own: -0.27, gap: 2.39, lie: true },
  },
  throwSable: { len: 92, hits: [[67, 1]], end: { own: 0.6, gap: -1.38, lie: true }, tech: 9 },
  throwMako: { len: 96, hits: [[79, 1]], end: { own: 0.03, gap: 1.63, lie: true }, tech: 9 },
}
export const FINISHERS: Record<string, Finisher[]> = {
  sable: [
    { id: 'cuts', name: 'THOUSAND CUTS', keys: ['down', 'down', 'S'] },
    { id: 'gears', name: 'INTO THE GEARS', keys: ['back', 'fwd', 'C'] },
  ],
  mako: [
    { id: 'furnace', name: 'FURNACE', keys: ['down', 'down', 'S'] },
    { id: 'breaker', name: 'BONEBREAKER', keys: ['back', 'fwd', 'C'] },
  ],
  grok: [
    { id: 'horizon', name: 'EVENT HORIZON', keys: ['down', 'down', 'S'] },
    { id: 'furnace', name: 'FURNACE', keys: ['back', 'fwd', 'C'] },
  ],
}
