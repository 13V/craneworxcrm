// Which model and which still picture suit a machine. Kept apart from the 3D code so lists can use it without downloading any of that.
const STILLS = import.meta.glob('../assets/posters/*.webp', { query: '?url', import: 'default', eager: true })
export const still = (asset) => STILLS[`../assets/posters/${modelKind(asset)}.webp`]

function modelKind(asset) {
  const t = Number(asset?.tonnes) || 0
  if (asset?.type === 'Slewing') return 'slewing'
  if (asset?.kind === 'platform') return 'platform'
  if (asset?.kind === 'crane') return t >= 35 ? 'franna40' : t >= 25 ? 'franna25' : 'franna20'
  return 'truck'
}
// pose: 'show' has the boom up for the fleet pages, 'travel' has it stowed for the road.
export const modelKey = (asset, pose = 'show') => `${modelKind(asset)}-${pose}`
