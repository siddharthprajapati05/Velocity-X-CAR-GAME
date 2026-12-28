import * as T from 'three'
import { box, drum, pi, type District } from '../nyc/kit.ts'

// Rotate a second set of panels by one segment to alternate the colours.
const canopy=new T.ConeGeometry(.5,1,12,1,true).toNonIndexed()
canopy.setIndex(Array.from({length:18},(_,i)=>6*Math.floor(i/3)+i%3))
const canvas=new T.MeshLambertMaterial({side:T.DoubleSide})
canvas.name='Striped parasols'

const cloth=new T.MeshLambertMaterial()
cloth.name='Beach families'
const round=new T.SphereGeometry(.5,7,5)
const shirts=[0xf65c3e,0x25869e,0xfabd34,0xf9efe3,0x35aa95]
const skin=[0xc6865b,0xe2a67a,0x915538,0xf2bf99]
const white=0xfff8e7

// A group faces the water. Each foot position samples the slope of the beach.
export function family(b:District,x:number,z:number,yaw:number,index:number,ground:(x:number,z:number)=>number){
  const right=Math.cos(yaw),forward=Math.sin(yaw)
  function at(u:number,v:number){
    const px=x+right*u+forward*v,pz=z-forward*u+right*v
    return new T.Vector3(px,ground(px,pz),pz)
  }
  const pole=at(-1.7,-.9)
  const accent=shirts[index%3]
  b.add(drum,cloth,new T.Matrix4().makeScale(.065,2.65,.065).setPosition(pole.x,pole.y+1.3,pole.z),white)
  const panel=new T.Matrix4().makeScale(3.75,.8,3.75).setPosition(pole.x,pole.y+2.45,pole.z)
  b.add(canopy,canvas,panel,accent)
  b.add(canopy,canvas,panel.clone().multiply(new T.Matrix4().makeRotationY(pi/6)),white)
  const tone=skin[index%skin.length]
  function person(u:number,v:number,scale:number,angle:number,shirt:number,hat:boolean,playing:boolean){
    const origin=at(u,v)
    const frame=new T.Matrix4().makeRotationY(yaw+angle).scale(new T.Vector3(scale,scale,scale)).setPosition(origin)
    function piece(g:T.BufferGeometry,px:number,py:number,pz:number,w:number,h:number,d:number,c:number,pitch=0,roll=0){
      const shape=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,0,roll))
      shape.scale(new T.Vector3(w,h,d)).setPosition(px,py,pz)
      b.add(g,cloth,shape.premultiply(frame),c)
    }
    const shorts=playing?0x356a96:0x24344b
    piece(round,0,1.19,0,.47,.72,.33,shirt)
    piece(drum,0,1.5,0,.14,.19,.14,tone)
    piece(round,0,1.68,.01,.265,.33,.27,tone)
    piece(round,0,1.77,-.025,.29,.21,.29,0x412b21)
    if(hat){
      piece(drum,0,1.81,0,.47,.032,.47,0xefd19a)
      piece(drum,0,1.87,0,.295,.13,.295,0xfbe0ad)
    }
    for(const s of [-1,1]){
      piece(drum,s*.12,.36,0,.126,.735,.14,tone,0,s*.05)
      piece(round,s*.14,.035,.052,.15,.11,.26,white)
      piece(drum,s*.102,.785,0,.21,.4,.295,shorts)
      piece(round,s*.23,1.31,0,.17,.33,.2,shirt,0,s*.23)
      piece(drum,s*.26,1.04,playing?.17:.055,.105,.4,.108,tone,playing?-1.23:-.32)
      piece(round,s*.26,playing?.961:.846,playing?.36:.117,.115,.155,.119,tone)
    }
    if(playing){
      piece(round,0,1.03,.395,.47,.47,.47,0xff7832)
      piece(drum,0,1.03,.395,.474,.09,.474,white)
    }
  }
  person(-.78,.38,1,.72,shirts[(index+1)%5],true,false)
  person(.5,0,.95,-.34,shirts[(index+3)%5],false,false)
  person(1.52,1.14,.68,-pi*.65,shirts[index%3],false,true)
  if(index%2===0)person(-.36,1.88,.56,pi*.61,0x42baae,true,false)
  const towel=at(-2.36,.15)
  b.add(box,cloth,new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(1,.045,1.85)).setPosition(towel),accent)
}
