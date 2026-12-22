"""Builds the 3D fleet. See README.md in this folder.  python build.py OUT_DIR [name-pose ...]"""
import bpy, json, os, sys, time
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import kit
from fleet import BUILD
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.world = bpy.data.worlds.new('w')
out = os.path.abspath(sys.argv[1]); os.makedirs(out, exist_ok=True)
kit.UV.update(json.load(open(os.path.join(here, 'atlas.json')))); kit.materials(os.path.join(here, 'atlas.png'))
for name in BUILD:
    for pose in ('show', 'travel'):
        key = f'{name}-{pose}'
        if sys.argv[2:] and key not in sys.argv[2:]: continue
        t = time.time(); kit.reset(); BUILD[name](pose == 'travel'); n = kit.finish(key, os.path.join(out, key + '.glb')); print('BUILT', key, n, 'tris', round(time.time() - t, 1), 's', flush=True)
