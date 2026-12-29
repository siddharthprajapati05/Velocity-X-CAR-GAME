import * as T from 'three'
import { combine,loft,part,surface } from './driver-mesh.ts'

const {lerp,smoothstep}=T.MathUtils
const {cos,sin,PI}=Math

// Horizontal sections through the jaw, cheekbones, temples and skull.
// First column is the Home portrait row, then half breadth, front and back
// in millimetres from the ear axis. The last column follows the face center.
const sections=[
  [306,  0,  61,  61,404],
  [303, 28,  85,  34,405],
  [295, 44,  93,   5,406],
  [280, 57,  91, -26,408],
  [263, 66,  92, -50,410],
  [248, 69,  94, -68,413],
  [225, 70,  92, -83,418],
  [201, 76,  91, -96,421],
  [175, 75,  87,-101,423],
  [153, 74,  95,-101,426],
  [123, 76,  94, -96,430],
  [ 96, 73,  87, -85,432],
  [ 69, 61,  67, -67,434],
  [ 48, 39,  43, -41,435],
  [ 37,  0,   0,   0,435]
]

function portraitUV(uv:T.Vector2,x:number,y:number){
  uv.set(x/1024,1-y/1536)
}

function faceGeometry(){
  return surface(96,70,(u,v,p,uv)=>{
    const row=v*(sections.length-1)
    const i=Math.min(Math.floor(row),sections.length-2)
    const [py,breadth,front,back,center]=sections[i].map((a,j)=>lerp(a,sections[i+1][j],row-i))
    const angle=(u-.5)*2*PI, facing=cos(angle)
    const x=breadth*sin(angle),ax=Math.abs(x)
    const y=(175-py)*.842
    const bulge=(cx:number,cy:number,w:number,h:number)=>
      Math.exp(-(((ax-cx)/w)**2+((py-cy)/h)**2))
    // Flatter across the cheeks, with inset orbits and a distinct bridge,
    // tip, nostrils, upper lip and chin visible as the head turns.
    const depth=front*Math.max(0,facing)**.74
      +12*bulge(0,196,10,32)+15*bulge(0,216,13,12)+7*bulge(12,221,6,6)
      -5*bulge(32,174,18,11)+4*bulge(35,155,24,9)+6*bulge(43,201,20,18)
      +4*bulge(0,246,26,5)+4*bulge(0,257,19,5)-3*bulge(0,270,21,6)
    const jaw=smoothstep(py,219,302)
    const z=facing>=0?depth:Math.min(0,back)*-facing
    p.set(x,y+jaw*16*(1-facing)*smoothstep(306-py,0,8)+9*smoothstep(py,296,306),z+Math.max(0,back)*(1-Math.max(0,facing))).multiplyScalar(.001)

    // Narrow the part of the scalp under the hair, leaving the temples
    // and the shape of the exposed forehead intact.
    const crown=smoothstep(y,16+39*smoothstep(facing,.18,.94),72)
    p.x*=1-.167*crown
    p.z*=1-.172*crown

    // Correct the portrait's tilt. Its near cheek also supplies the skin
    // behind the far temple so the cutout's transparent border never shows.
    const temple=smoothstep(ax,42,74)
    const offset=-x*lerp(1.148,x>0?1.14:.924,temple)
    const edge=lerp(x>0?356:472,x>0?391:418,smoothstep(py,244,305))
    const side=1-smoothstep(facing,.16,.58)
    const tx=lerp(center+offset,edge,side)
    const ty=lerp(py+.145*(tx-center),Math.max(200,py-7),side)
    portraitUV(uv,tx,ty)
    return .94-.24*side-.21*jaw-.20*temple
  })
}

function hairGeometry(){
  // The hairline drops behind the ears. The crown sweeps back from a
  // higher forelock, with irregular ridges following the direction of growth.
  return surface(96,32,(u,v,p,uv)=>{
    const a=(u-.5)*2*PI,x=sin(a),z=cos(a)
    const front=smoothstep(z,.21,.92)
    const fade=smoothstep(z,-.7,.09)
    const line=-.055+.072*fade+.041*front+.002*sin(7*a)+.002*cos(12*a)
    const t=lerp(Math.asin(line/.122),PI/2,v)
    const lift=smoothstep(v,0,.29)
    const wave=sin(31*a+v*6)+.58*sin(53*a-v*11)+.3*sin(67*a+v*9)
    const volume=lift*(.007+.013*front+.0022*wave)
    const radius=cos(t)*lerp(.83,1,smoothstep(v,0,.095))
    p.set(x*radius*(.085+volume)-.008*v,
      (.123+volume*radius)*sin(t)+(.004-.012*x)*front*lift*radius,
      z*radius*(.107+volume)-.002+.008*front*lift)
    // Use only hair from the original portrait, including its highlights.
    const px=423-95*x*radius+6*sin(5*v)
    const py=lerp(92,22,smoothstep(v,0,.88))+12*x*x-6*x
    portraitUV(uv,px,py)
    return lerp(.41,.84,lift)*(.88+.086*wave)
  })
}

export function driverHead(body:T.Group,portrait?:T.Texture){
  const head=new T.Group()
  head.name='Driver head'
  body.add(head)
  head.position.set(0,.705,.016)
  const skin=new T.MeshStandardMaterial({
    map:portrait??null,color:portrait?0xffffff:0xb97553,vertexColors:true,roughness:.86
  })
  part(head,faceGeometry(),skin).name='Driver face'
  const ears=[-1,1].map(side=>surface(24,16,(u,v,p,uv)=>{
    const a=(u-.5)*2*PI,b=(v-.5)*PI
    const w=sin(a)*cos(b),h=sin(b)
    p.set(side*.076+.012*w,.028*h-.006,.015*cos(a)*cos(b)-.006*h-.007)
    portraitUV(uv,319-12*cos(a)*cos(b),176-32*h)
    return .68
  }))
  combine(head,ears,skin)
  const hair=new T.MeshStandardMaterial({
    map:portrait??null,color:portrait?0xffffff:0x271f1d,roughness:.68,vertexColors:true
  })
  part(head,hairGeometry(),hair).name='Swept hair'
  part(body,loft([[.54,.067,.064],[.588,.061,.061],[.625,.053,.055],[.686,.061,.064]]),
    new T.MeshStandardMaterial({color:0x955c42,roughness:.86}))
  return head
}
