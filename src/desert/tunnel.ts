import * as T from 'three'
import { tunnelStart as start,tunnelEnd as end } from './route.ts'
import { pos,bearing,pi,steel,glow,drum,sweep,type Batch,type Signs } from './kit.ts'

export function tunnel(scene:T.Scene,b:Batch,sign:Signs,stone:T.Texture){
  const concrete=new T.MeshStandardMaterial({color:0x536779,metalness:.44,roughness:.36,side:T.DoubleSide})
  const stoneWall=new T.MeshStandardMaterial({map:stone,side:T.DoubleSide})
  const glass=new T.MeshStandardMaterial({color:0x203448,roughness:.21,metalness:.5,side:T.DoubleSide})
  const colors=[0x25ecff,0xffae35]
  const arch=(a:number)=>[12.7*Math.sin(a),3.7+6.4*Math.cos(a)]
  const shell=[[-12.7,-.3],...Array.from({length:33},(_,i)=>arch(pi*(i/32-.5))),[12.7,-.3]]
  const lights=colors.map(color=>new T.MeshBasicMaterial({color,side:T.DoubleSide}))
  const fans:T.Group[]=[]
  const rotor=new T.BoxGeometry(.23,.077,.64)
  const ring=new T.TorusGeometry(.78,.14,8,24)
  const metal=new T.MeshStandardMaterial({color:0x95aabd,metalness:.48})
  const top=(m:number,x:number)=>15+Math.pow(Math.sin((m-start)*pi/1000),.52)*
    (104+13*Math.cos(m*.043)+18*Math.sin(m*.017+x*.05))+6*Math.sin(x*.13+m*.017)**2
  // Share all the roof samples with each portal. Include the arch vertices
  // too, so the rock meets both the lining and the skyline without cracks.
  const lip=[[-120,-10],[-50,-8],[-24,-5],...shell,[24,-5],[50,-8],[120,-10]]
  const columns=[...new Set([...Array.from({length:49},(_,i)=>i*5-120),...lip.map(([x])=>x)])].sort((a,b)=>a-b)
  const contour=lip.slice()
  for(const x of columns){
    const i=contour.findIndex(([u])=>u>=x)
    if(contour[i][0]===x)continue
    const [a,b]=contour[i-1],[u,v]=contour[i]
    contour.splice(i,0,[x,b+(v-b)*(x-a)/(u-a)])
  }
  const roofHeight=(t:number,x:number)=>{
    const f=Math.max(0,(Math.abs(x)-48)/72)
    return top(t,x)*(1-f)-10*f
  }
  for(let m=start;m<end;m+=100){
    sweep(scene,'Tunnel lining',m,m+100,0,shell,concrete,2).layers.enable(1)
    for(const [i,s] of [-1,1].entries()){
      const x=s*12.55
      sweep(scene,'Ceramic cladding',m,m+100,0,[[x,0],[x,3.4]],glass,2).layers.enable(1)
      const led=lights[i]
      for(const h of [.95,3.34]){
        sweep(scene,'Continuous LED',m,m+100,0,[[x-s*.04,h],[x-s*.04,h+.105]],led,2).layers.enable(1)
      }
      for(const u of [.44,.87]){
        sweep(scene,'Vault lights',m,m+100,0,[arch(u*s),arch((u+.025)*s)].map(([x,y])=>[x*.978,y-.13]),led,2).layers.enable(1)
      }
    }
    const geo=new T.BufferGeometry()
    const v:number[]=[],uv:number[]=[],ix:number[]=[]
    function vertex(t:number,x:number,y:number,u:number,w:number){
      const p=pos(t,x,y)
      v.push(p.x,p.y,p.z);uv.push(u/23,w/19)
    }
    for(let t=m;t<=m+100;t+=5){
      for(const x of columns){
        const k=v.length/3,j=k-columns.length
        vertex(t,x,roofHeight(t,x),x,t)
        if(t>m && x>-120)ix.push(j-1,k-1,j,j,k-1,k)
      }
    }
    for(const t of [start,end]){
      if(t!==m && t!==m+100)continue
      for(const [i,[x,y]] of contour.entries()){
        const k=v.length/3
        const high=roofHeight(t,x)
        vertex(t,x,y,x,y)
        vertex(t,x,high,x,high)
        if(i)ix.push(k-2,k-1,k,k,k-1,k+1)
      }
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(ix);geo.computeVertexNormals()
    const roof=new T.Mesh(geo,stoneWall)
    roof.name='Sandstone massif'
    roof.castShadow=roof.receiveShadow=true
    scene.add(roof)
  }
  for(let m=start;m<=end;m+=8){
    const yaw=bearing(m)
    const heavy=(m-start)%40===0
    const depth=heavy?.52:.14
    for(let i=1;i<shell.length;i++){
      const [x,y]=shell[i-1],[u,v]=shell[i]
      b.beam(pos(m,x,y),pos(m,u,v),depth,depth,heavy?0x303e50:0x475766,steel)
    }
    for(const [i,s] of [-1,1].entries()){
      b.beam(pos(m,s*.12,9.72),pos(m+1.7,s*4.4,9.32),.11,.11,colors[i],glow)
      b.put(pos(m,s*12.31,.56),.3,1.13,.28,0x70818a,steel,undefined,yaw)
      if(heavy && m>start && m<end){
        b.put(pos(m,s*12.25,1.85),.45,3.7,2.8,0x0b383e,steel,undefined,yaw)
        for(const t of [m-1.35,m+1.35])b.put(pos(t,s*11.96,1.86),.1,3.75,.1,0x50ffad,glow)
        sign(b,7,pos(m,s*11.92,3.34),2.65,yaw-s*pi/2,.66)
      }
    }
    if((m-start)%80===0){
      b.put(pos(m,0,7.68),18,.95,.39,0x182631,steel,undefined,yaw)
      sign(b,6,pos(m-.23,0,7.7),17.6,pi+yaw,1.02)
      for(const x of [-7.6,7.6])b.beam(pos(m,x,7.6),pos(m,x,9.2),.1,.1,0x68828e)
    }
    if((m-start)%80===40){
      for(const x of [-4.7,4.7]){
        const g=new T.Group()
        g.position.copy(pos(m,x,8.52))
        g.rotation.y=yaw
        const housing=new T.Mesh(ring,metal)
        g.add(housing)
        const blade=new T.Group()
        for(let j=0;j<6;j++){
          const a=j*pi/3
          const mesh=new T.Mesh(rotor,metal)
          mesh.rotation.set(pi/2,0,a,'ZXY')
          mesh.position.set(-Math.sin(a)*.36,Math.cos(a)*.36,0)
          blade.add(mesh)
        }
        g.add(blade);scene.add(g);fans.push(blade)
        b.put(pos(m,x,9.47),.25,.76,.18,0x677179)
      }
    }
  }
  for(const t of [start,end]){
    for(let i=1;i<shell.length;i++){
      const [x,y]=shell[i-1],[u,v]=shell[i]
      b.beam(pos(t,x*1.065,y*1.08),pos(t,u*1.065,v*1.08),1.65,1.65,0x544c43)
      b.beam(pos(t+(t===start?-1:1),x,y),pos(t+(t===start?-1:1),u,v),.21,.21,colors[+(x>0)],glow)
    }
  }
  return (time:number)=>{for(const f of fans)f.rotation.z=time*6.5}
}
