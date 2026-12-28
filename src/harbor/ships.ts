import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { container, containerColors } from './containers.ts'
import { ball, box, drum, random } from '../nyc/kit.ts'

const white=0xf4f1e5,navy=0x17334a,glass=0x244853,red=0xc6452c
const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})

// One draw per vessel. Local X runs from stern to bow and y=0 is the waterline.
type Vessel='Container ship'|'Ocean liner'|'Sailboat'|'Motor yacht'|'Speedboat'|'Cruise ship'
function vessel(kind:Vessel){
  const parts:T.BufferGeometry[]=[]
  function add(g:T.BufferGeometry,color:number){
    if(g.index)g=g.toNonIndexed()
    g.deleteAttribute('uv')
    g.clearGroups()
    if(!g.attributes.normal)g.computeVertexNormals()
    const tint=new T.Color(color)
    const rgb=g.attributes.color??new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3)
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,tint.r*rgb.getX(i),tint.g*rgb.getY(i),tint.b*rgb.getZ(i))
    g.setAttribute('color',rgb)
    parts.push(g)
  }
  function part(x:number,y:number,z:number,w:number,h:number,d:number,color:number,shape:T.BufferGeometry=box,tilt=0){
    add(shape.toNonIndexed().scale(w,h,d).rotateZ(tilt).translate(x,y,z),color)
  }
  function panel(points:number[],color:number){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    add(g,color)
  }
  function rounded(x:number,y:number,w:number,h:number,d:number,color:number,r:number){
    add(new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,0),color)
  }
  // Raked windscreens and stepped cabins, with a narrower roof than base.
  function cabin(aft:number,bow:number,y:number,w:number,h:number,rake:number,color:number){
    const points:T.Vector3[]=[]
    for(const s of [-1,1])for(const top of [0,1]){
      const half=w*(.5-.055*top)
      const front=bow-rake*top
      points.push(new T.Vector3(aft+top*rake*.4,y+top*h,s*half),
        new T.Vector3(front-w*.25,y+top*h,s*half),
        new T.Vector3(front,y+top*h,s*half*.64))
    }
    add(new ConvexGeometry(points),color)
  }
  function railing(points:T.Vector3[],radius:number){
    const path=new T.CatmullRomCurve3(points)
    add(new T.TubeGeometry(path,points.length*2,radius,5,false),white)
  }
  const sail=kind==='Sailboat',cargo=kind==='Container ship',cruise=kind==='Cruise ship'
  const yacht=kind==='Motor yacht',speed=kind==='Speedboat'
  const [length,width,deck]=sail?[15,4,1.15]:yacht?[54,10,3.9]:speed?[13,3.7,1.2]:cargo?[134,24,8]:[168,28,10]
  const sections=[[-.5,.63],[-.46,.92],[-.38,1],[.27,1],[.37,.86],[.45,.48],[.5,0]]
  function edge(i:number,y:number,side:number){
    const [x,w]=sections[i]
    const flare=1-Math.min(.28,(deck-y)/deck*.15)
    return [x*length*(.88+.12*flare),y,side*width*w*flare/2]
  }
  function band(low:number,high:number,color:number){
    const faces:number[]=[]
    for(let i=1;i<sections.length;i++)for(const s of [-1,1]){
      const a=edge(i-1,low,s),b=edge(i,low,s),c=edge(i,high,s),d=edge(i-1,high,s)
      faces.push(...a,...b,...c,...a,...c,...d)
    }
    const a=edge(0,low,-1),b=edge(0,low,1),c=edge(0,high,1),d=edge(0,high,-1)
    panel([...faces,...a,...b,...c,...a,...c,...d],color)
  }
  band(-1.3,deck*.19,sail||yacht||speed?navy:red)
  band(deck*.19,deck*.93,speed?0x13969c:sail||yacht||cruise?white:navy)
  band(deck*.93,deck,white)
  const floor:number[]=[]
  for(let i=1;i<sections.length;i++){
    const a=edge(i-1,deck,-1),b=edge(i,deck,-1),c=edge(i,deck,1),d=edge(i-1,deck,1)
    floor.push(...a,...b,...c,...a,...c,...d)
  }
  panel(floor,yacht||speed?0xc89b69:0xadaba0)
  if(yacht){
    part(-27,1,0,3,.48,6,white)
    // Three open aft terraces, wraparound glazing and a shaded flybridge.
    for(let level=0;level<3;level++){
      const aft=-21+level*4.3,bow=13-level*3.4,y=deck+level*2.8,w=9-level
      cabin(aft+2,bow,y,w,.78,.65,white)
      cabin(aft+2.3,bow-.62,y+.75,w-.25,1.82,2.3,glass)
      rounded((aft+bow-2)/2,y+2.62,bow-aft-2,.5,w+.5,white,.24)
      for(const s of [-1,1]){
        for(let x=aft+3;x<bow-4;x+=4.7)part(x,y+1.62,s*(w/2-.25),.38,2,.42,white,box,-.19)
        part(aft+1,y+1.27,s*(w*.45),.23,2.65,.23,white,drum,-.4)
      }
    }
    for(const s of [-1,1]){
      for(let x=-19;x<15;x+=3.1)part(x,2.58,s*4.79,2.25,.63,.2,glass)
      const top=[[-24,3.65],[-20,5],[-12,5.1],[7,5.1],[15,4.6],[20,3.4],[24,1.95],[26,.36]]
      railing(top.map(([x,z])=>new T.Vector3(x,4.81,s*z)),.066)
      for(const [x,z] of top)part(x,4.32,s*z,.085,1.04,.085,white,drum)
      part(-4,13.22,s*1.98,1.77,1.92,1.77,white,ball)
    }
    part(-5,13.66,0,.35,4.8,.35,white,drum,.26)
    part(-5.5,15,0,3,.24,.32,navy)
    cabin(11,20,deck,5,.55,.5,0xf1dec0)
  }else if(speed){
    cabin(-2,3.8,1.2,3,1.06,1.12,glass)
    rounded(-.1,2.34,4.7,.28,3.1,white,.13)
    for(const s of [-1,1]){
      part(-6.6,.69,s*.59,1,1.74,.74,navy,box,-.22)
      part(-3.3,1.43,s*.88,1.54,.5,.95,white)
    }
  }else if(sail){
    part(-1,1.48,0,5,.72,2.8,white)
    part(-1,1.6,0,5.1,.32,2.84,glass)
    part(0,10,0,.17,18,.17,navy,drum)
    // The two sails bow out from the mast along a curved seam.
    for(const s of [-1,1]){
      const top=s>0?16:18.7
      for(let i=0;i<8;i++){
        const vertex=(j:number,outer:boolean)=>{
          const f=j/8
          return [s*(.18+(outer?6*(1-f):0)),3+f*(top-3),outer?1.35*(1-f):0]
        }
        const a=vertex(i,false),b=vertex(i,true),c=vertex(i+1,true),d=vertex(i+1,false)
        const mid=[s*(.18+3*(1-i/8)),a[1],1.65*(1-i/8)]
        const next=[s*(.18+3*(1-(i+1)/8)),d[1],1.65*(1-(i+1)/8)]
        panel([...a,...mid,...next,...a,...next,...d,...mid,...b,...c,...mid,...c,...next],i===5?(s>0?red:0x25859e):white)
      }
    }
  }else if(cargo){
    const rand=random(278)
    for(let i=0;i<7;i++){
      const rows=2+Math.floor(rand()*3)
      for(let j=0;j<rows;j++)for(let k=-3;k<=3;k++){
        const color=containerColors[Math.floor(rand()*containerColors.length)]
        part(-29+i*12.5,deck+1.33+2.68*j,k*2.68,12.12,2.57,2.55,color,Math.abs(k)===3?container:box)
      }
    }
    part(-47,15,0,13,14,17,white)
    for(let i=0;i<4;i++)part(-47,11+i*3,0,11,1,17.05,glass)
    part(-47,23,0,14,2,22,glass)
    part(-47,24.3,0,14.6,.7,22.6,white)
    part(-56,16,0,5,16,6,red)
    part(-56,23.4,0,5.2,2,6.2,navy)
    part(-47,28,0,.42,8,.42,white,drum)
    part(-47,30,0,5,.42,.48,white)
    part(59,12,0,.35,9,.35,white,drum)
  }else{
    const decks=cruise?8:6
    for(let i=0;i<decks;i++){
      const size=126-i*(cruise?3.4:6),y=deck+i*3.3
      part(-6,y+1.65,0,size,3.32,23,white)
      part(-6,y+1.8,0,size+.1,1.45,23.1,glass)
      part(-6,y+.14,0,size+.4,.32,24.5,white)
      if(cruise){
        cabin(size/2-8,size/2+2,y,22.6,3.2,2.2,glass)
        rounded(size/2-3,y+3.14,11,.36,23,white,.16)
        for(const s of [-1,1])part(-6,y+.62,s*12,size,.78,.1,0x578fa9)
      }
      for(let x=0;x<size;x+=4)part(x-size/2-6,y+1.8,0,.42,1.5,23.2,white)
    }
    for(const s of [-1,1])for(let i=0;i<7;i++){
      part(-45+i*14,13,s*12.6,10,2.5,2.6,0xed6e2f)
      part(-45+i*14,14.4,s*12.6,9,.4,2.4,white)
    }
    const roof=deck+3.3*decks
    if(cruise){
      for(const s of [-1,1]){
        part(-6,3.1,s*12.97,112,1.36,.5,0x135378)
        for(let x=-56;x<=42;x+=3.3)for(const y of [5.3,7.7]){
          part(x,y,s*(y>6?13.53:13.05),1.53,.88,.54,navy)
        }
      }
      rounded(-27,roof+.6,38,1.2,19,0x4da7b8,.5)
      part(-22,roof,0,22,9,16,0x4e879b,ball)
      for(const x of [1,13]){
        part(x,roof+1,0,4,2,4,white,drum)
        part(x,roof+3,0,5.7,5.7,5.7,white,ball)
      }
    }
    for(const x of (cruise?[-44]:[-31,-15])){
      const w=cruise?13:8
      part(x,roof+3.3,0,w,10,7,cruise?0x187698:red,drum,.2)
      part(x-1,roof+7.8,0,w+.2,2,7.2,navy,drum,.2)
    }
    cabin(21,41,roof,26,2.4,1.75,glass)
    rounded(30,roof+2.6,22,.7,27,white,.3)
    part(21,roof+5,0,.6,11,.6,white,drum)
    part(21,roof+9,0,7,.7,1,white)
  }
  const mesh=new T.Mesh(mergeGeometries(parts),paint)
  mesh.name=kind
  return mesh
}

export function ships(scene:T.Scene,seaLevel:number){
  const freighter=vessel('Container ship'),liner=vessel('Ocean liner'),cruise=vessel('Cruise ship')
  const yacht=vessel('Motor yacht'),speedboat=vessel('Speedboat'),sail=vessel('Sailboat')
  // Positions are in world metres, with each hull kept inside its own berth.
  const berths:[T.Mesh,number,number,number,number?][]=[
    // Start straight and outer harbour.
    [freighter,133,222,.38,1.21], [cruise,357,64,1.79,1.43],
    [yacht,60,92,.55,1.11], [yacht,91,308,-.23,.86],
    [sail,39,147,-.56], [sail,104,120,.82,.85],
    [speedboat,36,57,-1.13], [speedboat,181,305,.28,1.2],
    // Marina beyond the observation wheel and the western container port.
    [cruise,-820,264,2.77,1.21], [freighter,-813,-224,1.43,1.39],
    [yacht,-500,172,1.14], [yacht,-587,113,.12,.85],
    [sail,-472,253,-.4], [sail,-573,206,-.83,1.2],
    [speedboat,-452,119,.55], [speedboat,-610,186,1.41],
    // Open ocean on the long bridge, then the home turn.
    [cruise,-158,-689,-.24,1.6], [liner,349,-644,-.39,1.1],
    [liner,-753,-646,.48], [freighter,466,-312,1.15,1.3],
    [yacht,-322,-469,.1,.89], [yacht,318,-362,1.17,1.25], [yacht,111,-148,-.34,1.08],
    [sail,-380,-470,.27], [sail,287,-266,2.1], [sail,64,-93,1.2,1.12],
    [speedboat,-462,-466,2.2], [speedboat,51,-165,-1.2,1.25], [speedboat,47,-42,.43]
  ]
  const fleet:T.Mesh[]=[]
  // A soft shadow at the waterline keeps the hulls grounded as they bob.
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      void main(){
        float shadow=1.-smoothstep(.21,1.,pow(abs(p.x),4.)+p.y*p.y);
        gl_FragColor=vec4(.003,.04,.065,.61*shadow);
        #include <colorspace_fragment>
      }`
  }),berths.length)
  shade.name='Hull shadows'
  scene.add(shade)
  for(const [model,x,z,yaw,scale=1] of berths){
    const ship=model.clone()
    ship.position.set(x,seaLevel,z)
    ship.rotation.set(0,yaw,0,'YXZ')
    ship.scale.setScalar(scale)
    scene.add(ship)
    if(!model.geometry.boundingBox)model.geometry.computeBoundingBox()
    const size=model.geometry.boundingBox!.getSize(new T.Vector3())
    const shadow=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(size.x*1.14*scale,1,size.z*2*scale))
    shade.setMatrixAt(fleet.length,shadow.setPosition(x,seaLevel+.012,z))
    fleet.push(ship)
  }
  return (time:number)=>{
    fleet.forEach((ship,i)=>{
      const small=ship.geometry===sail.geometry || ship.geometry===speedboat.geometry
      const phase=time*(small?1.1:.47)+i*2.35
      ship.position.y=seaLevel+Math.sin(phase)*(small?.12:.16)
      ship.rotation.x=Math.sin(phase*.84)*(small?.064:.008)
    })
  }
}
