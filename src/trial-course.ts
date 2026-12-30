import { TUNNEL_ENTRY_Z } from './trial-route.ts'
import { tunnelCover } from './alpine-tunnel.ts'
import * as T from 'three'
import { lightCourse } from './course.ts'
import { addFlurries, buildCircuitScenery } from './circuit-scenery.ts'
import skyline from './trial-assets/Textures/alps.jpg?url'
import firs from './trial-assets/Textures/spruce.png?url'
import pavement from './trial-assets/Textures/tarmac.jpg?url'

function finishBanner() {
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=128
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#111d2b'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.transform(1,0,-0.18,1,12,0)
  ctx.textBaseline='middle'
  ctx.fillStyle='#f6fbff'
  ctx.font='900 84px Arial, sans-serif'
  ctx.textAlign='right'
  ctx.fillText('ZERO',947,70,242)
  ctx.fillStyle='#ff502a'
  ctx.textAlign='left'
  ctx.fillText('GRAVITY',967,70,376)
  ctx.textAlign='center'
  for (const x of [326,1722]) {
    ctx.font='bold 46px Arial, sans-serif'
    ctx.fillStyle='#cbdef1'
    ctx.fillText('ALPINE  CIRCUIT',x,68)
  }
  for (const x of [0,558,1368,1926]) {
    for (let i=0;i<3;i++) {
      ctx.fillStyle=['#ff4a16','#ed411a','#a12f1e'][i]
      ctx.fillRect(x+i*42,0,32,128)
    }
  }
  const banner=new T.CanvasTexture(canvas)
  banner.colorSpace=T.SRGBColorSpace
  return banner
}

export async function loadTrialCourse(renderer:T.WebGLRenderer) {
  const loader=new T.TextureLoader()
  const [peaks,spruce,asphalt]=await Promise.all([skyline,firs,pavement].map(url=>loader.loadAsync(url)))
  for (const texture of [peaks,spruce,asphalt]) texture.colorSpace=T.SRGBColorSpace
  asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping
  asphalt.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const scene=new T.Scene()
  const {sun,sky}=lightCourse(scene)
  const updateRoad=buildCircuitScenery(scene,{peaks,spruce,asphalt,banner:finishBanner()})

  // Capture the static valley once for paint, glass, water and metal reflections.
  const probe=new T.PMREMGenerator(renderer)
  try {
    scene.environment=probe.fromScene(scene,0.01,0.1,800,{position:new T.Vector3(0,2,26)}).texture
    scene.environmentIntensity=0.85
  } finally {
    probe.dispose()
  }
  const fog=scene.fog as T.FogExp2
  const daylight=fog.color.clone(), underground=new T.Color(0x26333f)
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[]) {
    const {x,z}=cars[0].position
    const cover=tunnelCover(x,z)
    fog.color.copy(daylight).lerp(underground,cover)
    fog.density=0.0054-0.002*cover
    scene.environmentIntensity=0.85-0.67*cover
    sky.intensity=1.5-0.68*cover
    sun.intensity=3.05+cover*(-2.34+0.29*Math.cos((TUNNEL_ENTRY_Z-z-6)*Math.PI/6))
    updateRoad(renderer,scene,camera,cars)
  }
  return {scene,sun,weather:addFlurries(scene),prepare}
}
