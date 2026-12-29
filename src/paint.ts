import * as T from 'three'

// Exact material bindings for the bundled GLBs. The Chiron uses its
// "CarPaint" material for racing stripes, and the P1 uses a palette texture.
const panels:Record<string,string>={
  'lamborghini-aventador':'Body',
  'bugatti-chiron':'CSR2_Carbon1',
  'mclaren-p1':'PaletteMaterial005',
  'ferrari-laferrari':'m_u_xe',
  'porsche-911-gt3-rs':'TwiXeR_992_carPaint.003',
  'nissan-gt-r-r35':'CarPaint',
  'bmw-m3':'paint_shader_opaque',
  'koenigsegg-jesko':'Rightdoorpaint1Mtl',
  'toyota-supra':'TOYOTA_SUPRA_CAR_PAINT',
  'ford-mustang':'CARPAINT',
  'audi-r8':'Meshpart2Mtl',
  'pagani-huayra':'PAG_HUAYRA_PAINT'
}

export const palette=[
  ['Solar orange','#ff590c'],['Rosso red','#e7202d'],['Sunburst','#ffc320'],
  ['Viper green','#7acf21'],['Cobalt blue','#155bf0'],['Ultraviolet','#803be0'],
  ['Polar white','#f6f8fb'],['Graphite','#232833']
] as const

const finishes={
  gloss:{metalness:0.42,roughness:0.22,clearcoat:0.82,clearcoatRoughness:0.1},
  satin:{metalness:0.55,roughness:0.43,clearcoat:0.34,clearcoatRoughness:0.35},
  matte:{metalness:0.16,roughness:0.79,clearcoat:0,clearcoatRoughness:0.8}
}
export type Finish=keyof typeof finishes
export type Paint={color:string,finish:Finish}

export function createPainter(car:T.Group,id:string) {
  const bindings:{mesh:T.Mesh,original:T.MeshStandardMaterial}[]=[]
  // The Aventador shares paint with some wheel parts. Leave the whole
  // wheel rig intact, including its material references.
  function visit(node:T.Object3D) {
    if (node.name==='Wheel pivots') return
    if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial
        && node.material.name===panels[id]) {
      bindings.push({mesh:node,original:node.material})
    }
    node.children.forEach(visit)
  }
  visit(car)
  const original=bindings[0]?.original
  if (!original) return
  const finish=new T.MeshPhysicalMaterial({
    name:'Body finish',side:original.side,normalMap:original.normalMap,
    normalScale:original.normalScale,aoMap:original.aoMap,
    polygonOffset:original.polygonOffset,polygonOffsetFactor:original.polygonOffsetFactor,
    polygonOffsetUnits:original.polygonOffsetUnits
  })
  function apply(paint:Paint|null) {
    if (paint) {
      finish.color.set(paint.color)
      finish.setValues(finishes[paint.finish])
    }
    for (const binding of bindings) binding.mesh.material=paint?finish:binding.original
  }
  return {
    factoryColor:id==='mclaren-p1'?'#af8655':'#'+original.color.getHexString(),
    apply,
    dispose(){apply(null);finish.dispose()}
  }
}

// File URLs and private windows can deny storage. Keep selections for this
// session even if the browser disallows persistent preferences.
const choices=new Map<string,Paint|null>()
export function savedPaint(id:string):Paint|null {
  if (choices.has(id)) return choices.get(id)!
  try {
    const value=localStorage.getItem('vx.paint.'+id)
      ?? (id==='bmw-m3' ? localStorage.getItem('vx.paint.bmw-m4') : null)
    if (value!==null) {
      const data=JSON.parse(value)
      if (data===null) return null
      if (/^#[0-9a-f]{6}$/i.test(data.color) && Object.hasOwn(finishes,data.finish)) return data
    }
  } catch { /* Use the showroom default. */ }
  return id==='lamborghini-aventador'?{color:palette[0][1],finish:'gloss'}:null
}

export function savePaint(id:string,paint:Paint|null) {
  choices.set(id,paint)
  try { localStorage.setItem('vx.paint.'+id,JSON.stringify(paint)) } catch { /* Session only. */ }
}
