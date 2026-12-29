import * as T from 'three'
import { HALF_CAR } from './driving'
import artwork from './home-driver-standing.webp?inline'

// Anchor the standing portrait at floor level in the fitted car's coordinates.
export function createHomeDriver(scene:T.Scene, invalidate:()=>void){
  const group=new T.Group()
  group.visible=false
  scene.add(group)
  const texture=new T.TextureLoader().load(artwork, invalidate)
  texture.colorSpace=T.SRGBColorSpace
  const contact=document.createElement('canvas')
  contact.width=1024
  contact.height=1664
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
  // The shadow layer extends below the 1024 x 1536 portrait at the soles.
  shadow(504,1509,425,88,.32)
  shadow(383,1522,116,24,.9)
  shadow(636,1501,145,24,.86)
  const layers=[new T.CanvasTexture(contact),texture]
  layers.forEach((map,index)=>{
    const material=new T.SpriteMaterial({map,sizeAttenuation:false,depthTest:false,depthWrite:false,toneMapped:false})
    const sprite=new T.Sprite(material)
    const height=index===0?contact.height:1536
    sprite.center.set(.5,1-1516/height)
    sprite.scale.set(1024*.00138,height*.00138,1)
    sprite.renderOrder=100+index
    group.add(sprite)
  })
  // From the Aventador's camera target (half its fitted height) to the soles.
  const referenceFeet=new T.Vector3(-.38,-.5618,HALF_CAR+.21)
  return {
    stand(scale:number,referenceDistance:number,direction:T.Vector3){
      group.position.set(-.38,0,HALF_CAR*scale+.21)
      // Both sprites use the Aventador's projected size, independent of the
      // selected car's camera distance. Their anchor still follows its bumper.
      group.scale.setScalar(1/(referenceDistance-direction.dot(referenceFeet)))
    },
    update(home:boolean){
      group.visible=home && !!texture.image
    }
  }
}
