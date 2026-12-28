import * as T from 'three'
import { bearing,pi,pos,random,drum,tip,ball,glow,steel,type Batch,type Signs } from './kit.ts'
import { pool,type Floor } from './land.ts'
import type { Deck } from '../nyc/route.ts'

export function towns(b:Batch,sign:Signs,floor:Floor,market:T.Texture,palm:T.Texture){
  const rand=random(6483)
  const storefront=new T.MeshStandardMaterial({map:market})
  storefront.name='Souk and café'
  const windows=[0,1,2,3].map(i=>{
    const geo=new T.PlaneGeometry()
    const uv=geo.attributes.uv
    for(let j=0;j<4;j++)uv.setY(j,(3-i+.018+uv.getY(j)*.96)/4)
    return geo
  })
  const leaves=new T.MeshStandardMaterial({map:palm,alphaTest:.45,side:T.DoubleSide,roughness:1})
  leaves.name='Date palm'
  const fronds=new T.PlaneGeometry()
  function tree(p:T.Vector3,size:number){
    p.y=floor(p.x,p.z)+size*.46
    const angle=rand()*pi
    for(let k=0;k<3;k++)b.put(p,size*.86,size,1,0xffffff,leaves,fronds,angle+k*pi/3)
  }
  // Face the storefront into the roadway, using metres from the local kerb.
  function lot(m:number,x:number,deck:Deck=0){
    const p=pos(m,x,0,deck)
    const yaw=bearing(m,deck)-Math.sign(x)*pi/2
    const y=floor(p.x,p.z)
    const at=(u:number,v:number,w:number)=>new T.Vector3(p.x+u*Math.cos(yaw)+w*Math.sin(yaw),y+v,p.z-u*Math.sin(yaw)+w*Math.cos(yaw))
    return {yaw,at,part:(u:number,v:number,w:number,width:number,h:number,d:number,c:number,mat?:T.Material,geo?:T.BufferGeometry)=>
      b.put(at(u,v,w),width,h,d,c,mat,geo,yaw)}
  }
  function house(m:number,x:number,kind:number,deck:Deck=0){
    const {part,at,yaw}=lot(m,x,deck)
    const w=12+rand()*3.4,h=4.1+rand()*.44
    const plaster=[0xe7bb83,0xc38455,0xdb9e68,0xfcd399][Math.floor(rand()*4)]
    const upper=rand()>.5
    part(0,h*.5-.95,0,w,h+2,9,plaster)
    part(0,h*.5,4.52,w,h,1,0xffffff,storefront,windows[kind])
    const roof=h+(upper?3.6:0)
    if(upper){
      part(0,h+1.75,-.4,w-.5,3.65,8.3,plaster)
      part(0,h+1.8,3.78,w-.54,3.6,1,0xffdfba,storefront,windows[3])
    }
    part(0,roof+.19,-.28,w+.3,.42,9,0xcf935c)
    for(let i=-6;i<=6;i++){
      part(i*w/14,h-.08,4.68,.17,.22,1.28,0x553522)
      if(i%2===0)part(i*w/14,roof+.55,3.85,.46,.48,.55,plaster)
    }
    if(kind<2){
      part(0,3.13,5.95,w+.6,.1,3.1,kind?0xbb8245:0x8f3428)
      for(const u of [-.47,.47])part(u*w,1.41,7.25,.13,3.5,.13,0x553421)
      for(let i=0;i<5;i++){
        const dx=(i-2)*w/5
        part(dx,2.77,7.24,.25,.48,.25,0xffb852,glow,drum)
        if(kind){
          part(dx,.73,6.48,1.1,.12,1.1,0x623e24,undefined,drum)
          part(dx,.35,6.48,.18,.72,.18,0x382a22,undefined,drum)
          for(const v of [-.76,.76])part(dx+v,.23,6.95,.41,.49,.41,0x71452b)
        }else{
          part(dx,.43,6.58,2.1,.85,1.2,0x704025)
          for(let j=0;j<9;j++)part(dx+rand()*1.7-.85,.92+rand()*.14,6.2+rand()*.76,.23,.25,.23,[0x9a2518,0xf9a414,0x848638][i%3],undefined,ball)
        }
      }
      if(kind===1)sign(b,11,at(0,3.65,4.65),7,yaw,.82)
    }
  }
  function tower(m:number,x:number,deck:Deck){
    const {part}=lot(m,x,deck)
    part(0,6,0,7.7,17,7.7,0xb67545)
    part(0,14.5,0,8.2,.6,8.2,0x8d5833)
    for(let i=-3;i<=3;i++){
      part(i,15.2,3.68,.46,.82,.7,0xd19758)
      part(i*.82,12.12,3.86,.17,1.13,.1,0x332421)
    }
    part(0,16.2,0,6.3,3.15,6.3,0xc89157)
    part(0,18,0,6.92,.5,6.92,0x8f5e3c)
    for(const i of [-1,0,1])part(i*1.47,16.31,3.17,1.07,2.3,.1,0x493425)
  }
  function petrol(m:number,x:number){
    const {part,at,yaw}=lot(m,x)
    part(0,-.58,0,35,1.35,19,0x918374)
    part(0,5.94,0,26,.57,12,0xf4edd5)
    part(0,6.33,0,26.25,.51,12.2,0xb1361c)
    sign(b,10,at(0,6.12,6.14),9,yaw)
    for(const i of [-9,-3,3,9]){
      part(i,3,0,.39,6,.48,0xc8cdd0,steel)
      part(i,.25,0,2,.24,6,0xffbf3b)
      for(const s of [-1,1]){
        part(i,1.34,s*1.9,1.13,2.1,.75,0xc6341d)
        part(i,1.76,s*1.9+.4,.92,.69,.11,0x13232c)
        part(i,1.91,s*1.9+.47,.69,.27,.04,0x88d2ba,glow)
        part(i,5.6,s*3,3,.06,.16,0xffebb8,glow)
      }
    }
    part(15,4,7,.33,9,.33,0x363f3e)
    sign(b,10,at(15,8.32,7),6,yaw+pi/3,1.7)
    house(m,x+Math.sign(x)*17,1)
  }
  function well(m:number,x:number,deck:Deck){
    const {part}=lot(m,x,deck)
    part(0,.31,0,2.8,1.14,2.8,0xb98357,undefined,drum)
    part(0,.9,0,2.95,.24,2.95,0xe5b677,undefined,drum)
    part(0,1.03,0,2.32,.025,2.32,0x284140,undefined,drum)
    for(const i of [-1,1])part(i*1.22,1.8,0,.15,3.65,.15,0x6f402a)
    part(0,3.47,0,3.3,.18,.17,0x53341f)
    part(0,2.7,0,.035,1.63,.035,0x8f6138)
    part(0,1.78,0,.44,.5,.44,0x875939,steel,drum)
  }
  function camp(m:number,x:number,deck:Deck=0){
    const {part,at}=lot(m,x,deck)
    part(0,1,0,9,2.6,9,0x784034,undefined,drum)
    part(0,3.1,0,12,2.7,12,0xe7ba82,undefined,tip)
    part(0,1.1,4.38,2.37,2.23,.28,0x351c18)
    for(const i of [-1,1]){
      b.beam(at(i*4.8,1.85,0),at(i*6.5,-.45,0),.055,.055,0x53351e)
      part(i*.98,1.15,4.52,.25,2.2,.12,0xd17132)
    }
    part(0,.04,5.8,2.6,.08,3.9,0x912a1d)
  }
  petrol(91,-26)
  petrol(3320,28)
  for(const [i,m] of [7850,7870,7890,7910,7930,7950,7970,7990,22,42,62].entries())house(m,29,i%3)
  tower(13,44,0)
  well(33,17,0)
  for(let m=3150;m<3280;m+=21)house(m,-29,Math.floor(rand()*3))
  for(let m=4690;m<4920;m+=29)camp(m,30+rand()*8)
  for(let i=0;i<12;i++)house(3885+19*i,22,i%4,-1)
  for(const m of [3890,3910,3930,3950,4200,4220])house(m,-31,2,-1)
  tower(3982,38,-1);tower(4160,21,-1)
  well(3975,-22,-1);well(4120,14,-1)
  camp(4160,-27,-1);camp(4180,-37,-1)
  for(let i=0;i<60;i++){
    const a=rand()*pi*2
    const p=pool.clone().add(new T.Vector3(Math.cos(a)*(22+rand()*6),0,Math.sin(a)*(54+rand()*19)))
    if(p.x<pool.x+16 && (p.x>pool.x-14 || Math.abs(p.z-pool.z)>31))tree(p,6+rand()*11)
  }
  for(const [a,n] of [[0,11],[3110,14],[4630,12],[7770,13]]){
    for(let j=0;j<n;j++)tree(pos(a+j*13,(j%2?1:-1)*(15+rand()*3)),7+rand()*10)
  }
  for(let m=3890;m<4190;m+=32)tree(pos(m,11+rand()*2,0,-1),8+rand()*6)
}
