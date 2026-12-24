"""Small hard parts: studs, buckles, clasps and throwing blades, and how their steel looks."""
import numpy as np
import common as C
from clothes_base import unit

lin = lambda r, g, b: C.linear(np.array([r, g, b]) / 255.)


def frame(n, up=(0, 1, 0)):
    n = unit(np.array(n, float)); u = np.array(up, float); u = unit(u - n * (u @ n)); return np.cross(u, n), u, n


def lathe(profile, seg=12):
    """turns (radius, height) round the third axis. Returns v, f, uv in metres (flat disc)"""
    p = np.array(profile, float); a = np.arange(seg + 1) / seg * 2 * np.pi; v = np.stack([p[:, 0:1] * np.cos(a), p[:, 0:1] * np.sin(a), np.broadcast_to(p[:, 1:2], (len(p), seg + 1))], -1); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); uv = np.stack([l[:, None] * np.cos(a), l[:, None] * np.sin(a)], -1); f = C.grid_faces(len(p), seg + 1); return v.reshape(-1, 3), f, uv.reshape(-1, 2)


def put(v, f, at, x, y, z):
    w = np.array(at) + v[:, :1] * x + v[:, 1:2] * y + v[:, 2:3] * z; n = C.normals(w, f); return w, f


def stud(at, n, r=.006):
    v, f, uv = lathe([(0, r * .42), (r * .55, r * .38), (r * .85, r * .22), (r, 0), (r * .98, -r * .3)], 10); x, y, z = frame(n); w, f = put(v, f, at, x, y, z); nn = C.normals(w, f); f = f if (nn[:11] @ z).mean() > 0 else f[:, ::-1]; return w, f, uv


def steel(q, up=(0, 1, 0), seed=5):
    """scratched steel, partly dull, partly rubbed bright, stained in the corners: colour and roughness for every texture point"""
    a = np.abs(np.array(up, float)); k = 1 - a * .86; n = q.noise(.012, seed, 4); s = np.clip(1 - np.abs(q.noise(.0028, seed + 1, 2, squash=k)) * 6, 0, 1) * np.clip(q.noise(.016, seed + 2, 2) * 1.6 + .2, 0, 1); hair = q.noise(.0009, seed + 4, 2, squash=k); c = np.clip(n * .7 + .40, 0, 1); col = lin(158, 163, 168) * (1 - c * .42)[:, None] + (s * .10 + hair * .03)[:, None]; stain = np.clip(q.noise(.02, seed + 3, 4) * 1.5 - .3, 0, 1) + (1 - q.ao) * .8; col = col * (1 - np.clip(stain, 0, 1) * .60)[:, None]; return np.clip(col, .01, 1), np.clip(.30 + n * .20 + s * .14 + hair * .06 + np.clip(stain, 0, 1) * .22, .14, .85)


def ring(rows, cap=True):
    """skin over a row of closed outlines (rows, points, 3). Returns v, f and uv metres (round, along)"""
    r, k = rows.shape[:2]; R = np.concatenate([rows, rows[:, :1]], 1); v = R.reshape(-1, 3); f = C.grid_faces(r, k + 1); u = np.cumsum(np.linalg.norm(np.diff(R, axis=1, prepend=R[:, :1]), axis=-1), 1); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R.mean(1), axis=0), axis=1))]; return v, f, np.stack([u - u[:, -1:] / 2, np.broadcast_to(l[:, None], u.shape)], -1).reshape(-1, 2)


def knife(length=.128, blade=.080, wide=.0088, thick=.0020):
    """A flat throwing blade that lies in the xy plane, point down, middle at 0, front at +z: two ground bevels with a ridge, a waist, a grip with a hole. Front and edges only, its back is never seen. Returns list of (v, f, uv, kind)"""
    y = np.r_[0, .004, .012, .024, .038, .052, .064, .0735, .080, .086, .093, .102, .111] ; w = np.r_[.0003, .0022, .0048, .0074, wide, .0086, .0074, .0056, .0043, .0046, .0050, .0050, .0052]; t = thick * np.r_[.25, .5, .8, 1, 1.1, 1.15, 1.15, 1.15, 1.2, 1.2, 1.2, 1.2, 1.2]; flat = np.r_[0, 0, 0, 0, 0, 0, .1, .4, .75, .85, .85, .85, .85]; rows = []
    for a, b, c, e in zip(y, w, t, flat): rows.append([(-b, a, -c), (-b, a, -c * .25 + c * .9 * e), (-b * (.04 + .74 * e), a, c), (b * (.04 + .74 * e), a, c), (b, a, -c * .25 + c * .9 * e), (b, a, -c)])
    P = np.array(rows, float); P[..., 1] -= length / 2; v = P.reshape(-1, 3); f = C.grid_faces(len(y), 6); x = np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1); uv = np.stack([x - x[:, 2:4].mean(1, keepdims=True), P[..., 1]], -1).reshape(-1, 2); n = C.normals(v, f); f = f if n[2 * 6 + 2, 2] + n[5 * 6 + 2, 2] > 0 else f[:, ::-1]; out = [(v, f, uv, 0)]; a = np.arange(17) / 16 * 2 * np.pi; c = np.arange(9) / 8 * 2 * np.pi; R, r = .0068, .0021; A, B = np.meshgrid(a, c, indexing='ij'); q = np.stack([(R + r * np.cos(B)) * np.cos(A), (R + r * np.cos(B)) * np.sin(A) + .111 + .0060 - length / 2, r * .95 * np.sin(B)], -1).reshape(-1, 3); g = C.grid_faces(17, 9); n = C.normals(q, g); g = g if n[9 * 0 + 2, 2] > 0 else g[:, ::-1]; out.append((q, g, np.stack([A * R, B * r], -1).reshape(-1, 2), 1)); return out
