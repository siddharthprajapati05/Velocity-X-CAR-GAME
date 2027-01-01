import * as T from 'three'
import { type District, ball, box, drum, pi, plane, solid } from '../nyc/kit.ts'
import { crossingAt, heightAt } from './route.ts'
import { point } from './road.ts'

const lacquer=0xb72f17, timber=0x502d20, tile=0x363c44, brass=0xc0954b

// A square hipped roof with a concave profile and raised corner tiles.
function eaves(){
  const xyz:number[]=[],indices:number[]=[]
  const n=12
  for(let side=0;side<4;side++){
    const angle=side*pi/2
    for(let j=0;j<=6;j++)for(let i=0;i<=n;i++){
      const t=j/6,u=i*2/n-1,r=.5-.475*t,k=xyz.length/3
      xyz.push(r*(u*Math.cos(angle)+Math.sin(angle)),t*t+.21*(1-t)*u**6,
        r*(Math.cos(angle)-u*Math.sin(angle)))
      if(i<n && j<6)indices.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
const roof=eaves()
const ceramic=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.62})
ceramic.name='Kawara roofs'

export function pagoda(b:District,m:number,x:number){
  const base=heightAt(m)
  // Keep each tier rigid, including where the centreline begins to curve.
  const origin=point(m,x)
  const block=(dx:number,dz:number,y:number,w:number,h:number,d:number,c:number,geo:T.BufferGeometry=box)=>{
    const pose=new T.Matrix4().makeScale(w,h,d).setPosition(origin.x+dx,base+y,origin.z+dz)
    b.add(geo,geo===roof?ceramic:solid,pose,c)
  }
  b.lod(700)
  block(0,0,-1,21,5,21,0x736f64)
  block(0,0,1.5,22,.6,22,0xafa795)
  for(let i=0;i<5;i++){
    const y=1.8+5.75*i,w=11-i*1.18
    block(0,0,y+2.4,w,4.8,w,0xf1e3c8)
    block(0,0,y+.14,w+2,.4,w+2,lacquer)
    block(0,0,y+4.2,w+3,.92,w+3,0x842418)
    block(0,0,y+4.6,w+4,.28,w+4,lacquer)
    for(const s of [-1,1]){
      block(0,s*w*.5,y+2.1,w*.42,3.7,.18,timber)
      block(s*w*.5,0,y+2.1,.18,3.7,w*.42,timber)
      for(const h of [.65,1.4,3.7]){
        block(0,s*(w*.5+.86),y+h,w+1.82,.12,.14,lacquer)
        block(s*(w*.5+.86),0,y+h,.14,.12,w+1.82,lacquer)
      }
      for(let j=-2;j<=2;j++){
        block(j*w/4,s*w*.5,y+2.1,.43,4.2,.43,lacquer,drum)
        block(s*w*.5,j*w/4,y+2.1,.43,4.2,.43,lacquer,drum)
      }
    }
    const span=w+7
    block(0,0,y+4.69,span,3.95,span,tile,roof)
    block(0,0,y+4.46,span-.14,3.96,span-.14,0x64291e,roof)
  }
  block(0,0,37,.34,9,.34,0x474542,drum)
  for(let j=0;j<9;j++)block(0,0,34+j*.52,2-j*.13,.18,2-j*.13,brass,drum)
  block(0,0,41.6,.66,1.3,.66,brass,ball)
}

export function torii(b:District,m:number,x:number){
  b.lod(620)
  const y=crossingAt(m)?.lake?0:heightAt(m)
  for(const s of [-1,1]){
    b.put(m,x+s*4,y+4,.88,12,.88,lacquer,solid,drum,0,0,s*.045)
    b.put(m,x+s*4.2,y-.32,1.15,3.5,1.15,0x302c2a,solid,drum)
    b.put(m,x+s*4,y+8.94,1.36,.37,1.36,0x2b2321,solid,drum)
    b.put(m,x+s*5.97,y+9.77,3.46,.79,1.03,lacquer,solid,box,0,0,s*.155)
    b.put(m,x+s*5.97,y+10.29,3.62,.3,1.24,0x272626,solid,box,0,0,s*.155)
  }
  b.put(m,x,y+9.52,8.64,.82,1.03,lacquer)
  b.put(m,x,y+10.04,8.59,.3,1.24,0x272626)
  b.put(m,x,y+7.04,12,.62,.65,lacquer)
  b.put(m,x,y+8.23,1.58,2.12,.78,brass)
  b.put(m,x,y+8.23,1.36,1.94,.84,0x22232a)
}

export function shops(texture:T.Texture){
  const facades=Array.from({length:4},(_,i)=>{
    const panel=plane.clone(),uv=panel.attributes.uv
    for(let k=0;k<4;k++)uv.setXY(k,(i%2+.015+.97*uv.getX(k))/2,(Math.floor(i/2)+.025+.95*uv.getY(k))/2)
    return panel
  })
  const wood=new T.MeshBasicMaterial({map:texture})
  wood.name='Timber shops'
  return (b:District,m:number,s:number,rand:()=>number)=>{
    const y=heightAt(m),x=(21+rand()*1.5)*s,w=11+rand()*2,h=5.9+rand()
    b.lod(450)
    b.put(m,x,y+h*.5-.44,9,h+.92,w,timber)
    b.put(m,x-s*4.52,y+h/2,w,h,1,0xffffff,wood,facades[Math.floor(rand()*4)],-s*pi/2)
    for(const k of [-1,1]){
      b.put(m+k*(w/2+.02),x,y+h*.72,8.7,h*.46,.04,0xdac8ad)
      b.put(m+k*(w/2+.06),x,y+h*.52,9.1,.18,.15,timber)
      for(let j=-3;j<=3;j++)b.put(m+k*(w/2+.08),x+1.4*j,y+h*.72,.15,h*.47,.13,timber)
    }
    b.put(m,x,y+h,11,3,w+1,tile,ceramic,roof)
    b.put(m,x,y+h+2.98,.52,.31,w*.38,tile)
    b.put(m,x-s*5,y+h*.6,1.42,.18,w+.24,tile,solid,box,0,0,s*.27)
    b.put(m,x-s*5,y-.15,2,.51,w+.19,0x827972)
    for(const k of [-1,1]){
      b.put(m+k*w*.46,x-s*4.85,y+h/2,.23,h,.23,timber)
      b.put(m+k*w*.33,x-s*5.45,y+2.74,.54,.91,.54,0xd93a1b,solid,ball)
      for(const d of [-1,1])b.put(m+k*w*.33,x-s*5.45,y+2.74+d*.41,.33,.126,.33,0x331e1a,solid,drum)
    }
  }
}

// Utility lines sag between the concrete poles along the old shopping street.
export function wires(b:District,m:number,last:boolean){
  b.lod(320)
  const y=heightAt(m)
  b.put(m,14.3,y+5.6,.27,11.4,.27,0x8a8780,solid,drum)
  b.put(m,14.3,y+10.4,3.2,.16,.16,0x54545a)
  b.put(m,14.7,y+8.4,.7,1.25,.7,0x7d8381,solid,drum)
  if(last)return
  for(const x of [13.1,14.3,15.5]){
    const wire=(t:number)=>point(m+t*48,x,10.52-3.6*t*(1-t))
    for(let j=0;j<6;j++)b.beam(wire(j/6),wire((j+1)/6),.033,.033,0x302f34)
  }
}
