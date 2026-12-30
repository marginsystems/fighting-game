"""All lamps of the foundry. Layers: 'cool' = moon and work lamps, 'hot' = moulds and grates, 'pour' and 'furnace' = heat that also shines live on the fighters in the game,
'key' = the two live lamps of the fight, the key light and the beam from behind; only their bounce is baked."""
import math
import kit as K
L = K.LAYOUT


def build(S):
    p, f = L['pour'], L['furnace']; lip, hit = p['lip'], p['hit']; c = p['colour']
    for i, t in enumerate((.12, .4, .68, .92)): S.lamp(f'pour_{i}', 'point', [lip[k] + (hit[k] - lip[k]) * t for k in range(3)], c, p['watts'] / 4, 'pour', size=.12)
    for i, (x, h) in enumerate(zip(L['moulds']['x'], L['moulds']['heat'])): S.lamp(f'mould_{i}', 'area', (x, L['moulds']['y'] + .1, L['moulds']['z']), (1, .40 + .30 * h, .12 + .24 * h), 1350 * h ** 1.5, 'hot', aim_=(x, 5, L['moulds']['z']), wide=(.8, .8))
    a = math.radians(f['yaw']); n = (math.sin(a), 0, math.cos(a)); q = f['at']; S.lamp('furnace', 'area', (q[0] + n[0] * .15, q[1], q[2] + n[2] * .15), f['colour'], f['watts'] * .5, 'furnace', aim_=(q[0] + n[0] * 5, q[1] - 1.2, q[2] + n[2] * 5), wide=(f['door'][0] * .9, f['door'][1] * .9))
    for i, l in enumerate(L['lamps']): x, y, z = l['at']; S.lamp(f'lamp_{i}', 'spot', (x, y - .05, z), L['lampColour'], 820, 'cool', size=.06, aim_=(x, 0, z), angle=122, blend=.45)
    # moonlight through the broken roof and the tall windows of the back wall
    for i, s in enumerate(L['shafts']): S.lamp(f'moon_{i}', 'spot', s['top'], (.86, .93, 1.0), 8200, 'cool', size=.22, aim_=s['foot'], angle=2 * math.degrees(math.atan(s['wide'] * .62 / math.dist(s['top'], s['foot']))), blend=.35)
    S.lamp('moon', 'area', (0, 11.5, -6), (.84, .92, 1.0), 420, 'cool', aim_=(0, 0, -5), wide=(24, 22))
    S.lamp('windows', 'area', (0, 5.2, L['hall']['back'] + .5), (.80, .90, 1.0), 800, 'cool', aim_=(0, 3.0, 0), wide=(26, 5))
    # high bay lamps out of sight above the machines: the reason why the background can be read
    for i, (x, z, w) in enumerate(((-5.2, -7.0, 720), (.2, -8.4, 520), (4.6, -6.6, 720), (-9.5, -10.5, 760), (9.8, -10.5, 760), (0, -14.5, 900), (-6.0, 9.0, 620), (0, 9.4, 620), (6.0, 9.0, 620))): S.lamp(f'bay_{i}', 'spot', (x, 7.9, z), (1, .93, .84), w * (.32 if z > 0 else .20), 'cool', size=.16, aim_=(x * .96, 0, z + (3 if z > 0 else -.8)), angle=108, blend=.7)
    # film light on the machines: large soft windows high in the side walls, stronger on the left, so that round things stay round. The third is wide and soft and reaches into every corner behind the fight, above the heads of the fighters
    for i, (x, y, z, w, to, sp) in enumerate(((-12.6, 6.6, -2.6, 400, (-2.0, 1.8, -8.2), 62), (12.6, 7.0, -2.2, 140, (3.0, 1.8, -8.2), 62), (0, 8.7, 1.8, 80, (0, 1.2, -8.6), 74))): S.lamp(f'side_{i}', 'area', (x, y, z), (.97, .985, 1.0), w, 'cool', aim_=to, wide=(12, 2.6) if i == 2 else (6, 3.2), angle=sp)
    S.lamp('fill', 'area', (-1.0, 5.2, 10.5), (.98, .99, 1.0), 170, 'cool', aim_=(0, 1, 0), wide=(9, 3.5))          # soft front light, so that no shadow side of a fighter goes black
    S.lamp('key', 'area', (-4.6, 7.2, 6.2), (1.0, .94, .86), 1450, 'key', aim_=(0, .8, -.6), wide=(.8, .8))
    S.lamp('back', 'spot', (-5.5, 8.4, -6.6), (.88, .94, 1.0), 11000, 'key', size=.1, aim_=(0, 0, 0), angle=44, blend=.5)
