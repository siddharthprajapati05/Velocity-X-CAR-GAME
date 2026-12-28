import * as T from 'three'
import { lightCourse } from '../course.ts'
import { box, district, lit, pi, plane, random, type District } from '../nyc/kit.ts'
import { pavement } from '../nyc/pavement.ts'
import { reflectionLayer } from '../winter-pavement.ts'
import { harbor } from './route.ts'

const cyan=0x41f4ff,pink=0xff2577,steel=0x35425e,white=0xfff6da
const point=(m:number,x:number,y:number)=>{
  const p=harbor.circuitPoint(m,x)
  return new T.Vector3(p.x,y,p.z)
}

function sign(text:string,accent:string){
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=160
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#0a122a'
  ctx.fillRect(0,0,1536,160)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='italic 900 114px Arial, sans-serif'
  ctx.fillStyle='#f4fcff'
  ctx.fillText(text,768,85,1100)
  ctx.fillStyle=accent
  ctx.transform(1,0,-.36,1,32,0)
  for(const x of [20,1308])for(let i=0;i<4;i++)ctx.fillRect(x+i*55,0,36,160)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map})
}

function road(b:District,start:number,end:number,material:T.Material){
  const xyz:number[]=[],uv:number[]=[],zones:number[]=[],indices:number[]=[]
  for(let m=start;m<=end;m+=2){
    const i=xyz.length/3
    for(const side of [-11.6,11.6]){
      xyz.push(...point(m,side,0).toArray())
      uv.push(side,m)
      zones.push(0,0,-10)
    }
    if(m<end)indices.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('surfaceType',new T.Float32BufferAttribute(zones,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Pier asphalt'
  mesh.receiveShadow=true
  b.register(mesh,730,false)
}

function trackside(b:District,start:number,end:number,banners:T.Material[]){
  b.lod(600)
  for(let m=start;m<end;m+=4){
    const bend=harbor.bends.find(a=>m>=a.start-32 && m<a.start+a.size)
    for(const s of [-1,1]){
      const edge=11.55*s,color=s>0?cyan:pink
      b.put(m+2,edge,-1.6,.65,4.2,4.6,steel)
      b.beam(point(m,edge,.89),point(m+4,edge,.89),.26,.15,color,lit)
      b.put(m,edge,.69,.21,.46,.25,steel)
      if(m%12===0)b.put(m,11.21*s,.29,.04,.12,.55,white,lit)
      if(bend && bend.turn!==s && m%12===0){
        b.put(m,edge,1.95,.18,1.9,3.5,0x111831)
        for(const tilt of [-1,1])b.put(m+.2,11.4*s,1.95+tilt*.34,.1,.26,1.23,0xffda49,lit,box,0,tilt*.69)
      }
      if(m%40===0){
        b.put(m,12*s,4,.22,8,.22,steel)
        b.put(m,10.5*s,8,3.25,.16,.28,steel)
        b.put(m,9.4*s,7.89,1.15,.09,.36,white,lit)
        b.put(m,11.87*s,5,.1,4,.13,color,lit)
      }
    }
    if(m%400===0){
      for(const s of [-1,1]){
        b.put(m,12.65*s,4.8,1.35,9.6,1.6,steel)
        b.put(m,12.65*s,4.8,.64,9.6,1.65,s>0?cyan:pink,lit)
      }
      b.put(m,0,8.95,26.65,2.55,1.6,0x111932)
      b.put(m,0,8.95,23.5,2.36,1,0xffffff,banners[m/400%4],plane,pi)
      b.put(m,0,7.63,24,.1,1.6,cyan,lit)
    }
  }
  // Cable-stayed span across the southern basin.
  for(const m of [1936,2312]){
    if(m<start || m>=end)continue
    for(const s of [-1,1]){
      const top=point(m,5*s,57)
      b.beam(point(m,15*s,-4),top,2.6,3.6,0xb5cbe0)
      b.beam(point(m,13.6*s,-4),point(m,3.6*s,57),.23,.36,s>0?cyan:pink,lit)
      for(let i=1;i<=10;i++)for(const direction of [-1,1]){
        b.beam(point(m,(5+i*.36)*s,57-i*2.3),point(m+i*14*direction,13.3*s,.3),.18,.18,0xffbb91,lit)
      }
    }
    b.put(m,0,56,11,2.5,3.5,0xb5cbe0)
    b.put(m,0,57.35,11,.25,3.55,pink,lit)
  }
}

function docks(b:District){
  const rng=random(219)
  b.lod(720)
  for(const m of [475,571,1320,1420,1520]){
    const s=m<700?-1:1
    const p=(x:number,y:number,d=0)=>point(m+d,x*s,y)
    const orange=0xe65a30
    b.put(m,40*s,-2,56,4,101,steel)
    for(const d of [-8,8]){
      for(const x of [24,48])b.beam(p(x,-1,d),p(36,35,d),2,2,orange)
      b.beam(p(18,24,d),p(83,24,d),1.7,2,orange)
      b.beam(p(36,35,d),p(36,53,d),1.6,1.6,orange)
      for(const x of [18,64,82])b.beam(p(36,53,d),p(x,25,d),.26,.26,steel)
      b.put(m+d,36*s,53.3,1,.8,1,pink,lit)
    }
    b.put(m,36*s,35,2,2,18,orange)
    b.put(m,43*s,26,9,5,12,0x455779)
    b.put(m,42*s,27,7,1,12.1,white,lit)
    b.put(m,68*s,17,.15,14,.15,steel)
    b.put(m,68*s,10,3,1,6,orange)
    for(let d=-42;d<=42;d+=14){
      for(let y=1.45;y<3+rng()*6;y+=2.94){
        const tint=[0xd73c32,0x3387ad,0xee873e,0x277176][Math.floor(rng()*4)]
        b.put(m+d,18*s,y,3,2.9,13.6,tint)
        for(let j=-6;j<=6;j++)b.put(m+d+j,16.45*s,y,.12,2.7,.24,tint)
      }
    }
  }
}

function skyline(b:District){
  const rng=random(5297)
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=512
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#151c3c'
  ctx.fillRect(0,0,256,512)
  for(let y=0;y<512;y+=12)for(let x=0;x<256;x+=12){
    ctx.fillStyle=rng()<.73?'#253355':rng()<.5?'#ffc994':'#b0e4ff'
    ctx.fillRect(x,y,8,6)
  }
  const windows=new T.CanvasTexture(canvas)
  windows.colorSpace=T.SRGBColorSpace
  const facade=new T.MeshBasicMaterial({map:windows})
  function block(x:number,z:number,y:number,w:number,h:number,d:number,color:number,material=lit){
    b.add(box,material,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color)
  }
  b.lod(700)
  for(let x=-930;x<510;x+=47)for(let z=-800;z<670;z+=52){
    const shore=x< -765 || x>340 || z>485 || z< -625
    const inner=x< -99 && x> -310 && z<216 && z> -350
    if(!shore && !inner || rng()<.23)continue
    const h=14+Math.pow(rng(),2)*(inner?90:171)
    const w=18+rng()*24,d=18+rng()*25
    block(x,z,-2,50,4,54,0x1d2e48)
    block(x,z,h/2,w,h,d,0xffffff,facade)
    block(x,z,h+2,w*.72,4,d*.74,0x212944)
    const hue=rng()>.5?pink:cyan
    if(rng()>.4)block(x,z,h,w+.2,.92,d+.2,hue)
    if(h>102){
      block(x,z,h+12,.9,22,.9,0x27233c)
      block(x,z,h+23,1.7,1.7,1.7,pink)
    }
  }
  // Observation wheel on the north quay.
  const hub=new T.Vector3(86,62,382)
  block(86,382,-2,132,5,36,0x233457)
  for(const sign of [-1,1])b.beam(hub,new T.Vector3(86+sign*25,0,379),3,3,white)
  function rim(i:number,r:number){
    return hub.clone().add(new T.Vector3(r*Math.cos(i*pi/32),r*Math.sin(i*pi/32),0))
  }
  for(let i=0;i<64;i++){
    for(const r of [38,52,56])b.beam(rim(i,r),rim(i+1,r),.78,.78,r===52?cyan:pink,lit)
    if(i%2)continue
    b.beam(hub,rim(i,56),.43,.43,i%4?cyan:white,lit)
    const cabin=rim(i,56)
    block(cabin.x,cabin.z,cabin.y,3.6,4,3,pink)
    block(cabin.x,cabin.z,cabin.y+.4,3.7,2,3.2,0x1d2844)
  }
}

// The angular sky gradient stays locked to the horizon as the camera turns.
function waterfront(scene:T.Scene){
  const clock={value:0}
  const sky=new T.Mesh(new T.SphereGeometry(1050,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        float h=max(0.,dir.y);
        float west=dot(dir,normalize(vec3(-.26,.12,1.)));
        vec3 c=mix(vec3(.6,.12,.18),vec3(.09,.048,.24),smoothstep(.01,.32,h));
        c=mix(c,vec3(.009,.026,.106),smoothstep(.25,.72,h));
        c+=vec3(.6,.18,.035)*pow(max(west,0.),7.)*exp(-5.*h);
        c+=vec3(1.,.8,.42)*smoothstep(.9991,.9993,west);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-10
  scene.add(sky)
  const sea=new T.Mesh(new T.PlaneGeometry(3000,3000),new T.ShaderMaterial({
    uniforms:{time:clock},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 world;
      uniform float time;
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        float ripple=sin(world.x*.47+time)*sin(world.z*1.1-time)+sin(world.z*3.+world.x*.22+time);
        float light=sin(atan(ray.x,ray.z)*41.+ripple*.7);
        vec3 color=mix(vec3(.009,.04,.083),vec3(.24,.076,.15),exp(7.*ray.y));
        color+=mix(vec3(.92,.19,.21),vec3(.18,.58,.9),step(0.,light))*pow(abs(light),24.)*max(0.,ripple)*.4;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }))
  sea.rotation.x=-pi/2
  sea.position.y=-3.5
  scene.add(sea)
  return {clock,sky}
}

export function buildHarbor(texture:T.Texture){
  const scene=new T.Scene()
  scene.background=new T.Color(0x683455)
  scene.fog=new T.Fog(0x875079,170,815)
  scene.environmentIntensity=.8
  const {sky,sun}=lightCourse(scene)
  sky.color.setHex(0x9cbaff)
  sky.groundColor.setHex(0x84678b)
  sky.intensity=1.35
  sun.intensity=1.95
  sun.color.setHex(0xffa483)
  const water=waterfront(scene)
  const surface=pavement(texture,true)
  const signs=['NEON   HARBOR','PIER   02','VELOCITY   X','ELIMINATION'].map((s,i)=>sign(s,i%2?'#ff2777':'#3deeff'))
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  for(let m=0;m<3200;m+=200){
    const b=district(scene,harbor)
    road(b,m,m+200,surface.material)
    trackside(b,m,m+200,signs)
    sectors.push({center:point(m+100,0,0),show:b.finish()})
  }
  const city=district(scene,harbor)
  docks(city)
  skyline(city)
  city.finish()
  // Reflect the skyline, guardrails and vehicles without drawing the road twice.
  scene.traverse(object=>{
    if(object.layers.isEnabled(2) || object===water.sky)object.layers.enable(reflectionLayer)
  })
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[]){
    water.sky.position.copy(camera.position)
    for(const sector of sectors)sector.show(sector.center.distanceTo(camera.position)-100)
    surface.prepare(renderer,scene,camera,cars,0)
  }
  return {harbor:true,scene,sun,weather:(dt:number)=>{water.clock.value+=dt},prepare}
}
