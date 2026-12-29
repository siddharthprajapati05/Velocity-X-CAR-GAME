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

// Name, base, deep shade and highlight, in sRGB.
export const palette=[
  ['Solar orange','#ff590c','#811505','#ffb234'],
  ['Rosso red','#e7202d','#62031b','#ff6150'],
  ['Sunburst','#ffc320','#a64a04','#fff18a'],
  ['Viper green','#7acf21','#075329','#cdff57'],
  ['Cobalt blue','#155bf0','#09145b','#42beff'],
  ['Ultraviolet','#803be0','#280957','#d88aff'],
  ['Polar white','#f6f8fb','#697995','#ffffff'],
  ['Graphite','#232833','#080b12','#758397']
] as const

export function paintShades(color:string) {
  const preset=palette.find(([,base])=>base===color.toLowerCase())
  if(preset)return [preset[2],preset[3]]
  // Keep custom colors in their own hue family, including neutral greys.
  const {h,s,l}=new T.Color(color).getHSL({h:0,s:0,l:0},T.SRGBColorSpace)
  const tone=(lightness:number)=>'#'+new T.Color().setHSL(h,s,lightness,T.SRGBColorSpace).getHexString()
  return [tone(l*.46),tone(l+(1-l)*.4)]
}

const finishes={
  gloss:{metalness:0.56,roughness:0.24,clearcoat:0.92,clearcoatRoughness:0.12},
  satin:{metalness:0.55,roughness:0.43,clearcoat:0.34,clearcoatRoughness:0.35},
  matte:{metalness:0.16,roughness:0.79,clearcoat:0,clearcoatRoughness:0.8}
}
export type Finish=keyof typeof finishes
export type Paint={color:string,finish:Finish,shade?:number}

// Entry doors clone the body material. Keep the shading on both halves.
class BodyPaint extends T.MeshPhysicalMaterial {
  deep=new T.Color()
  highlight=new T.Color()
  shade={value:0}

  override copy(source:this){
    super.copy(source)
    this.deep.copy(source.deep)
    this.highlight.copy(source.highlight)
    this.shade.value=source.shade.value
    return this
  }

  override onBeforeCompile(shader:T.WebGLProgramParametersWithUniforms){
    shader.uniforms.paintDeep={value:this.deep}
    shader.uniforms.paintHighlight={value:this.highlight}
    shader.uniforms.paintShade=this.shade
    shader.vertexShader='attribute float paintHeight; varying float vPaintHeight;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPaintHeight=paintHeight;')
    // Tint the pigment before lighting so clearcoat reflections stay neutral.
    shader.fragmentShader=`
      varying float vPaintHeight;
      uniform vec3 paintDeep, paintHighlight;
      uniform float paintShade;
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      float up = (normal * mat3(viewMatrix)).y;
      float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      float tone = 0.84 * (vPaintHeight - 0.48) + 0.49 * up + 0.23 * edge * edge;
      tone = clamp(tone + paintShade, -1.0, 1.0);
      diffuseColor.rgb = mix(paintDeep, diffuseColor.rgb, pow2(1.0 + min(tone, 0.0)));
      diffuseColor.rgb = mix(diffuseColor.rgb, paintHighlight, pow2(max(tone, 0.0)));
      #include <lights_physical_fragment>
    `).replace('#include <opaque_fragment>',`
      // Keep panel detail in bright paint when the scene has no tone mapping.
      #ifndef TONE_MAPPING
        vec3 excess = max(outgoingLight - 0.70, 0.0);
        outgoingLight -= excess * excess / (excess + 0.30);
      #endif
      #include <opaque_fragment>
    `)
  }
}

export function createPainter(car:T.Group,id:string,height:number) {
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
  // Bake height once in the fitted car's coordinates, before it joins a
  // moving rig. Separate meshes then share the same gradient on hills too.
  const vertex=new T.Vector3()
  for(const {mesh} of bindings){
    const position=mesh.geometry.getAttribute('position')
    const heights=new Float32Array(position.count)
    for(let i=0;i<position.count;i++){
      heights[i]=vertex.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).y/height
    }
    mesh.geometry.setAttribute('paintHeight',new T.BufferAttribute(heights,1))
  }
  const finish=new BodyPaint({
    name:'Body finish',side:original.side,normalMap:original.normalMap,
    normalScale:original.normalScale,aoMap:original.aoMap,
    polygonOffset:original.polygonOffset,polygonOffsetFactor:original.polygonOffsetFactor,
    polygonOffsetUnits:original.polygonOffsetUnits
  })
  function apply(paint:Paint|null) {
    if (paint) {
      finish.color.set(paint.color)
      const [deep,highlight]=paintShades(paint.color)
      finish.deep.set(deep)
      finish.highlight.set(highlight)
      finish.shade.value=(paint.shade??0)*.12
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
      if (/^#[0-9a-f]{6}$/i.test(data.color) && Object.hasOwn(finishes,data.finish)) {
        if(!Number.isInteger(data.shade) || Math.abs(data.shade)>4)delete data.shade
        return data
      }
    }
  } catch { /* Use the showroom default. */ }
  return id==='lamborghini-aventador'?{color:palette[0][1],finish:'gloss'}:null
}

export function savePaint(id:string,paint:Paint|null) {
  choices.set(id,paint)
  try { localStorage.setItem('vx.paint.'+id,JSON.stringify(paint)) } catch { /* Session only. */ }
}
