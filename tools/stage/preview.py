"""Quick look at parts of the stage with Cycles:
  python3 tools/stage/preview.py out.jpg --mods gears,hammer --eye 0,1.4,7.4 --at 0,1.1,0 --fov 24 --size 960x540 --samples 24
Every module has build(S). A bare floor and back wall are added unless --mods holds `hall`. --lift x adds light (stops) to see shapes."""
import argparse, importlib, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, blend as B, lights
a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('--mods', default=''); a.add_argument('--eye', default='0,1.4,7.4'); a.add_argument('--at', default='0,1.1,0'); a.add_argument('--fov', type=float, default=24); a.add_argument('--size', default='960x540'); a.add_argument('--samples', type=int, default=16); a.add_argument('--threads', type=int, default=2); a.add_argument('--lift', type=float, default=0); a.add_argument('--fill', type=float, default=0); a = a.parse_args()
t = time.time(); S = K.Scene(); S.node('static'); mods = [m for m in a.mods.split(',') if m]
for m in mods: importlib.import_module(m).build(S)
if 'hall' not in mods: S.add('concrete', K.quad((-16, -.45, -4.6), (16, -.45, -4.6), (16, -.45, -19), (-16, -.45, -19)), K.quad((-16, -.45, -18.5), (16, -.45, -18.5), (16, 9, -18.5), (-16, 9, -18.5))); S.add('plate', K.quad((-6, 0, 5), (6, 0, 5), (6, 0, -4.6), (-6, 0, -4.6)))
lights.build(S)
if a.fill: S.lamp('fill', 'area', [float(x) for x in a.eye.split(',')], (1, 1, 1), a.fill, 'cool', aim_=[float(x) for x in a.at.split(',')], wide=(2, 2))
S.finish(2048); B.clean(a.threads, a.samples); B.objects(S); B.lamps(S); tris = sum(len(m.f) for m in S.res.values()); print('built', tris, 'triangles', {n: sum(len(m.f) for (k, _), m in S.res.items() if k == n) for n in S.nodes}, round(time.time() - t, 1), 's')
B.shoot(os.path.abspath(a.out), [float(x) for x in a.eye.split(',')], [float(x) for x in a.at.split(',')], a.fov, tuple(int(x) for x in a.size.split('x')), a.samples, a.lift); print(round(time.time() - t, 1), 's')
