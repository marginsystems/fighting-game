"""Step 4. Pictures for the eyes (grey iris, veined white) and the mouth (gums, tongue, worn teeth, one of steel)."""
from head import skull          # the numbers below count from the head's first place, as in hairmap.py
from kit import *


def eyes(size=1024):
    p = load('part_eyes'); S = Sheet(p['v'], p['tri'], p['uv'], p['n'], size); y, x = np.mgrid[0:size, 0:size].astype(F); x, y = (x + .5) / size - .5, .5 - (y + .5) / size; r = np.hypot(x, y) / .49; a = r * 118; th = np.arctan2(y, x)     # a: degrees away from the middle of the pupil
    IRIS = 21.5; k = a / IRIS; ring_ = np.stack([np.cos(th), np.sin(th)], -1)
    # the iris: two layers of threads from the pupil outward, a frill around the pupil, little pits, a dark rim
    thread = lambda f, l, seed: noise(np.concatenate([ring_ * f, (k * l)[..., None]], -1).reshape(-1, 3), 1., 3, seed=seed).reshape(size, size); deep, fine = thread(7., 1.1, 11), np.abs(thread(19., 1.6, 12)); frill = .40 + .035 * thread(6., .1, 13); pits = cells(np.concatenate([ring_ * k[..., None] * 3.2, k[..., None] * 0], -1).reshape(-1, 3), 1., 14)[:, 0].reshape(size, size)
    lit = (.44 + .55 * deep + .62 * (.42 - fine)).clip(.05, 1.25) * (1 - .45 * (1 - smooth(.08, .30, pits)) * (k > .45)); c = (np.array([.150, .185, .205]) + (np.array([.50, .57, .60]) - np.array([.150, .185, .205])) * lit[..., None]); c = c * (1 + .35 * np.exp(-((k - frill) / .035) ** 2) - .30 * np.exp(-((k - frill + .07) / .035) ** 2))[..., None]
    q = np.stack([x * .12, y * .12, x * 0], -1).reshape(-1, 3); n1 = noise(q, .012, 4, seed=1).reshape(size, size); inside = smooth(IRIS + .8, IRIS - .8, a)[..., None]
    iris = c; rays = noise(np.stack([np.cos(th) * 5, np.sin(th) * 5, r * 1.2], -1).reshape(-1, 3), 1 / 6., 3, seed=2).reshape(size, size); iris = iris * (1 + .18 * rays[..., None]); ring = smooth(IRIS * .74, IRIS * .98, a)[..., None]; iris = iris * (1 - .78 * ring) ; amber = np.exp(-((a - 9.5) / 2.6) ** 2)[..., None]; iris = iris * (1 - .5 * amber) + np.array([.42, .27, .12]) * .5 * amber * (1 + .6 * rays[..., None]); pupil = smooth(7.4, 6.4, a + .25 * rays)[..., None]; iris = iris * (1 - pupil) + .012 * pupil
    white = np.array([.74, .69, .64]) * (1 + .06 * n1[..., None]); t = np.abs(noise(q + .004 * np.stack([n1.ravel()] * 3, 1), .0105, 4, seed=5)).reshape(size, size); t2 = np.abs(noise(q, .0048, 3, seed=6)).reshape(size, size); red = ((1 - smooth(.0, .055, t)) * .75 + (1 - smooth(.0, .05, t2)) * .35) * smooth(26, 48, a) * (.55 + .8 * np.abs(np.cos(th))); white = white * (1 - red[..., None] * .62) + np.array([.55, .13, .10]) * red[..., None] * .62
    white = white * (1 - .30 * smooth(38, 72, a)[..., None]) + np.array([.52, .25, .20]) * .30 * smooth(38, 72, a)[..., None]; lid = smooth(.10, .34, y) * .55 + smooth(-.16, -.34, y) * .30; col = white * (1 - inside) + iris * inside; col = col * (1 - lid * .75)[..., None]; col = np.where(np.abs(a - IRIS)[..., None] < 1.6, col * (.62 + .38 * np.abs(a - IRIS)[..., None] / 1.6), col)
    texture('eyes_colour', (col.clip(0, 1) * 255).astype(np.uint8)); texture('eyes_orm', np.stack([(1 - lid * .7) * 255, np.where(a < IRIS + 2, 10, 38), a * 0], -1).astype(np.uint8))
    hgt = (.00012 * n1 * smooth(24, 34, a)).astype(F)[S.mask]; texture('eyes_normal', S.normal(S.bend(hgt)))


def mouth(size=1024):
    p = load('part_teeth'); v = p['v']; S = Sheet(v, p['tri'], p['uv'], p['n'], size); P, uv = skull(S.P).astype(F), S.read(p['uv']); steel = (uv[:, 0] >= .5) & (uv[:, 1] >= .5); teeth, gums, bag = steel | ((uv[:, 0] < .5) & (uv[:, 1] < .5)), (uv[:, 0] >= .5) & (uv[:, 1] < .5), (uv[:, 0] < .5) & (uv[:, 1] >= .5); n1, n2 = noise(P, .006, 4, seed=1), noise(P, .0018, 3, seed=2); y = P[:, 1]; bite = 1.7112
    c = np.zeros((len(P), 3), F); up = y > bite; edge = np.abs(y - bite); t = smooth(.0025, .0120, edge); tooth = np.array([.85, .785, .675]) * (1 - .10 * n1[:, None]); tooth = tooth + (np.array([.64, .50, .33]) - tooth) * (t * .50 + .26 * smooth(.1, .5, n1))[:, None]; tooth = tooth * (1 - .45 * smooth(.0085, .0140, edge))[:, None]; tooth += .04 * (1 - smooth(0, .003, edge))[:, None]
    gum = np.array([.64, .31, .29]) * (1 + .25 * n1[:, None] + .10 * n2[:, None]); c[teeth] = tooth[teeth]; c[gums] = gum[gums]; c[bag] = (np.array([.50, .19, .18]) * (1 + .3 * n1[:, None]))[bag]
    depth = smooth(.150, .172, P[:, 0]); c[~steel] *= (.55 + .45 * depth[~steel])[:, None]; c[steel] = np.array([.62, .60, .57]) * (.8 + .3 * n1[steel, None])
    sky_ = S.read(sky(v, p['n'], v, p['tri'], 100, 700, .03)[:, None])[:, 0]; rough = np.where(teeth, .16 + .10 * n1, .22 + .10 * n1); rough = np.where(steel, .28 + .12 * n1, rough); texture('teeth_colour', S.colour(c.clip(0, 1), linear=False)); texture('teeth_orm', S.colour(np.stack([np.where(teeth, sky_.clip(.75, 1) * (.22 + .78 * depth), np.where(gums, sky_.clip(.45, 1) * (.15 + .75 * depth), sky_ * (.15 + .85 * depth))).clip(.04, 1), rough.clip(.08, .6), steel * 1.], 1), linear=False)); texture('teeth_normal', S.normal(S.bend(np.where(gums, .00030 * n1 + .00012 * n2, np.where(teeth, .00008 * n1, .0003 * n1)).astype(F))))


if __name__ == '__main__': eyes(); mouth(); say('eyes and mouth')
