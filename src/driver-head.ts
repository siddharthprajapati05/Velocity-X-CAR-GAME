import * as T from 'three'
import { combine,loft,part,surface } from './driver-mesh.ts'

const {lerp,smoothstep}=T.MathUtils
const {cos,sin,PI}=Math

// Measurements in mm from eye level and the ear axis. Each ring gives
// height, half breadth, forward and rear limits. Taper the mandible toward
// the chin instead of projecting the beard onto the underside of the jaw.
const sections=[
  [-104, 0, 85, 85],[-102,17, 99, 62],[-96,32,105, 33],[-88,46,106, 12],
  [-80,56,104,-10],[-72,62,101,-25],[-60,66,103,-44],[-48,68,103,-61],
  [-34,70,100,-74],[-19,72, 98,-84],[ -8,73, 95,-89],[  0,73, 94,-92],
  [ 12,74, 99,-94],[ 21,75,101,-94],[ 35,76, 97,-93],[ 51,77, 94,-89],
  [ 67,78, 94,-82],[ 81,79, 98,-74],[ 95,73, 94,-61],[108,61, 81,-44],
  [117,44, 66,-25],[123,25, 47, -4],[126, 0, 23, 23]
]

function section(i:number,t:number,k:number){
  const b=sections[i][k],c=sections[i+1][k]
  const a=sections[Math.max(i-1,0)][k],d=sections[Math.min(i+2,sections.length-1)][k]
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}

// Project the portrait straight onto the central features and blend into
// the side photograph across the outer cheek. Both use 1254 px references.
function headGeometry(){
  const columns=96,steps=4,rows=(sections.length-1)*steps
  const profile:number[]=[]
  const g=surface(columns,rows,(u,v,p,uv)=>{
    const r=v*(sections.length-1),i=Math.min(Math.floor(r),sections.length-2)
    const ring=(k:number)=>section(i,r-i,k)
    const h=ring(0),breadth=ring(1),front=ring(2),back=ring(3)
    const angle=(u-.5)*2*PI,f=cos(angle)
    const x=breadth*sin(angle),ax=Math.abs(x)
    const bulge=(cx:number,cy:number,w:number,height:number)=>
      Math.exp(-(((ax-cx)/w)**2+((h-cy)/height)**2))
    const mid=(front+back)/2
    const flatter=.31*smoothstep(h,-98,-60)*(1-smoothstep(h,40,83))
    const depth=mid+(front-mid)*f*(1+flatter*Math.max(0,1-f*f)*smoothstep(f,0,.65))
    const nose=10*bulge(0,-16,9,25)+14*bulge(0,-31,12,10)
      +7*bulge(13,-35,5,5)-3*bulge(9,-39,4,2.5)
    const eyes=-6*bulge(31,1,19,9)+2*bulge(31,0,13,4)+3*bulge(33,12,22,6)
    const mouth=3.4*bulge(0,-55,24,4)+4.6*bulge(0,-64,20,4)
      -2*bulge(0,-60,23,1.5)-2*bulge(0,-73,18,5)
    const features=nose+eyes+mouth+5*bulge(43,-17,19,15)+2*bulge(0,-89,20,9)
    const crown=smoothstep(h,51,88)*(1-smoothstep(h,110,126))
    const wave=crown*(1.1*sin(23*angle+h*.085)+.65*cos(37*angle+h*.11))
    const z=depth+features*smoothstep(f,.35,.8)+f*wave
    const y=h+crown*(wave-.075*x)+.085*x*smoothstep(h,78,120)
    p.set(x+wave*sin(angle)-4*crown,y,z).multiplyScalar(.001)

    const hair=smoothstep(y,54,79)
    const faceX=640-4.56*x-9*smoothstep(-y,67,104)
    const faceY=615-5.16*y
    uv.set(lerp(faceX,628-4.8*x,hair)/1254,1-lerp(faceY,318-4.14*(h-60),hair)/1254)
    const side=1-smoothstep(f,.33,.69)
    // Keep the ear on its own shell. Underneath, use neighbouring skin and
    // sideburns, with the nape continuing around the back of the skull.
    const sideY=608-4.86*h+62*smoothstep(h,94,126)
    let sideX=705-4.92*z
    const earBand=smoothstep(sideY,513,600)*(1-smoothstep(sideY,780,852))
    sideX-=earBand*54*smoothstep(sideX,592,682)*(1-smoothstep(sideX,695,772))
    sideX+=earBand*32*smoothstep(sideX,730,804)*(1-smoothstep(sideX,804,930))
    const nape=1-smoothstep(h,-75,0)
    sideX-=smoothstep(sideX,863,1170)*(118+120*nape+95*smoothstep(h,62,117))
    profile.push(sideX/1254,1-sideY/1254,side)
    return (.86-.11*side-.18*smoothstep(-h,82,105))*(1+.055*wave)
  })
  g.setAttribute('sidePortrait',new T.Float32BufferAttribute(profile,3))
  const normal=g.getAttribute('normal')
  const n=new T.Vector3(),other=new T.Vector3()
  for(let row=0;row<=rows;row++){
    const first=row*(columns+1),last=first+columns
    if(row===0 || row===rows){
      for(let k=first;k<=last;k++)normal.setXYZ(k,0,row===0?-1:1,0)
    }else{
      n.fromBufferAttribute(normal,first).add(other.fromBufferAttribute(normal,last)).normalize()
      for(const k of [first,last])normal.setXYZ(k,n.x,n.y,n.z)
    }
  }
  // Shared vertices and normals at the material boundary prevent a line
  // across the forehead as the head turns under the track lighting.
  const start=17*steps*columns*6
  const hair=new T.BufferGeometry().setIndex(g.index)
  for(const [key,attribute] of Object.entries(g.attributes))hair.setAttribute(key,attribute)
  hair.setDrawRange(start,g.index!.count-start)
  g.setDrawRange(0,start)
  return {face:g,hair}
}

function portraitMaterial(front?:T.Texture,profile?:T.Texture){
  const material=new T.MeshStandardMaterial({
    map:front??null,color:front?0xffffff:0xb97553,vertexColors:true,roughness:.82
  })
  if(front && profile)material.onBeforeCompile=shader=>{
    shader.uniforms.profileMap={value:profile}
    const link='varying vec3 vSidePortrait;\n'
    shader.vertexShader=link+'attribute vec3 sidePortrait;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nvSidePortrait=sidePortrait;')
    shader.fragmentShader=link+'uniform sampler2D profileMap;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
        vec3 faceColor=texture2D(map,vMapUv).rgb;
        vec3 sideColor=texture2D(profileMap,vSidePortrait.xy).rgb;
        diffuseColor.rgb*=mix(faceColor,sideColor,vSidePortrait.z);`)
  }
  return material
}

export function driverHead(body:T.Group,portrait?:T.Texture,profile?:T.Texture){
  const head=new T.Group()
  head.name='Driver head'
  body.add(head)
  head.position.set(0,.705,.016)
  const {face,hair}=headGeometry()
  part(head,face,portraitMaterial(portrait,profile)).name='Driver face'
  const locks=portraitMaterial(portrait,profile)
  locks.roughness=.72
  if(!portrait)locks.color.setHex(0x271f1d)
  part(head,hair,locks).name='Swept hair'
  const ears=[-1,1].map(side=>surface(24,16,(u,v,p,uv)=>{
    const a=(u-.5)*2*PI,b=(v-.5)*PI
    const w=sin(a)*cos(b),h=sin(b),d=cos(a)*cos(b)
    const z=19*d-7*h-5
    const rim=2.3*Math.exp(-(((d*d+h*h-.72)/.19)**2))
    p.set(side*(73+4*h+rim)+10*w+side*2*d,30*h-15,z).multiplyScalar(.001)
    uv.set((742-85*d+25*h+16*side*w)/1254,1-(688-133*h)/1254)
    return .72
  }))
  combine(head,ears,new T.MeshStandardMaterial({map:profile??null,color:profile?0xffffff:0xb97553,vertexColors:true,roughness:.85}))
  // Keep the track's coarse shadow grid off the close-up. Use a smooth
  // falloff into the collar and under the chin, retaining directional light.
  const neck=loft([[.54,.064,.063],[.588,.059,.06],[.607,.055,.056],[.625,.052,.055],[.686,.058,.06]])
  const {uv,color}=neck.attributes
  for(let i=0;i<uv.count;i++){
    const t=uv.getY(i)
    const shade=.76-.35*smoothstep(t,.43,.85)-.28*(1-smoothstep(t,.27,.43))
    color.setXYZ(i,shade,shade,shade)
    uv.setXY(i,(422+65*sin(uv.getX(i)*2*PI))/1254,1-(726-57*t)/1254)
  }
  part(body,neck,new T.MeshStandardMaterial({map:profile??null,color:profile?0xefe5e0:0xb97553,vertexColors:true,roughness:.86}))
  return head
}
