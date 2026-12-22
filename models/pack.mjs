// Shrinks the built models for the web: node pack.mjs IN_DIR OUT_DIR
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, weld, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import path from 'node:path'
const [from, to] = process.argv.slice(2)
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
for (const f of fs.readdirSync(from).filter((x) => x.endsWith('.glb'))) {
  const doc = await io.read(path.join(from, f))
  // Only the signs use a picture, so nothing else needs texture positions.
  doc.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => { if (!p.getMaterial()?.getBaseColorTexture()) p.setAttribute('TEXCOORD_0', null) }))
  await doc.transform(dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }))
  await io.write(path.join(to, f), doc); console.log(f, Math.round(fs.statSync(path.join(to, f)).size / 1024) + ' KB')
}
