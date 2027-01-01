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

// Some models reuse carbon or plastic on lamps, grilles and fasteners.
// Limit those bindings by mesh. The Chiron pairs its orange stripes with
// matching inserts inside the cabin.
const accents:Record<string,{materials:string[],meshes?:string[],label:string}>={
  'lamborghini-aventador':{label:'Carbon panels',materials:['Carbon'],meshes:[
    'hood__Trunk','lid__EngineHood_2','body__Body_2','body__Caps','doorL__Door','doorR__Door','body__MidFins','body__BackFins'
  ]},
  'bugatti-chiron':{label:'Stripes and trim',materials:['CSR2_CarPaint','CSR2_InteriorZone2']},
  'mclaren-p1':{label:'Panels and trim',materials:['Carpaint_Black','Carbon_Mult50']},
  'ferrari-laferrari':{label:'Carbon trim',materials:['carrbon']},
  'porsche-911-gt3-rs':{label:'Hood, roof and wing',materials:['TwiXeR_992_carbon_roof.001']},
  'nissan-gt-r-r35':{label:'Trim and spoiler',materials:['Plastic','Carbon_Fiber','Reflective_Plastic'],meshes:[
    'Hood_Vents_Plastic_0','Spoiler_Carbon_Fiber_0','DoorStep_Reflective_Plastic_0','Side_Mirror_Reflective_Plastic_0',
    'Front_Bumper007_Reflective_Plastic_0','Rear_bottom_Bumper_Reflective_Plastic_0'
  ]},
  'bmw-m3':{label:'Carbon roof',materials:['carbon_opaque']},
  'koenigsegg-jesko':{label:'Carbon trim',materials:['Kit2carbon1geoloda0021Mtl']},
  'ford-mustang':{label:'Rear panel',materials:['BackThingy']},
  'audi-r8':{label:'Side blades',materials:['Meshpart35Mtl','Meshpart36Mtl']},
  'pagani-huayra':{label:'Panels and trim',materials:['COMMON_PAGANI_CARBON','PAG_HUAYRA_PAINT_2']}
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
  gloss:{metalness:0.39,roughness:0.29,clearcoat:1,clearcoatRoughness:0.095},
  satin:{metalness:0.55,roughness:0.43,clearcoat:0.34,clearcoatRoughness:0.35},
  matte:{metalness:0.16,roughness:0.79,clearcoat:0,clearcoatRoughness:0.8}
}
export type Finish=keyof typeof finishes
export type Paint={color:string,finish:Finish,shade?:number}
export type PaintZone='body'|'accent'

// The R8 export uses texture brightness as alpha even on solid surfaces.
// Only the windows, lamp lenses and decal overlays need blending.
const audiBlended = new Set([
  'Meshpart8Mtl', 'Meshpart20Mtl', 'Meshpart16Mtl',
  'Meshpart1Mtl', 'Meshpart6Mtl', 'Meshpart49Mtl', 'Meshpart60Mtl', 'Meshpart65Mtl', 'Meshpart66Mtl'
])

// Keep the source paint textures, decals and normal maps. Some GLBs only
// provide the standard metallic/roughness model, without a clear top coat.
export function prepareMaterials(meshes:T.Mesh[],id:string,tyres:number[]){
  const prepared=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>()
  const rubber=new Set(tyres.map(index=>meshes[index].material))
  for(const mesh of meshes){
    const mat=mesh.material
    if(!(mat instanceof T.MeshStandardMaterial))continue
    const shared=prepared.get(mat)
    if(shared){
      mesh.material=shared
      continue
    }
    if(id==='audi-r8' && !audiBlended.has(mat.name)){
      mat.transparent=false
      mat.opacity=1
      mat.depthWrite=true
    }
    let finish=mat
    if(mat.name===panels[id]){
      const paint=mat instanceof T.MeshPhysicalMaterial ? mat : new T.MeshPhysicalMaterial()
      if(paint!==mat){
        T.MeshStandardMaterial.prototype.copy.call(paint,mat)
        paint.defines={STANDARD:'',PHYSICAL:''}
      }
      paint.setValues(finishes.gloss)
      if(id==='bugatti-chiron')paint.color.setHex(0x191d21)
      finish=paint
    }else if(rubber.has(mat) || /^(Tires_2|Profiel01|tire)$/.test(mat.name)){
      mat.metalness=0
      mat.roughness=mat.roughnessMap ? .95 : .69
      if(!mat.map)mat.color.setHex(0x242528)
    }else if(/carbon|carrbon/i.test(mat.name)){
      if(mat.name==='Carbon')mat.color.multiplyScalar(.24)
      mat.roughness=mat.roughnessMap ? .7 : .31
      mat.metalness=.22
    }else if(/rim|lazang|pag_wheels_b|wheels_chrome/i.test(mat.name)){
      mat.metalness=.86
      mat.roughness=mat.roughnessMap ? .62 : .31
      if(mat.color.r>.7)mat.color.multiplyScalar(.34)
    }else if(mat.name==='Black_Plastic' || mat.name==='Plastic'){
      mat.roughness=.52
      mat.metalness=0
    }else if(mat.name==='Glass_Lights' || mat.name==='GlassClear'){
      mat.roughness=.085
    }
    prepared.set(mat,finish)
    mesh.material=finish
  }
}

// Preserve the custom gradient when Three.js copies a material.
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
      float tone = 0.31 * (vPaintHeight - 0.48) + 0.12 * up + 0.08 * edge * edge;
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

type Binding={mesh:T.Mesh,original:T.MeshStandardMaterial}

export function createPainter(car:T.Group,id:string,height:number) {
  const body:Binding[]=[],trim:Binding[]=[]
  const accent=accents[id]
  // The Aventador shares paint with some wheel parts. Leave the whole
  // wheel rig intact, including its material references.
  function visit(node:T.Object3D) {
    if (node.name==='Wheel pivots') return
    if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) {
      const original=node.material
      if(original.name===panels[id])body.push({mesh:node,original})
      else if(accent?.materials.includes(original.name) && (!accent.meshes || accent.meshes.includes(node.name))){
        trim.push({mesh:node,original})
      }
    }
    node.children.forEach(visit)
  }
  visit(car)
  if(!body.length)return
  const primary=bindPaint(body,height,'Body',id==='mclaren-p1'?'#af8655':undefined)
  const secondary=trim.length?bindPaint(trim,height,accent.label,trim[0].original.map?'#232833':undefined):undefined
  return {
    ...primary,accent:secondary,
    dispose(){primary.dispose();secondary?.dispose()}
  }
}

function bindPaint(bindings:Binding[],height:number,label:string,factoryColor?:string){
  const original=bindings[0].original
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
  // Mixed trim can use different texture layouts. Only reuse shared maps.
  const finish=new BodyPaint({
    name:label+' finish',side:original.side,
    normalMap:bindings.every(b=>b.original.normalMap===original.normalMap)?original.normalMap:null,
    normalScale:original.normalScale,
    aoMap:bindings.every(b=>b.original.aoMap===original.aoMap)?original.aoMap:null,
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
    label,factoryColor:factoryColor??'#'+original.color.getHexString(),
    apply,
    dispose(){apply(null);finish.dispose()}
  }
}

// Initial showroom finishes. Choosing the factory reset still restores the GLB.
const initialPaint:Record<string,string>={
  'lamborghini-aventador':palette[0][1],
  'toyota-supra':'#101010',
  'ferrari-laferrari':'#c81117',
  'audi-r8':'#164278',
  'nissan-gt-r-r35':'#535a61',
  'pagani-huayra':'#532940'
}

// File URLs and private windows can deny storage. Keep selections for this
// session even if the browser disallows persistent preferences.
const choices=new Map<string,Paint|null>()
export function savedPaint(id:string,zone:PaintZone='body'):Paint|null {
  const key=zone==='body'?id:id+'.accent'
  if (choices.has(key)) return choices.get(key)!
  try {
    const value=localStorage.getItem('zero-gravity.paint.'+key)
      ?? localStorage.getItem('vx.paint.'+key)
      ?? (key==='bmw-m3' ? localStorage.getItem('vx.paint.bmw-m4') : null)
    if (value!==null) {
      const data=JSON.parse(value)
      if (data===null) return null
      if (/^#[0-9a-f]{6}$/i.test(data.color) && Object.hasOwn(finishes,data.finish)) {
        if(!Number.isInteger(data.shade) || Math.abs(data.shade)>4)delete data.shade
        return data
      }
    }
  } catch { /* Use the showroom default. */ }
  return initialPaint[key]?{color:initialPaint[key],finish:'gloss'}:null
}

export function savePaint(id:string,paint:Paint|null,zone:PaintZone='body') {
  const key=zone==='body'?id:id+'.accent'
  choices.set(key,paint)
  try { localStorage.setItem('zero-gravity.paint.'+key,JSON.stringify(paint)) } catch { /* Session only. */ }
}

// Bind only painted panels, including a custom garage finish. Keep the GLB
// buffers untouched so repairs and garage transitions are lossless.
export function damagePaint(rig:T.Group,car:T.Group,id:string,reflection?:{value:T.Texture|null}){
  const inverse={value:new T.Matrix4()}
  const dent={value:new T.Vector4()}
  const materials=new Set<T.Material>()
  car.traverse(node=>{
    if(node instanceof T.Mesh && (node.material.name===panels[id] || node.material instanceof BodyPaint)){
      materials.add(node.material)
    }
  })
  const restore=Array.from(materials,material=>{
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey
    const cache=key.call(material)+'-impact'
    material.customProgramCacheKey=()=>cache
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      // Screen-space clearcoat uses the previous quarter-resolution scene.
      // Keep the static environment probe where the ray leaves the viewport.
      if(reflection){
        shader.uniforms.coatScene=reflection
        shader.fragmentShader='uniform sampler2D coatScene;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 viewRay=reflect(-normalize(vViewPosition),normal);
          vec2 coatUV=vec2(.5)+viewRay.xy*vec2(.57,.64);
          vec2 valid=smoothstep(vec2(.0),vec2(.14),min(coatUV,1.-coatUV));
          float factor=valid.x*valid.y*smoothstep(-.4,.58,viewRay.z);
          float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          vec3 coatColor=texture2D(coatScene,coatUV).rgb;
          outgoingLight+=min(coatColor,vec3(1.6))*factor*(.085+.32*grazing)*(1.-roughnessFactor);
          #include <opaque_fragment>`)
      }
      shader.uniforms.carInverse=inverse
      shader.uniforms.carDent=dent
      shader.vertexShader=`
        uniform mat4 carInverse;
        uniform vec4 carDent;
        varying vec3 scuff;
      `+shader.vertexShader.replace('#include <project_vertex>',`
        scuff=vec3(0.0);
        if(carDent.w>0.0){
          mat4 localFrame=carInverse*modelMatrix;
          vec3 pt=(localFrame*vec4(transformed,1.0)).xyz;
          vec2 axis=normalize(carDent.xy);
          vec2 delta=pt.xz-carDent.xy;
          float along=dot(delta,vec2(axis.y,-axis.x));
          float edge=dot(delta,axis);
          float mask=smoothstep(-0.85,-0.18,edge)*(1.0-smoothstep(0.65,1.45,abs(along)));
          float crease=sin(24.0*pt.y+along*3.0)*cos(along*9.0);
          float crush=mask*carDent.z;
          vec3 bend=vec3(-axis.x,0.0,-axis.y)*(0.31+0.09*crease);
          bend.y=(0.16+0.11*crease)*smoothstep(0.12,0.7,pt.y);
          transformed+=inverse(mat3(localFrame))*(bend*crush);
          scuff=vec3(along,pt.y,mask*carDent.w);
        }
        #include <project_vertex>
      `)
      shader.fragmentShader='varying vec3 scuff;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(scuff.z>0.0){
          float d=scuff.y-0.55+scuff.x*0.09+0.012*sin(scuff.x*12.0);
          float cut=1.0-smoothstep(0.003,0.013,min(abs(d),min(abs(d+0.057),abs(d-0.029))));
          float scar=(1.0-smoothstep(0.21,0.92,abs(scuff.x)))*scuff.z;
          outgoingLight=mix(outgoingLight,vec3(0.046,0.035,0.031),scar*(1.0-smoothstep(0.04,0.27,abs(d))));
          outgoingLight=mix(outgoingLight,vec3(0.56,0.63,0.68),scar*cut);
        }
        #include <opaque_fragment>
      `)
    }
    material.needsUpdate=true
    return ()=>{
      material.onBeforeCompile=compile
      material.customProgramCacheKey=key
      material.needsUpdate=true
    }
  })
  return {
    update(run:import('./driving.ts').Run){
      const hit=run.impact
      if(!hit){dent.value.w=0;return}
      rig.updateMatrix()
      inverse.value.copy(rig.matrix).invert()
      dent.value.set(hit.side,hit.end*run.halfLength,run.crash?.55+.45*hit.strength:0,
        run.crash?1:Math.min(.85,.45+hit.strength))
    },
    dispose(){restore.forEach(reset=>reset())}
  }
}
