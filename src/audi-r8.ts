import type * as T from 'three'

// The R8 export uses texture brightness as alpha even on solid surfaces.
// Only the windows, lamp lenses and decal overlays need blending.
const blended = new Set([
  'Meshpart8Mtl', 'Meshpart20Mtl', 'Meshpart16Mtl',
  'Meshpart1Mtl', 'Meshpart6Mtl', 'Meshpart49Mtl', 'Meshpart60Mtl', 'Meshpart65Mtl', 'Meshpart66Mtl'
])

export function prepareAudi(mesh:T.Mesh) {
  const material=mesh.material
  if(Array.isArray(material))return
  if(!blended.has(material.name)){
    material.transparent=false
    material.opacity=1
    material.depthWrite=true
  }
}
