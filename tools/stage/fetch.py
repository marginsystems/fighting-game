"""Fetches the free source textures, models and the night sky (Poly Haven and ambientCG, both CC0) into tools/stage/.cache. Needs curl. Run once."""
import concurrent.futures as cf, json, os, subprocess, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.path.join(HERE, '.cache')
HAVEN = dict(rust='rust_coarse_01', paint='rusty_metal_04', yellow='rusty_metal_03', green='green_metal_rust', brick='castle_brick_07', concrete='concrete_floor_damaged_01', sheet='corrugated_iron_02', tread='metal_plate')
CG = dict(plate='MetalPlates013', steel='Metal021', grate='MetalWalkway012', mesh='Fence008A')
MODELS = """Barrel_01 barrel_stove portable_welding_cart utility_box_01 utility_box_02 metal_tool_chest tool_cart old_military_compressor sledgehammer_01 small_lpg_tank
drill_press_01 worn_metal_rack old_tyre wooden_crate_01 concrete_road_barrier industrial_wall_lamp crowbar_01 power_box_01 oil_tin bench_vice_01 rusted_wheel_rim_01 metal_stool_01 hand_truck metal_jerrycan""".split()


def grab(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 200: return path
    os.makedirs(os.path.dirname(path), exist_ok=True); part = path + '.part'; subprocess.run(['curl', '-sSL', '--fail', '-m', '120', '--retry', '3', '-A', 'stage-build', '-o', part, url], check=True); os.replace(part, path); return path        # a broken transfer never looks like a finished file


def ask(name): return json.loads(subprocess.run(['curl', '-sSL', '--fail', '-m', '60', '--retry', '3', '-A', 'stage-build', f'https://api.polyhaven.com/files/{name}'], capture_output=True, text=True, check=True).stdout)


def haven(item):
    key, name = item; d = ask(name); res = '2k'
    for kind, out in (('Diffuse', 'colour'), ('nor_gl', 'normal'), ('arm', 'arm')): grab(d[kind][res]['jpg']['url'], f'{CACHE}/tex/{key}_{out}.jpg')
    return key


def ambient(item):
    key, name = item; z = grab(f'https://ambientcg.com/get?file={name}_2K-JPG.zip', f'{CACHE}/zip/{name}.zip')
    with zipfile.ZipFile(z) as f:
        for n in f.namelist():
            for kind, out in (('_Color', 'colour'), ('_NormalGL', 'normal'), ('_Roughness', 'rough'), ('_Metalness', 'metal'), ('_AmbientOcclusion', 'ao'), ('_Opacity', 'alpha')):
                if n.endswith(kind + '.jpg'): open(f'{CACHE}/tex/{key}_{out}.jpg', 'wb').write(f.read(n))
    return key


def model(name):
    x = ask(name)['gltf']['1k']['gltf']; grab(x['url'], f'{CACHE}/models/{name}/{name}.gltf')
    for n, v in x['include'].items(): grab(v['url'], f'{CACHE}/models/{name}/{n}')
    return name


def sky():
    name = json.load(open(f'{HERE}/../../src/stage/layout.json'))['sky']['file']; return grab(ask(name)['hdri']['4k']['hdr']['url'], f'{CACHE}/sky/{name}_4k.hdr')


if __name__ == '__main__':
    os.makedirs(f'{CACHE}/tex', exist_ok=True)
    with cf.ThreadPoolExecutor(6) as ex: jobs = {ex.submit(f, x): x if isinstance(x, str) else x[0] for f, xs in ((haven, HAVEN.items()), (ambient, CG.items()), (model, MODELS)) for x in xs}; jobs[ex.submit(sky)] = 'sky'
    lost = [(name, repr(j.exception())[:160]) for j, name in jobs.items() if j.exception()]; print(len(jobs) - len(lost), 'of', len(jobs), 'sources are here')
    for x in lost: print('MISSING', *x)
    raise SystemExit(1 if lost else 0)
