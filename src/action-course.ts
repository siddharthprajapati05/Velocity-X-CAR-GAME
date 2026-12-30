import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { actionLayout, rampHeight, rampLength, rampWidth, type Prop } from './actions.ts'
import { alpine, roadHeight, type Lap } from './trial-route.ts'
import { caldera, elevation } from './caldera/route.ts'
import { desert, roadPoint } from './desert/route.ts'
import { japan, heightAt } from './japan/route.ts'
import type { Path } from './path.ts'
import type { Run } from './driving.ts'

const dark=0x192130,white=0xf8f7de,orange=0xff4b0e,amber=0xffa019

// All stations here are on the undivided road. Desert uses a separate
// projection for the scenery and collision tests use the unfolded station.
function station(path:Path,m:number,lane:number){
  const p=path.circuitPoint(m,lane)
  const d=path===desert?roadPoint(m,lane):undefined
  const y=d?d.y:path===japan?heightAt(m):path===caldera?elevation(m):path===alpine?roadHeight(p.x,p.z):0
  return new T.Vector3(d?.x??p.x,y+.017,d?.z??p.z)
}

function model(kind:Prop['kind']|'ramp'){
  const pieces:T.BufferGeometry[]=[]
  function part(g:T.BufferGeometry,color:number,x:number,y:number,z:number,rz=0,rx=0){
    const c=new T.Color(color)
    const rgb=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,c.r,c.g,c.b)
    g.setAttribute('color',rgb)
    pieces.push(g.rotateZ(rz).rotateX(rx).translate(x,y,z))
  }
  function box(w:number,h:number,d:number,...args:[number,number,number,number,number?,number?]){
    part(new T.BoxGeometry(w,h,d),...args)
  }
  if(kind==='crate'){
    box(1.13,1.1,1.13,0x654128,0,.59,0)
    for(let i=-2;i<=2;i++){
      const c=i%2?0xb16a32:0xd68b46
      box(1.15,.205,1.15,c,0,.59+i*.214,0)
    }
    for(const s of [-1,1]){
      box(1.27,.115,1.26,0xd99a54,0,.59+s*.527,0)
      box(.11,1.13,1.23,0xe3a45b,s*.533,.59,0)
      box(1.22,1.13,.092,0xc28446,0,.59,s*.54)
      box(1.33,.118,.074,0xf1b768,0,.59,s*.61,.785)
      box(1.26,1.208,.06,0x454651,0,.59,s*.395)
    }
    box(.39,.27,.035,white,.265,.87,-.628)
    for(const x of [.19,.32])box(.038,.16,.04,dark,x,.86,-.63)
  }else if(kind==='cone'){
    box(.72,.105,.72,dark,0,.065,0)
    box(.64,.058,.64,orange,0,.144,0)
    for(let i=0;i<5;i++){
      part(new T.CylinderGeometry(.289-.047*(i+1),.289-.047*i,.155,12),
        i%2?white:orange,0,.245+i*.155,0)
    }
  }else if(kind==='barricade'){
    for(const s of [-1,1]){
      box(.48,.12,.9,dark,s*.81,.08,0)
      box(.14,1.04,.16,orange,s*.81,.58,0)
      box(.21,.09,.19,dark,s*.81,1.13,0)
      part(new T.CylinderGeometry(.075,.089,.148,12),amber,s*.81,1.245,0)
    }
    box(2.2,.54,.17,orange,0,.78,0)
    for(let i=-2;i<=2;i++)box(.2,.51,.18,white,.401*i,.78,0,-.53)
    box(2.21,.062,.195,dark,0,.51,0)
    box(2.21,.062,.195,dark,0,1.05,0)
  }else{
    const slope=-Math.atan(rampHeight/rampLength)
    for(let i=0;i<16;i++){
      const h=(i+.5)*rampHeight/16
      const support=h-rampHeight/32
      if(support>0)box(rampWidth-.08,support,1.001,dark,0,support*.5,i-15.5)
      for(const s of [-1,1]){
        box(.103,h,.9,i%2?amber:dark,s*(rampWidth/2-.03),h*.5,i-15.5)
        box(.18,.1,1.015,0x202738,s*2.32,h+.03,i-15.5,0,slope)
      }
    }
    box(rampWidth,.18,Math.hypot(rampLength,rampHeight),dark,0,rampHeight*.5-.089,-8,0,slope)
  }
  const result=mergeGeometries(pieces)
  for(const p of pieces)p.dispose()
  return result
}

function rampSurface(){
  const plane=new T.PlaneGeometry(rampWidth,Math.hypot(rampLength,rampHeight))
  plane.rotateX(-Math.atan(rampHeight/rampLength)-Math.PI/2)
  plane.translate(0,rampHeight*.5+.018,-rampLength/2)
  const clock={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`varying vec2 st;
      void main(){
        st=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform float clock;
      void main(){
        float x=abs(st.x-.5)*2.;
        float along=st.y*16.;
        float groove=step(.15,fract(along*3.));
        float seam=step(.03,fract(along));
        vec3 col=vec3(.026,.041,.065)*(.54+.46*groove)*seam;
        float pulse=.5+.5*cos(along*.92-clock*7.);
        float arrow=abs(fract((along+1.47*x)/3.2)-.58);
        float line=1.-smoothstep(.09,.1,arrow);
        vec3 glow=mix(vec3(.02,.43,.76),vec3(.29,1.,1.),pulse);
        col+=glow*(line+.32*exp(-8.*arrow))*(1.-step(.72,x));
        if(x>.76)col=mix(vec3(.025),vec3(1.,.45,.012),step(.5,fract(along*.85-x*2.7)));
        if(x>.87)col=vec3(.015,.023,.04);
        if(abs(x-.91)<.025 || st.y>.98)col=glow*1.55;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  return {plane,material,clock}
}

export function actionCourse(scene:T.Scene,path:Path){
  const {props,pads}=actionLayout(path)
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.71,metalness:.13})
  function batch(name:string,g:T.BufferGeometry,mat:T.Material,max:number){
    const mesh=new T.InstancedMesh(g,mat,Math.max(1,max))
    mesh.name=name
    mesh.frustumCulled=false
    mesh.count=0
    mesh.visible=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  }
  const ramps=rampSurface()
  const pad=batch('Launch ramps',model('ramp'),material,pads.length)
  const arrows=batch('Animated jump arrows',ramps.plane,ramps.material,pads.length)
  const models={
    cone:batch('Traffic cones',model('cone'),material,props.length),
    crate:batch('Cargo crates',model('crate'),material,props.length),
    barricade:batch('Striped barricades',model('barricade'),material,props.length)
  }
  const rigid=[pad,arrows,...Object.values(models)]
  const dummy=new T.Object3D()
  function placement(m:number,lane:number){
    const p=station(path,m,lane),f=station(path,m+.5,lane).sub(p)
    dummy.position.copy(p)
    dummy.rotation.set(-Math.atan2(f.y,Math.hypot(f.x,f.z)),Math.atan2(f.x,f.z),0,'YXZ')
    dummy.updateMatrix()
    return {p,yaw:dummy.rotation.y,matrix:dummy.matrix.clone()}
  }
  const objects=props.map(prop=>({prop,...placement(prop.m,prop.lane)}))
  const jumps=pads.map(({m,lane})=>({m,...placement(m,lane)}))
  const chips=batch('Impact splinters',new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.68}),90)
  const splinters=Array.from({length:90},()=>({
    p:new T.Vector3(),v:new T.Vector3(),scale:new T.Vector3(),t:0,spin:0,color:new T.Color(),floor:0
  }))
  const seen=new Set<Prop>()
  let cursor=0,active=false
  function smash(item:typeof objects[number],speed:number,side:number){
    const {prop,p,yaw}=item
    const wood=prop.kind==='crate',cone=prop.kind==='cone'
    for(let i=0;i<(wood?22:cone?7:16);i++){
      const f=splinters[cursor++%splinters.length]
      f.floor=p.y+.04
      f.p.copy(p)
      f.p.y+=.18+Math.random()*.85
      const kick=side*3+(Math.random()-.5)*14
      const carry=speed*(.23+.66*Math.random())
      f.v.set(kick*Math.cos(yaw)+carry*Math.sin(yaw),1+Math.random()*6.8,
        carry*Math.cos(yaw)-kick*Math.sin(yaw))
      f.scale.set((cone?.3:1)*(.19+Math.random()*.67),.044+Math.random()*.1,.09+Math.random()*.12)
      f.color.setHex(wood?(i%2?0xc37b3d:0xf4b269):i%3?orange:white)
      f.t=1.1+Math.random()*.6
      f.spin=(Math.random()-.5)*31
    }
    active=true
  }
  function reset(){
    seen.clear()
    active=false
    for(const f of splinters)f.t=0
    for(const batch of [...rigid,chips])batch.visible=false
  }
  function draw(run:Run,lap:Lap,dt:number){
    let impact=0
    ramps.clock.value=run.elapsed
    for(const mesh of rigid)mesh.count=0
    for(const {m,matrix} of jumps){
      if(Math.abs(m-lap.progress)>290)continue
      pad.setMatrixAt(pad.count++,matrix)
      arrows.setMatrixAt(arrows.count++,matrix)
    }
    for(const item of objects){
      const {prop,matrix}=item
      if(Math.abs(prop.m-lap.progress)>210)continue
      const hit=lap.actions.broken.get(prop)
      if(hit){
        if(!seen.has(prop)){
          seen.add(prop)
          if(Math.abs(run.elapsed-hit.time)<.2){
            smash(item,hit.speed,hit.side)
            impact=Math.max(impact,(prop.kind==='cone'?.16:.43)*Math.max(0,1-Math.abs(prop.m-lap.progress)/45))
          }
        }
        continue
      }
      const mesh=models[prop.kind]
      mesh.setMatrixAt(mesh.count++,matrix)
    }
    for(const mesh of rigid){
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
    if(active){
      chips.count=0
      for(const f of splinters){
        if(f.t<=0)continue
        f.t-=dt
        f.v.y-=13*dt
        f.p.addScaledVector(f.v,dt)
        if(f.p.y<f.floor){
          f.p.y=f.floor
          f.v.y*=-.36
          f.v.x*=.7
          f.v.z*=.7
        }
        dummy.position.copy(f.p)
        dummy.rotation.set(f.t*f.spin,7*f.t,f.spin*f.t*.62)
        dummy.scale.copy(f.scale).multiplyScalar(T.MathUtils.clamp(f.t*4,0,1))
        dummy.updateMatrix()
        chips.setColorAt(chips.count,f.color)
        chips.setMatrixAt(chips.count++,dummy.matrix)
      }
      active=chips.visible=chips.count>0
      chips.instanceMatrix.needsUpdate=true
      if(chips.instanceColor)chips.instanceColor.needsUpdate=true
    }
    return impact
  }
  return {reset,draw}
}
