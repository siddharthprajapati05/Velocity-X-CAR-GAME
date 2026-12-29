import * as T from 'three'
import artwork from './home-driver.webp?inline'

// The cutout is photographed at the Home camera angle. Keep its seat in world
// coordinates so that resizing and zooming track the actual front bumper.
export function createHomeDriver(scene:T.Scene, invalidate:()=>void){
  const group=new T.Group()
  group.visible=false
  scene.add(group)
  const texture=new T.TextureLoader().load(artwork, invalidate)
  texture.colorSpace=T.SRGBColorSpace
  const contact=document.createElement('canvas')
  contact.width=1024
  contact.height=1536
  const ctx=contact.getContext('2d')!
  function shadow(x:number,y:number,rx:number,ry:number,opacity:number){
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(rx,ry)
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,'rgba(10,15,24,'+opacity+')')
    gradient.addColorStop(1,'rgba(10,15,24,0)')
    ctx.fillStyle=gradient
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  // Positions in the untrimmed 1024 x 1536 artwork.
  shadow(260,977,255,84,.86)
  shadow(608,1457,405,100,.31)
  shadow(448,1500,165,35,.82)
  shadow(828,1433,194,34,.76)
  const layers=[new T.CanvasTexture(contact),texture].map((map,index)=>{
    const material=new T.SpriteMaterial({map,depthTest:false,depthWrite:false,toneMapped:false})
    const sprite=new T.Sprite(material)
    sprite.center.set(.19,.35)
    sprite.scale.set(1.08,1.62,1)
    sprite.renderOrder=100+index
    group.add(sprite)
    return material
  })
  const front=new T.Raycaster(new T.Vector3(-.54,.55,2.6),new T.Vector3(0,0,-1))
  const view=new T.Vector3()
  const homeDirection=new T.Vector3(-.84,.195,.62).normalize()
  return {
    texture,
    seat(car:T.Group,scale:number){
      front.ray.origin.z=2.6*scale
      const nose=front.intersectObject(car)[0]?.point.z??1.9*scale
      group.position.set(-.54,.53,T.MathUtils.clamp(nose,1.82*scale,2.02*scale))
    },
    update(home:boolean,camera:T.PerspectiveCamera,target:T.Vector3){
      const alignment=view.subVectors(camera.position,target).normalize().dot(homeDirection)
      const opacity=T.MathUtils.smoothstep(alignment,.9,.99)
      group.visible=home && !!texture.image && opacity>0
      for(const material of layers)material.opacity=opacity
    }
  }
}
