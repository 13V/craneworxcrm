# 3D fleet

The machines on the fleet pages and live map, modelled in Blender from the photos on craneworx.net.au.

- `kit.py`: modelling tools, paint colours, baked shading
- `fleet.py`: the machines
- `atlas.py`: signwriting (logo, stripes, model names)
- `build.py`: builds every machine twice, `show` (boom up) and `travel` (stowed for the road)
- `pack.mjs`: compresses them for the web

To rebuild (needs Python 3.13 and `pip install bpy pillow`, and for packing
`npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`):

```bash
python models/atlas.py && python models/build.py /tmp/fleet && node models/pack.mjs /tmp/fleet src/assets/models
```

`src/three/models.js` picks which file each asset uses.
