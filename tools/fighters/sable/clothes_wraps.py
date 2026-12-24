"""Bandages round the forearms: strips laid in real spirals, one turn over the other, edges folded in."""
import numpy as np
import common as C
from clothes_base import unit, TAU


def spiral(L, s0, s1, turns, width, t=.0019, base=.0010, start=0., hand=1, cols=20, lanes=2, seed=0):
    """One strip from s0 to s1 along a Limb. The first turn is a closed ring that lies on the skin and hides its own beginning under the second, then every turn lies on the one before. Returns the grid of places, cloth metres and the angle run"""
    rng = np.random.default_rng(seed); n = int(round(turns * cols)); a = np.linspace(0, turns * TAU, n + 1); pitch = (s1 - s0) / (turns - 1.2); knots = np.arange(int(turns) + 3) * TAU; half = np.arange(int(turns) * 2 + 4) * TAU / 2; drift = np.interp(a, knots, rng.normal(0, pitch * .15, len(knots))); free = np.clip(a / TAU - 1.2, 0, None); on = np.clip((a / TAU - .92) / .16, 0, 1); on = on * on * (3 - 2 * on); drift = drift * np.clip(free, 0, 1); tilt = np.interp(a, half, rng.normal(0, .0028, len(half))) * np.clip(free, 0, 1); w = width * (1 + np.interp(a, knots, rng.normal(0, .09, len(knots)))); mid = s0 + pitch * free + drift; w = np.where(a < TAU * 1.2, w + (width - w) * np.clip((1.2 - a / TAU) * 5, 0, 1), w)
    q = np.linspace(-.5, .5, lanes + 1)[:, None]; s = mid[None] + q * w[None] + q * 2 * tilt[None]; flat = .0026 + .0012 * on - (q > .49) * .0006; laid = base + t * (1.0 + (.5 - q) * 1.5) - (np.abs(q) > .49) * t * .25; k = np.clip(free * 1.6, 0, 1); out = flat * (1 - k) + laid * k; ease = np.arange(n + 1)[::-1] / 3.; out = out * np.clip(ease, .35, 1); P = L.place(s, np.broadcast_to(start + hand * a, s.shape), np.broadcast_to(out, s.shape)); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[lanes // 2], axis=0), axis=1))]; return P, np.stack([np.broadcast_to(u, s.shape), np.broadcast_to(q * w[None], s.shape)], -1), a


def strips(L, name, *a, cols=20, **k):
    """The spiral cut into one patch per turn. The edge that shows has a lip folded in, so that no layer ends like paper; the other edge always lies under the next turn. x: across 0..1, along 0..1, turn number, metres along the whole strip"""
    P, M, ang = spiral(L, *a, cols=cols, **k); lanes = P.shape[0] - 1; n = P.shape[1] - 1; out = []; axis = lambda p: L.a + L.d * ((p - L.a) @ L.d)[..., None]
    def lip(e, d): p = P[e:e + 1]; o = unit(p - axis(p)); return [(p - o * .0009 + L.d * d * .0006, M[e:e + 1] + [0, d * .0012]), (p - o * .0046 - L.d * d * .0006, M[e:e + 1] + [0, d * .0040])]
    a_ = lip(0, -1); P = np.concatenate([a_[1][0], a_[0][0], P]); M = np.concatenate([a_[1][1], a_[0][1], M]); lane = np.r_[-.12, -.03, np.linspace(0, 1, lanes + 1)]; g = C.grid_faces(P.shape[0], n + 1); N = C.normals(P.reshape(-1, 3), g); o = unit(P - axis(P)).reshape(-1, 3); flip = (N * o).sum(1).mean() < 0; N = (-N if flip else N).reshape(P.shape)
    for i in range(0, n, cols):
        j = min(i + cols, n); p, m = P[:, i:j + 1], M[:, i:j + 1]; f = C.grid_faces(*p.shape[:2]); f = f[:, ::-1] if flip else f; k_ = p.shape[1]; x = np.stack([np.repeat(lane, k_), np.tile((np.arange(k_) + i) / n, len(lane)), np.tile((np.arange(k_) + i) / cols, len(lane)), m[..., 0].reshape(-1)], 1); mm = m.reshape(-1, 2) - [m[..., 0].min(), 0]; e1 = p[len(lane) // 2, 1] - p[len(lane) // 2, 0]; e2 = p[-1, 0] - p[2, 0]; mm = mm * [1, 1] if np.cross(e1, e2) @ o.reshape(P.shape)[3, i] < 0 else mm * [-1, 1]; out.append((f'{name}{i // cols}', p.reshape(-1, 3), f, mm, x, N[:, i:j + 1].reshape(-1, 3)))
    return out
