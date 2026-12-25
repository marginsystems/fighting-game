// Where the flames of the stage burn. Only places and sizes: fire.js draws them, test/stage.test.js counts them.
export const WIDE = 0, TONGUE = 1

/* x, y, z in the furnace's own frame (zero = middle of the closed door, x right, y up, z out to the hall).
   calm, roar: size in the fight and when the fire roars. pace: where in the book it starts. tall: how much it is drawn out upward.
   door: 1 rides on the lower edge of the door. open: 1 burns only while the door is open. shut: 1 only at the seams of the shut door */
const f = (kind, x, y, z, calm, roar, pace, tall = 1, { door = 0, open = 0, shut = 0 } = {}) => ({ kind, x, y, z, calm, roar, pace, tall, door, open, shut })
const FURNACE = [
  // out of the burners in the back wall
  f(TONGUE, -.98, -.10, -1.62, 1.0, 1.4, .10), f(TONGUE, -.02, .12, -2.05, 1.05, 1.5, .47), f(TONGUE, .96, -.08, -2.10, 1.0, 1.4, .81),
  // over the bath of steel. The two in front sink when it roars: Mako's finisher looks out through the middle
  f(WIDE, .20, -1.10, -1.85, 1.35, 1.60, .37, 1.15), f(WIDE, -.80, -1.10, -1.50, 1.20, 1.45, .02, 1.15), f(WIDE, 1.00, -1.10, -1.65, 1.15, 1.40, .68, 1.2), f(WIDE, -.35, -1.10, -1.05, .80, .26, .21, 1.1), f(WIDE, .62, -1.10, -1.00, .72, .24, .88, 1.1),
  // at both sides of the mouth and along the sill, only when it roars
  f(WIDE, -1.00, -1.08, -.42, 0, .95, .55, 1.35, { open: 1 }), f(WIDE, 1.02, -1.08, -.40, 0, .90, .15, 1.4, { open: 1 }), f(WIDE, -.45, -1.06, .02, 0, .38, .73, .9, { open: 1 }), f(WIDE, .30, -1.06, .04, 0, .34, .31, .9, { open: 1 }), f(WIDE, .92, -1.06, .02, 0, .42, .95, 1, { open: 1 }),
  // out under the door, up its face
  f(WIDE, -.62, -1.06, .43, 0, .66, .44, 1.2, { door: 1, open: 1 }), f(WIDE, .12, -1.06, .44, 0, .80, .09, 1.2, { door: 1, open: 1 }), f(WIDE, .80, -1.06, .43, 0, .60, .63, 1.2, { door: 1, open: 1 }),
  // through the seams of the shut door: at its sides, over it, under it
  f(TONGUE, -1.23, -.85, .42, 0, 1.0, .12, .9, { shut: 1 }), f(TONGUE, -1.25, .05, .42, 0, .80, .58, .9, { shut: 1 }), f(TONGUE, 1.24, -.62, .42, 0, .95, .83, .9, { shut: 1 }), f(TONGUE, 1.25, .30, .42, 0, .75, .27, .9, { shut: 1 }),
  f(WIDE, -.60, 1.12, .34, 0, .50, .40, .9, { shut: 1 }), f(WIDE, .35, 1.14, .34, 0, .58, .77, .9, { shut: 1 }), f(WIDE, -.74, -1.07, .43, 0, .36, .93, .8, { shut: 1 }), f(WIDE, -.05, -1.07, .44, 0, .30, .33, .8, { shut: 1 }), f(WIDE, .66, -1.07, .43, 0, .40, .66, .8, { shut: 1 }),
]
// gas that burns off at the rims of the moulds, high beside the pour, low where the steel already sets: which mould, x and z from its middle, size, pace
const MOULDS = [[2, -.40, .34, .62, .05], [2, .42, .30, .56, .42], [2, .44, -.30, .70, .71], [2, -.42, -.32, .66, .25], [1, .28, .36, .46, .15], [1, -.34, .10, .38, .60], [3, -.30, .34, .40, .85], [3, .26, -.05, .33, .35]]

// at the mouths of the heating furnaces behind the fight: out of the open ones up their doors, thin ones from the crack under the third. Which furnace, x from its middle, height over the sill, size, pace
const PITS = [[1, -.50, .52, .66, .08], [1, .08, .56, .80, .52], [1, .56, .52, .58, .81], [3, -.48, .54, .74, .33], [3, .14, .56, .60, .67], [3, .56, .52, .70, .02], [2, -.38, .02, .20, .45], [2, .44, .02, .24, .90]]

// in the fire barrel in front of the gears: one wide fire that fills it, two tongues out of its middle, all with their foot under its rim (barrel in layout.json). x and z from its middle, size, pace
const COALS = [[WIDE, -.02, .03, .36, .17], [TONGUE, .08, -.04, .80, .62], [TONGUE, -.10, -.06, .62, .31]]

// all flames with their foot in the hall (at). L: layout.json
export function flames(L) {
  const F = L.furnace, M = L.moulds, G = L.pits, a = F.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return [
    ...FURNACE.map((q) => ({ ...q, at: [F.at[0] + q.x * c + q.z * s, F.at[1] + q.y, F.at[2] - q.x * s + q.z * c] })),
    ...MOULDS.map(([i, x, z, size, pace]) => ({ ...f(TONGUE, 0, 0, 0, size, size, pace), at: [M.x[i] + x, M.y + .09, M.z + z] })),
    ...PITS.map(([i, x, y, size, pace]) => ({ ...f(WIDE, 0, 0, 0, size, size, pace, 1.1), at: [G.x[i] + x, L.low + G.mouth[1] + y, G.z - .16] })),
    ...COALS.map(([kind, x, z, size, pace]) => ({ ...f(kind, 0, 0, 0, size, size, pace), at: [L.barrel.at[0] + x, L.low + L.barrel.fire, L.barrel.at[1] + z] })),
  ]
}
