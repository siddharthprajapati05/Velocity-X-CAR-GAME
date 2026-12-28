import * as T from 'three'
import type { Deck } from '../nyc/route.ts'
import { pi,ball,drum,random,pos,bearing } from './kit.ts'
import { pool,type Floor } from './land.ts'

// Each joint is posed in the animal's local frame. All actors share three
// instanced draw calls. Hooves and sandals sample the actual sand triangles.
export function desertLife(scene:T.Scene,floor:Floor){
  const mat=new T.MeshStandardMaterial({roughness:.94})
  const tapered=new T.CylinderGeometry(.32,.5,1,10)
  const parts=[ball,drum,tapered].map(g=>{
    const o=new T.InstancedMesh(g,mat,2400)
    o.name='Mirage · animated residents'
    o.frustumCulled=false
    o.count=0
    o.castShadow=o.receiveShadow=true
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(o)
    return o
  })
  const up=new T.Vector3(0,1,0),matrix=new T.Matrix4(),q=new T.Quaternion(),color=new T.Color()
  const scale=new T.Vector3(),delta=new T.Vector3(),mid=new T.Vector3()
  let cx=0,cz=0,cy=0,sn=0,cs=1
  function local(x:number,y:number,z:number){
    return new T.Vector3(cx+x*cs+z*sn,cy+y,cz+z*cs-x*sn)
  }
  function part(type:number,p:T.Vector3,w:number,h:number,d:number,c:number){
    const batch=parts[type]
    const i=batch.count++
    batch.setMatrixAt(i,matrix.compose(p,q,scale.set(w,h,d)))
    batch.setColorAt(i,color.setHex(c))
  }
  function bone(a:T.Vector3,b:T.Vector3,r:number,c:number,type=2){
    delta.subVectors(b,a)
    const h=delta.length()
    q.setFromUnitVectors(up,delta.normalize())
    part(type,mid.copy(a).lerp(b,.5),r,h+.022,r,c)
  }
  function oval(p:T.Vector3,w:number,h:number,d:number,c:number,pitch=0){
    q.setFromEuler(new T.Euler(pitch,Math.atan2(sn,cs),0,'YXZ'))
    part(0,p,w,h,d,c)
  }
  const rand=random(937)
  type Action='walk'|'rest'|'drink'|'shop'|'stroll'
  const actors:{m:number,x:number,deck:Deck,action:Action,angle:number,phase:number,tone:number,range:number}[]=[]
  function actor(m:number,x:number,action:Action,angle:number,range=0,deck:Deck=0){
    actors.push({m,x,deck,action,angle,phase:rand()*6,tone:Math.floor(rand()*4),range})
  }
  for(const [m,x,n] of [[154,24,4],[2785,-25,5],[3136,24,5],[4770,-22,6],[5510,-25,5],[6690,29,6],[7810,-23,4]]){
    for(let i=0;i<n;i++)actor(m+i*4.7,x+rand()*1.4,'walk',x>0?0:pi,24)
  }
  for(const [m,x] of [[47,-18],[72,17],[3220,-16],[4800,18],[7850,17]])actor(m,x,'rest',1)
  for(const m of [3916,3922,3950,4194])actor(m,-18,'rest',.63,0,-1)
  for(const m of [4076,4084,4092,4100])actor(m,-16.3,'drink',-pi/2,0,-1)
  for(const [a,x,n,deck] of [[9,19,6,0],[7860,19,9,0],[3150,-19,11,0],[3900,11,16,-1],[3890,-21,5,-1],[4700,19,7,0]] as const){
    for(let i=0;i<n;i++){
      const walk=i%3===0
      actor(a+i*(deck?11:8),x+(walk?-2:rand()),walk?'stroll':'shop',walk?0:Math.sign(x)*1.25,walk?4:0,deck)
    }
  }
  function camel(action:Action,step:number,tone:number,breath:number){
    const rest=action==='rest',drink=action==='drink'
    const fur=[0xb57843,0xd9a96a,0x966339,0xc78948][tone],dark=0x583726
    const y=(rest?.56:1.52)+.022*Math.cos(step*2)+.018*breath
    oval(local(0,y,0),.76,.92,1.93,fur)
    oval(local(0,y+.42,-.04),.61,.83,1.05,fur,-.19)
    oval(local(0,y+.68,-.09),.38,.4,.53,fur)
    for(const side of [-1,1])for(const end of [-1,1]){
      const phase=step+(side>0?pi:0)+(end>0?.42:0)
      const lift=action==='walk'?Math.max(0,Math.cos(phase)):0
      const travel=action==='walk'?Math.sin(phase)*.33:0
      const z=end*.63
      const hip=local(.2*side,y,z)
      const foot=local(.24*side,0,z+(rest?-end*.44:travel))
      foot.y=floor(foot.x,foot.z)+.062+.16*lift
      const knee=local(.23*side,rest?.15:.72+.09*lift,z+travel*.52+(rest?end*.25:end*(.11+.14*lift)))
      const ankle=foot.clone().add(new T.Vector3(-sn*.07,.14,-cs*.07))
      oval(hip,.34,.63,.47,fur)
      bone(hip,knee,.25,fur)
      oval(knee,.14,.17,.17,fur)
      bone(knee,ankle,.116,fur)
      bone(ankle,foot,.093,dark)
      oval(foot,.16,.1,.26,0x654632)
    }
    const head=local(.035*breath,drink?.24+breath*.045:y+1.08+breath*.055,drink?1.77:1.57)
    const neck=new T.CatmullRomCurve3([local(0,y,.48),local(0,y-.12,.93),
      local(0,drink?.81:y+.37,1.24),head])
    const joints=neck.getPoints(8)
    for(let j=1;j<joints.length;j++)bone(joints[j-1],joints[j],.45-.032*j,fur,1)
    const headPoint=(x:number,h:number,d:number)=>head.clone().add(new T.Vector3(cs*x+sn*d,h,cs*d-sn*x))
    oval(head,.25,.29,.4,fur)
    oval(headPoint(0,drink?-.15:-.065,.21),.22,.2,.34,0xbc9169,drink?.82:.27)
    for(const s of [-1,1]){
      oval(headPoint(.105*s,.124,-.077),.088,.14,.064,dark,-.52)
      oval(headPoint(.118*s,.011,.058),.032,.037,.052,0x201710)
      oval(headPoint(.073*s,drink?-.17:-.073,.338),.032,.027,.05,dark)
    }
    const tail=local(.11*breath,y-.48,-1.03)
    bone(local(0,y+.1,-.8),tail,.057,fur)
    oval(tail,.08,.23,.085,dark)
  }
  function person(walk:boolean,step:number,tone:number,breath:number){
    const robe=[0xffedcf,0x26434a,0xb07b52,0xe8e6db][tone]
    const skin=[0xa4643b,0x81442e,0xbd794b,0x955632][tone]
    const y=1.42+(walk?.024*Math.cos(2*step):0)
    bone(local(0,.23,0),local(0,y,0),.53,robe)
    oval(local(0,y,0),.47,.21,.3,robe)
    oval(local(0,y+.194,0),.197,.269,.215,skin)
    oval(local(0,y+.289,-.01),.24,.124,.245,tone===2?0x953432:0xf5e9d7)
    oval(local(0,y+.178,-.078),.24,.306,.127,tone===2?0x953432:0xf5e9d7)
    oval(local(0,y+.269,0),.252,.051,.259,0x2c2725)
    for(const s of [-1,1]){
      const move=walk?Math.sin(step)*s:0
      const foot=local(s*.104,0,.18*move)
      foot.y=floor(foot.x,foot.z)+.049+(walk?.062*Math.max(0,s*Math.cos(step)):0)
      bone(local(s*.11,.52,0),foot,.116,robe)
      oval(foot,.11,.085,.245,0x402419)
      const elbow=local(.256*s,y-.27,-.092*move)
      const wrist=local(.25*s,y-(walk?.56:.33+.126*breath),walk?.06-.148*move:.26)
      bone(local(.176*s,y,0),elbow,.145,robe)
      bone(elbow,wrist,.115,robe)
      oval(wrist,.079,.122,.084,skin)
    }
  }
  return (time:number,eye:T.Vector3)=>{
    for(const batch of parts)batch.count=0
    for(const a of actors){
      const walking=a.action==='walk'
      const t=time*(walking?.057:.27)+(walking?0:a.phase)
      // Follow a narrow oval so the animal turns with its direction of travel.
      const heading=a.angle===pi?-1:1
      const width=a.range?(walking?1.48:.38):0
      const m=a.m+Math.sin(t)*a.range*heading
      const p=pos(m,a.x+Math.cos(t)*width*heading,0,a.deck)
      if(p.distanceTo(eye)>155)continue
      if(a.action==='drink'){
        const shore=Math.sqrt(1-((p.z-pool.z)/47)**2)
        p.x=pool.x-19*shore-1.5
      }
      const turn=width?Math.atan2(-width*Math.sin(t),a.range*Math.cos(t)):0
      const angle=bearing(m,a.deck)+a.angle+turn
      cx=p.x;cz=p.z;cy=floor(cx,cz);cs=Math.cos(angle);sn=Math.sin(angle)
      const leg=Math.floor(t/pi+.5)
      const travelled=(2*leg+Math.sin(t-leg*pi))*a.range
      const phase=a.phase+travelled*(walking?3.05:5.45)
      const pulse=Math.sin(time*1.6+a.phase)
      if(a.action==='shop'||a.action==='stroll')person(a.action==='stroll',phase,a.tone,pulse)
      else camel(a.action,phase,a.tone,pulse)
    }
    for(const mesh of parts){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.visible=mesh.count>0
    }
  }
}
