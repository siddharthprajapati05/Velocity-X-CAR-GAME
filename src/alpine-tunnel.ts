import * as T from 'three'
import { TUNNEL_ENTRY_Z, TUNNEL_EXIT_Z, TUNNEL_LENGTH, TUNNEL_X } from './trial-route.ts'

// The roof springs from vertical side walls above the guardrails.
const radius=12.35, spring=3.1, rise=6.1
const arch=Array.from({length:41},(_,i)=>{
  const angle=Math.PI*i/40
  return new T.Vector2(radius*Math.cos(angle),spring+rise*Math.sin(angle))
})

function portalSign() {
  if (typeof globalThis.document?.createElement!=='function') return
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=176
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#f6fbff'
  ctx.fillRect(0,0,1536,176)
  ctx.fillStyle='#124d41'
  ctx.fillRect(7,7,1522,162)
  ctx.fillStyle='#ffffff'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold 94px Arial, sans-serif'
  ctx.fillText('ATAL PASS TUNNEL',572,94)
  ctx.fillRect(1110,27,4,122)
  ctx.font='bold 78px Arial, sans-serif'
  ctx.fillText('1 km',1310,94)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// Snow-covered rock spreading out from the concrete cut at each portal.
function ridge(group:T.Group) {
  const mesh=new T.PlaneGeometry(1,1,64,200)
  const p=mesh.getAttribute('position')
  const colors:number[]=[]
  const rock=new T.Color(0x48576b), snow=new T.Color(0xe2effa)
  for(let i=0;i<p.count;i++){
    const u=2*p.getX(i), m=(0.5-p.getY(i))*TUNNEL_LENGTH
    const ramp=T.MathUtils.smoothstep(Math.min(m,TUNNEL_LENGTH-m),0,95)
    const x=u*(21+83*ramp)
    const grain=Math.sin(1.7*x+0.21*m)*Math.cos(0.87*x-1.2*m)
    const height=13.1+ramp*(45+9*Math.sin(m*.048)+7*Math.sin(m*.101+x*.08)+grain*4)
    const y=height*(1-T.MathUtils.smoothstep(Math.abs(u),0.76-0.55*ramp,1))-2.5*Math.abs(u)**6
    p.setXYZ(i,-x,y,-m)
    rock.clone().lerp(snow,T.MathUtils.smoothstep(y+grain*6,11,30)).multiplyScalar(0.86+grain*0.14).toArray(colors,i*3)
  }
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh.computeVertexNormals()
  const mountain=new T.Mesh(mesh,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}))
  mountain.name='Pass ridge'
  group.add(mountain)
}

export function alpineTunnel(scene:T.Scene) {
  const group=new T.Group()
  group.name='Atal Pass Tunnel'
  group.position.set(TUNNEL_X,0,TUNNEL_ENTRY_Z)
  scene.add(group)
  ridge(group)
  const face=new T.Shape()
  face.moveTo(radius,-0.6)
  for (const p of arch) face.lineTo(p.x,p.y)
  face.lineTo(-radius,-0.6)
  face.lineTo(-18,-0.6)
  face.lineTo(-16,13.4)
  face.lineTo(16,13.4)
  face.lineTo(18,-0.6)
  face.closePath()
  const surround=new T.ExtrudeGeometry(face,{depth:2.5,bevelEnabled:false})
  const concrete=new T.MeshStandardMaterial({color:0x93a0ab})
  const sign=portalSign()
  const board=new T.MeshBasicMaterial({map:sign??null,color:sign?0xffffff:0x124d41})
  const steel:T.Matrix4[]=[], lights:T.Matrix4[]=[], amber:T.Matrix4[]=[], green:T.Matrix4[]=[]
  function box(batch:T.Matrix4[],x:number,y:number,z:number,w:number,h:number,d:number,tilt=0) {
    batch.push(new T.Matrix4().makeRotationZ(tilt).scale(new T.Vector3(w,h,d)).setPosition(x,y,z))
  }
  for (const end of [0,-TUNNEL_LENGTH]) {
    const side=end===0?1:-1
    const portal=new T.Mesh(surround,concrete)
    portal.position.z=end-(end===0?2.5:0)
    portal.name='Tunnel portal'
    group.add(portal)
    const panel=new T.Mesh(new T.PlaneGeometry(16,1.84),board)
    panel.position.set(0,11.47,end+side*0.06)
    panel.rotation.y=end===0?0:Math.PI
    group.add(panel)
    box(lights,0,13.45,end,32.6,0.33,1.4)
    for(const s of [-1,1]){
      box(steel,s*13.55,5.4,end,1.55,11,0.17)
      for(let j=0;j<12;j++)box(amber,s*13.55,0.46+j*0.9,end+side*0.11,1.48,0.43,0.1,-s*0.34)
    }
    for(const x of [-6.7,0,6.7]){
      box(steel,x,7.1,end,1.7,1.38,0.36)
      box(green,x,7.2,end+side*0.2,0.19,0.85,0.06)
      for(const s of [-1,1])box(green,x+s*0.22,6.97,end+side*0.2,0.2,0.72,0.06,-s*0.8)
    }
  }

  // One continuous lining. Light pools, expansion joints and enamel safety
  // bands use local distances so they stay fixed as the driver moves.
  const profile=[new T.Vector2(radius,-0.5),...arch,new T.Vector2(-radius,-0.5)]
  const vertices=[],indices=[]
  for (const [i,p] of profile.entries()) {
    vertices.push(p.x,p.y,0,p.x,p.y,-TUNNEL_LENGTH)
    const n=2*i
    if(i)indices.push(n-2,n,n-1,n-1,n,n+1)
  }
  const shell=new T.BufferGeometry()
  shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  shell.setIndex(indices)
  const finish=new T.MeshBasicMaterial({side:T.DoubleSide})
  finish.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 tunnelPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n tunnelPos=position;')
    shader.fragmentShader='varying vec3 tunnelPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float m=-tunnelPos.z, h=tunnelPos.y;
      float light=0.5+0.5*cos(0.52359878*(m-6.0));
      float daylight=1.0-smoothstep(0.0,38.0,min(m,${TUNNEL_LENGTH.toFixed(1)}-m));
      vec3 wall=mix(vec3(0.12,0.18,0.21),vec3(0.46,0.52,0.53),smoothstep(0.9,1.0,h));
      if(h>1.32 && h<1.85)wall=vec3(0.014,0.27,0.29);
      if(h>1.89 && h<2.02)wall=vec3(0.98,0.53,0.063);
      wall=mix(wall,vec3(0.085,0.098,0.12),smoothstep(4.65,4.85,h));
      float joint=min(fract(m/4.0),1.0-fract(m/4.0))*4.0;
      float seam=1.0-smoothstep(0.015,0.036+min(0.13,fwidth(m)),joint);
      wall*=1.0-0.36*seam/(1.0+fwidth(m)*12.0);
      float halo=exp(-0.65*abs(abs(tunnelPos.x)-5.3))*light*light;
      diffuseColor.rgb=wall*(0.24+0.26*light+0.62*daylight)+vec3(0.95,0.79,0.56)*halo;
    `)
  }
  const lining=new T.Mesh(shell,finish)
  lining.name='Tunnel lining'
  group.add(lining)

  for(const s of [-1,1]){
    box(steel,s*5.3,8.24,-TUNNEL_LENGTH/2,0.72,0.27,TUNNEL_LENGTH)
    box(steel,s*12.13,3.88,-TUNNEL_LENGTH/2,0.22,0.3,TUNNEL_LENGTH)
    for(let m=6;m<TUNNEL_LENGTH;m+=12){
      box(lights,s*5.3,8.06,-m,0.48,0.14,4.6)
      box(amber,s*12.15,1.07,-m,0.24,0.21,1.22)
      if(m%60===6) {
        box(steel,s*12.05,2.17,-m,0.48,2.78,2.1)
        box(green,s*11.77,3.22,-m,0.12,0.34,1.76)
      }
    }
  }
  for(const [batch,color] of [[steel,0x1b262f],[lights,0xfff2d3],[amber,0xffa620],[green,0x4affac]] as const){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color}),batch.length)
    batch.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    group.add(mesh)
  }
}

export function tunnelCover(x:number,z:number) {
  if(Math.abs(x-TUNNEL_X)>15) return 0
  return T.MathUtils.smoothstep(Math.min(TUNNEL_ENTRY_Z-z,z-TUNNEL_EXIT_Z),-3,24)
}
