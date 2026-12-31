import * as T from 'three'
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

// Bright window panels in the reflection environment give glass, wheels and
// clearcoat continuous bands of light as the viewing angle changes.
export function showroomWindows(room:T.Scene){
  const pane=new T.PlaneGeometry(2.8,6)
  const glass=new T.MeshBasicMaterial({color:new T.Color(2.1,2.5,3.1),side:T.DoubleSide})
  for(let i=-3;i<=3;i++){
    const panel=new T.Mesh(pane,glass)
    panel.position.set(i*3.05,5.6,-8)
    room.add(panel)
  }
  const strip=new T.PlaneGeometry(.18,17)
  const warm=new T.MeshBasicMaterial({color:new T.Color(6,4.8,3.4),side:T.DoubleSide})
  for(const x of [-5,-2,2,5]){
    const light=new T.Mesh(strip,warm)
    light.rotation.x=Math.PI/2
    light.position.set(x,8,0)
    room.add(light)
  }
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
    color:0x647f91,metalness:.28,roughness:.095,side:T.DoubleSide,
    transparent:true,opacity,depthWrite:false
  })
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
    cabin.matrix.copy(car.matrix).invert().scale(new T.Vector3(.96,1.075,1.04))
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

// Polish the Aventador's carbon panels and lamp covers on Home.
function polish(car:T.Group){
  const restore=new Map<T.MeshStandardMaterial,()=>void>()
  car.traverse(part=>{
    if(!(part instanceof T.Mesh))return
    const material=part.material
    if(!(material instanceof T.MeshStandardMaterial) || restore.has(material))return
    const {name,roughness,metalness}=material
    if(!['Carbon','Glass_Lights'].includes(name))return
    const color=material.color.clone()
    restore.set(material,()=>{
      material.color.copy(color)
      Object.assign(material,{roughness,metalness})
    })
    if(name==='Carbon'){
      material.color.multiplyScalar(.3)
      material.roughness=.24
      material.metalness=.32
    }else{
      material.roughness=.085
    }
  })
  return ()=>{for(const undo of restore.values())undo()}
}

export function homeView(canvas:HTMLCanvasElement,scene:T.Scene,camera:T.PerspectiveCamera,enabled:()=>boolean) {
  const floor=marble(scene)
  const orbit=document.getElementById('homeOrbit')!
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
  let auto=!motion.matches
  let startYaw=0,yaw=0,pitch=previewPitch,goal=yaw,elevation=pitch,phase=0,elapsed=0
  let drag:{id:number,x:number,y:number}|undefined
  let points:T.Vector2[]=[]
  let aventador:T.Group | undefined
  let restore:(()=>void) | undefined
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
      aventador=id==='lamborghini-aventador'?car:undefined
      height=h
      points=footprint(car)
      reflectVehicle(car)
      reset()
      changed=true
    },
    hide(){
      floor.hide()
      drag=undefined
      restore?.()
      restore=undefined
    },
    draw(renderer:T.WebGLRenderer,delta:number,dirty:boolean,low:boolean){
      if(aventador && !restore)restore=polish(aventador)
      elapsed+=delta
      const moving=!auto && Math.abs(goal-yaw)+Math.abs(elevation-pitch)>.0001
      if(!dirty && !changed && !moving && (!auto || elapsed<1/(low?20:30)))return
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
      if(low)floor.hide()
      else floor.draw(renderer,camera)
      renderer.render(scene,camera)
    }
  }
}
