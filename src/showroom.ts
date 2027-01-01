import * as T from 'three'
import { lengthScale } from './driving.ts'
import type { Wheel } from './wheels.ts'
import { coupeInterior } from './supra.ts'
import { mirrorView, reflectVehicle, reflectionLayer } from './winter-pavement.ts'

// Frame both headrests either side of the front pillar. The LaFerrari's
// raised wing mirror needs a slightly more front-facing view.
export const previewYaw=(id:string)=>id==='ferrari-laferrari'?-.54:-.69
export const previewPitch=.1

// Fit against the actual body shape. Cache the outermost point in each
// direction so orbiting never has to walk the full GLB again.
export function footprint(car:T.Group) {
  const samples=Array.from({length:128},()=>new T.Vector2())
  const p=new T.Vector3()
  car.updateMatrixWorld(true)
  car.traverse(part=>{
    if(!(part instanceof T.Mesh))return
    const vertices=part.geometry.getAttribute('position')
    for(let i=0;i<vertices.count;i++){
      p.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld)
      const bin=Math.round(Math.atan2(p.x,p.z)*64/Math.PI)+64
      const sample=samples[bin%128]
      if(p.x*p.x+p.z*p.z>sample.lengthSq())sample.set(p.x,p.z)
    }
  })
  return samples
}

export function frameCar(camera:T.PerspectiveCamera,points:T.Vector2[],height:number,yaw:number,pitch:number) {
  const sin=Math.sin(yaw),cos=Math.cos(yaw),up=Math.sin(pitch),flat=Math.cos(pitch)
  const radius=10,half=height/2
  let left=0,right=0,nearest=0
  for(const p of points){
    const depth=p.x*sin+p.y*cos
    const x=(p.x*cos-p.y*sin)/(radius-depth*flat)
    left=Math.min(left,x)
    right=Math.max(right,x)
    nearest=Math.max(nearest,depth)
  }
  const lens=Math.tan(T.MathUtils.degToRad(camera.fov/2))
  // Cap magnification end-on, and leave the wheels and their reflection
  // clear of the bottom edge even with a tall car or a higher camera.
  const bottom=(half*flat+nearest*up)/(radius-nearest*flat+half*up)
  const scale=Math.min(1.88*camera.aspect/(right-left),.81/bottom,5.5*camera.aspect)
  camera.zoom=lens*scale
  const offset=(left+right)*scale/(4*camera.aspect)
  camera.setViewOffset(camera.aspect,1,offset*camera.aspect,0,camera.aspect,1)
  camera.position.set(sin*flat*radius,half+radius*up,cos*flat*radius)
  camera.lookAt(0,half,0)
}

// Soft, low-resolution planar reflection. The same camera transform is
// used on wet tracks, with the marble fading out before the selector.
function marble(scene:T.Scene){
  const mirror=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(448,280)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{image:{value:target.texture}},
    vertexShader:`
      varying vec4 clip;
      void main(){
        clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying vec4 clip;
      uniform sampler2D image;
      void main(){
        vec2 uv=clip.xy/clip.w*vec2(.5,-.5)+.5;
        float fade=smoothstep(.42,.62,uv.y)*(1.-smoothstep(.76,.99,uv.y));
        vec2 stepUV=vec2(.002,.006);
        vec4 c=texture2D(image,uv)*.4;
        c+=.15*(texture2D(image,uv+stepUV)+texture2D(image,uv-stepUV)
              +texture2D(image,uv+stepUV*vec2(1.,-1.))+texture2D(image,uv-stepUV*vec2(1.,-1.)));
        gl_FragColor=vec4(c.rgb/max(c.a,.001),c.a*.27*fade);
        #include <colorspace_fragment>
      }`
  })
  const floor=new T.Mesh(new T.PlaneGeometry(24,24),material)
  floor.rotation.x=-Math.PI/2
  floor.renderOrder=-2
  floor.visible=false
  scene.add(floor)
  return {
    hide(){floor.visible=false},
    draw(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera){
      mirrorView(camera,mirror)
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(scene,mirror)
        floor.visible=true
      }finally{renderer.setRenderTarget(previous)}
    }
  }
}

// Capture the window wall, dark framing, floor bounce and overhead light
// strips once. Linear intensities above one give sharp clearcoat highlights.
export function studioLighting(renderer:T.WebGLRenderer){
  const room=new T.Scene()
  room.background=new T.Color(0x343941)
  const plane=new T.PlaneGeometry()
  const materials:T.Material[]=[]
  function panel(w:number,h:number,x:number,y:number,z:number,color:T.Color,axis:'x'|'y'|'z'='z'){
    const material=new T.MeshBasicMaterial({color,side:T.DoubleSide})
    materials.push(material)
    const mesh=new T.Mesh(plane,material)
    mesh.scale.set(w,h,1)
    mesh.position.set(x,y,z)
    if(axis==='x')mesh.rotation.y=Math.PI/2
    if(axis==='y')mesh.rotation.x=Math.PI/2
    room.add(mesh)
  }
  panel(24,24,0,-3,0,new T.Color(.21,.205,.20),'y')
  panel(22,22,0,7,0,new T.Color(.16,.15,.14),'y')
  for(let i=-3;i<=3;i++){
    panel(2.84,6,i*3,2.6,-9,new T.Color(2.3,2.85,3.6))
    panel(2.84,1.2,i*3,.2,-8.95,new T.Color(.55,.69,.82))
    panel(2.84,4.6,9,2,i*3,new T.Color(1.35,1.58,1.9),'x')
  }
  panel(15,2.5,-8,3.6,0,new T.Color(3.8,3.95,4.1),'x')
  panel(13,.45,-8,.4,0,new T.Color(1.25,1.18,1.08),'x')
  panel(13,2,0,4,9,new T.Color(2.6,2.45,2.28))
  for(const x of [-5,-3.9,3.9,5])panel(.33,16,x,6,0,new T.Color(6.4,6.2,6),'y')
  const probe=new T.PMREMGenerator(renderer)
  try{return probe.fromScene(room,.012).texture}
  finally{
    probe.dispose()
    plane.dispose()
    for(const material of materials)material.dispose()
  }
}

// The blurred body shadow and small tyre contact patches share one decal.
export function contactShadow(){
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=384
  const ctx=canvas.getContext('2d')!
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(4,6),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=.002
  function patch(x:number,z:number,w:number,h:number,opacity:number){
    ctx.save()
    ctx.translate(128+64*x,192+64*z)
    ctx.scale(64*w,64*h)
    const fade=ctx.createRadialGradient(0,0,0,0,0,1)
    fade.addColorStop(0,'rgba(8,10,15,'+opacity+')')
    fade.addColorStop(.5,'rgba(8,10,15,'+opacity*.75+')')
    fade.addColorStop(1,'rgba(8,10,15,0)')
    ctx.fillStyle=fade
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  function fit(wheels:Wheel[],scale:number){
    mesh.scale.setScalar(scale)
    ctx.clearRect(0,0,256,384)
    for(const z of [-1.16,0,1.16])patch(0,z,1.45,1.62,.9)
    for(const {pivot} of wheels){
      const x=pivot.position.x/scale,z=pivot.position.z/scale
      patch(x,z,.46,.51,.8)
      patch(x,z,.28,.24,1)
    }
    map.needsUpdate=true
  }
  return {mesh,fit}
}

// The exports use different materials for glazing, lamp covers and trim.
// Allow for two layers of glass on models with an inner and outer surface.
const windows:Record<string,[string,number,string?]>={
  'lamborghini-aventador':['Window_Glass',.09],
  'bugatti-chiron':['Window',.09],
  'mclaren-p1':['Windows_alpha',.09],
  'ferrari-laferrari':['kinh_xe',.17],
  'porsche-911-gt3-rs':['TwiXeR_992_glass.004',.09,'TwiXeR_992_glass_int.001'],
  'nissan-gt-r-r35':['Glass',.09],
  'bmw-m3':['glass_window_tint_alpha_shatter_cull_nozwrite_layer65',.17],
  'koenigsegg-jesko':['Rightdoorglass1Mtl',.09],
  'toyota-supra':['TOYOTA_SUPRA_WINDOWS.002',.17],
  'ford-mustang':['Window_Glass',.17],
  'audi-r8':['Meshpart8Mtl',.17],
  'pagani-huayra':['pag_glass',.17]
}

export function showCabin(car:T.Group,id:string){
  const [outer,opacity,inner]=windows[id]
  const glass=new T.MeshStandardMaterial({
    color:0x243540,metalness:0,roughness:.075,side:T.DoubleSide,
    transparent:true,opacity,depthWrite:false
  })
  // Increase reflectance towards the edges of the windscreen while
  // keeping the view through the centre clear enough to see the cockpit.
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=1.0-abs(dot(normal,normalize(vViewPosition)));
      diffuseColor.a=mix(diffuseColor.a,0.85,edge*edge);
      outgoingLight+=(reflectedLight.indirectSpecular+reflectedLight.directSpecular)
                     *(1.0-diffuseColor.a)*.62/diffuseColor.a;
      #include <opaque_fragment>
    `)
  }
  const originals=new Map<T.Mesh,T.Material>()
  car.traverse(part=>{
    if(!(part instanceof T.Mesh) || Array.isArray(part.material))return
    if(part.material.name!==outer && part.material.name!==inner)return
    originals.set(part,part.material)
    part.material=glass
  })
  // These two models are hollow shells. Fit the twin-seat cockpit in
  // metres, cancelling the GLB's original orientation, scale and pivot.
  let cabin:ReturnType<typeof coupeInterior> | undefined
  if(id==='nissan-gt-r-r35' || id==='ford-mustang'){
    cabin=coupeInterior(true)
    cabin.matrixAutoUpdate=false
    cabin.matrix.copy(car.matrix).invert().scale(new T.Vector3(.96,.94,1).multiplyScalar(lengthScale(id)))
    cabin.layers.enable(reflectionLayer)
    car.add(cabin)
  }
  return ()=>{
    for(const [part,material] of originals)part.material=material
    glass.dispose()
    if(cabin){
      cabin.removeFromParent()
      cabin.geometry.dispose()
      cabin.material.dispose()
    }
  }
}

export function homeView(canvas:HTMLCanvasElement,scene:T.Scene,camera:T.PerspectiveCamera,enabled:()=>boolean) {
  const floor=marble(scene)
  const orbit=document.getElementById('homeOrbit')!
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
  let auto=!motion.matches
  let startYaw=0,yaw=0,pitch=previewPitch,goal=yaw,elevation=pitch,phase=0,elapsed=0
  let drag:{id:number,x:number,y:number}|undefined
  let points:T.Vector2[]=[]
  let height=1
  const clamp=T.MathUtils.clamp
  function animate(on:boolean){
    auto=on
    orbit.setAttribute('aria-pressed',String(on))
    orbit.title=on?'Pause camera orbit':'Start camera orbit'
    phase=0
    goal=yaw
    elevation=pitch
  }
  animate(auto)
  motion.addEventListener('change',()=>animate(!motion.matches))
  orbit.onclick=()=>animate(!auto)
  function reset(){
    drag=undefined
    phase=0
    goal=yaw=startYaw
    elevation=pitch=previewPitch
    elapsed=1
  }
  let changed=true
  document.getElementById('homeReset')!.onclick=()=>{reset();changed=true}
  canvas.addEventListener('pointerdown',event=>{
    if(!enabled() || event.button!==0 || !event.isPrimary)return
    canvas.setPointerCapture(event.pointerId)
    drag={id:event.pointerId,x:event.clientX,y:event.clientY}
    animate(false)
  })
  canvas.addEventListener('pointermove',event=>{
    if(!drag || drag.id!==event.pointerId || !enabled())return
    goal-=(event.clientX-drag.x)*Math.PI*1.55/canvas.clientWidth
    elevation=clamp(elevation+(event.clientY-drag.y)*.52/canvas.clientHeight,.06,.38)
    drag.x=event.clientX
    drag.y=event.clientY
  })
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined})
  return {
    setCar(car:T.Group,h:number,id:string){
      startYaw=previewYaw(id)
      height=h
      points=footprint(car)
      reflectVehicle(car)
      reset()
      changed=true
    },
    draw(renderer:T.WebGLRenderer,hideReflection:boolean){
      if(hideReflection)floor.hide()
      else floor.draw(renderer,camera)
      renderer.render(scene,camera)
    },
    hide(){
      floor.hide()
      drag=undefined
    },
    update(delta:number,dirty:boolean,low:boolean){
      elapsed+=delta
      const moving=!auto && Math.abs(goal-yaw)+Math.abs(elevation-pitch)>.0001
      if(!dirty && !changed && !moving && (!auto || elapsed<1/(low?20:30)))return false
      if(auto){
        phase+=Math.min(elapsed,.1)*.42
        yaw=goal+.14*Math.sin(phase)
        pitch=clamp(elevation+.015*Math.sin(phase*1.6),.06,.38)
      }else{
        const blend=motion.matches?1:1-Math.exp(-18*elapsed)
        yaw+=(goal-yaw)*blend
        pitch+=(elevation-pitch)*blend
      }
      elapsed=0
      changed=false
      frameCar(camera,points,height,yaw,pitch)
      return true
    }
  }
}
