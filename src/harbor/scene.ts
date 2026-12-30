import * as T from 'three'
import { lightCourse } from '../course.ts'
import { box, district, solid, pi, plane, type District } from '../nyc/kit.ts'
import { skyNoise } from '../sky-noise.ts'
import { containerYard } from './containers.ts'
import { coast } from './coast.ts'
import { harbor } from './route.ts'

const steel=0x7c8b90,white=0xeeeae0,coral=0xe96541
const point=(m:number,x:number,y:number)=>{
  const p=harbor.circuitPoint(m,x)
  return new T.Vector3(p.x,y,p.z)
}

function sign(text:string,accent:string){
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=160
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#16465a'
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
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[]
  for(let m=start;m<=end;m+=2){
    const i=xyz.length/3
    for(const side of [-11.6,11.6]){
      xyz.push(...point(m,side,0).toArray())
      uv.push(side,m)
    }
    if(m<end)indices.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Pier asphalt'
  mesh.receiveShadow=true
  b.register(mesh,730,false)
}

function trackside(b:District,start:number,end:number,banners:T.Material[],lamps:T.Material){
  b.lod(600)
  for(let m=start;m<end;m+=4){
    const bend=harbor.bends.find(a=>m>=a.start-32 && m<a.start+a.size)
    for(const s of [-1,1]){
      const edge=11.55*s
      b.put(m+2,edge,-1.8,.65,4,4.6,0xadaea7)
      b.beam(point(m,edge,.89),point(m+4,edge,.89),.22,.19,0xc5ccce)
      b.put(m,edge,.51,.21,.68,.25,steel)
      if(m%12===0)b.put(m,11.21*s,.29,.04,.12,.55,white)
      if(m%8===0)b.put(m,11.38*s,.83,.11,.095,6.7,s>0?0x23efff:0xff5379,lamps)
      if(bend && bend.turn!==s && m%12===0){
        b.put(m,edge,1.95,.18,1.9,3.5,0x111831)
        for(const tilt of [-1,1])b.put(m+.2,11.4*s,1.95+tilt*.34,.1,.26,1.23,0xffda49,solid,box,0,tilt*.69)
      }
      if(m%80===0){
        b.put(m,12*s,4,.22,8,.22,steel)
        b.put(m,10.5*s,8,3.25,.16,.28,steel)
        b.put(m,9.4*s,7.87,1.15,.12,.36,white,lamps)
      }
    }
    if(m%800===0){
      for(const s of [-1,1]){
        b.put(m,12.65*s,4.8,1.35,9.6,1.6,steel)
      }
      b.put(m,0,8.95,26.65,2.55,1.6,0x111932)
      b.put(m-.83,0,8.95,23.5,2.36,1,0xffffff,banners[m/800],plane,pi)
    }
  }
  // Cable-stayed span across the southern basin.
  for(const m of [1936,2312]){
    if(m<start || m>=end)continue
    for(const s of [-1,1]){
      const top=point(m,5*s,57)
      b.beam(point(m,15*s,-4),top,2.6,3.6,white)
      for(let i=1;i<=10;i++)for(const direction of [-1,1]){
        b.beam(point(m,(5+i*.36)*s,57-i*2.3),point(m+i*14*direction,13.3*s,.3),.18,.18,white)
      }
    }
    b.put(m,0,56,11,2.5,3.5,white)
  }
}

function docks(scene:T.Scene,b:District){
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
      b.put(m+d,36*s,53.3,1,.8,1,coral)
    }
    b.put(m,36*s,35,2,2,18,orange)
    b.put(m,43*s,26,9,5,12,0x455779)
    b.put(m,42*s,27,7,1,12.1,white)
    b.put(m,68*s,17,.15,14,.15,steel)
    b.put(m,68*s,10,3,1,6,orange)
    scene.add(containerYard(m,s))
  }
}

// Continuous light tubes hug the existing observation wheel. Drive the
// animated bands from race time so they freeze with the other scenery.
function promenade(scene:T.Scene){
  const radiance={value:0},seconds={value:0}
  const lamps=new T.MeshBasicMaterial({color:0xffffff})
  lamps.name='Pier lamps'
  const arc=new T.ShaderMaterial({
    uniforms:{radiance,seconds},
    vertexShader:`
      varying float phase;
      void main(){
        phase=uv.x*6.2831853;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float phase;
      uniform float radiance,seconds;
      void main(){
        float t=phase*3.-seconds*.77;
        vec3 neon=mix(vec3(1.,.044,.28),vec3(.02,.9,1.),smoothstep(-.45,.45,sin(t)));
        gl_FragColor=vec4(neon*(.36+radiance*(1.5+pow(.5+.5*cos(t*5.),4.))),1.);
        #include <colorspace_fragment>
      }`
  })
  for(const radius of [38,52,56]){
    const hoop=new T.Mesh(new T.TorusGeometry(radius,.49,5,128),arc)
    hoop.position.set(86,62,381.34)
    hoop.name='Observation wheel lighting'
    scene.add(hoop)
  }
  return {lamps,illuminate:(night:number,time:number)=>{
    radiance.value=night
    seconds.value=time
    lamps.color.setRGB(.64+night,.78+1.47*night,.92+2.5*night)
  }}
}

function wheel(b:District){
  function block(x:number,z:number,y:number,w:number,h:number,d:number,color:number){
    b.add(box,solid,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color)
  }
  // Observation wheel on the north quay.
  const hub=new T.Vector3(86,62,382)
  block(86,382,-2,132,5,36,0xb9ad99)
  for(const sign of [-1,1])b.beam(hub,new T.Vector3(86+sign*25,0,379),3,3,white)
  function rim(i:number,r:number){
    return hub.clone().add(new T.Vector3(r*Math.cos(i*pi/32),r*Math.sin(i*pi/32),0))
  }
  for(let i=0;i<64;i++){
    for(const r of [38,52,56])b.beam(rim(i,r),rim(i+1,r),.78,.78,white)
    if(i%2)continue
    b.beam(hub,rim(i,56),.43,.43,white)
    const cabin=rim(i,56)
    block(cabin.x,cabin.z,cabin.y,3.6,4,3,coral)
    block(cabin.x,cabin.z,cabin.y+.4,3.7,2,3.2,0x446a7b)
  }
}

// A diffuse surface keeps the asphalt matte even at low chase-camera angles.
function asphalt(map:T.Texture){
  const material=new T.MeshLambertMaterial({map})
  const poses=Array.from({length:6},()=>new T.Vector4())
  const count={value:0}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{poses:{value:poses},count})
    shader.vertexShader='varying vec2 roadXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      roadXZ=position.xz;`)
    shader.fragmentShader=skyNoise+`
      varying vec2 roadXZ;
      uniform vec4 poses[6];
      uniform int count;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float grain=texture2D(map,st*.31).r;
      float wear=texture2D(map,st*vec2(.19,.035)).g;
      float u=abs(st.x);
      float aa=clamp(fwidth(st.x)*.5,.003,.12);
      float line=1.-smoothstep(.085-aa,.085+aa,abs(u-3.4));
      float edge=1.-smoothstep(.105-aa,.105+aa,abs(u-10.65));
      float paint=max(edge,line*step(.62,fract(st.y*.1)));
      float tar=.008+.33*grain+.12*wear;
      vec3 base=mix(vec3(.95,.97,1.)*tar,vec3(.57+grain),paint);
      // Shallow, irregular pools collect near the kerbs and in the wheel tracks.
      // Keep paint clear and break up the water with the asphalt's own grain.
      float flecks=clamp(2.4*(grain+wear-.16),-.22,.22);
      float basin=noise2d(st*vec2(.32,.10))+noise2d(st*vec2(.81,.37))*.22;
      float level=basin+flecks*.24+.16*smoothstep(6.,10.,u);
      float pool=smoothstep(.942,1.005,level)*(1.-paint)*smoothstep(2.,4.,st.y)*smoothstep(0.,2.,3200.-st.y);
      float damp=smoothstep(.84,.97,level)*(1.-paint);
      base*=1.-.39*damp;
      vec3 viewDir=normalize(cameraPosition-vec3(roadXZ.x,0.,roadXZ.y));
      float grazing=1.-abs(viewDir.y);
      vec3 skyTint=vec3(.34,.54,.69)*(.93+flecks*.42);
      base=mix(base,skyTint,pool*(.10+.29*pow(grazing,4.)));
      if(st.y<1.6)base=vec3(.018+.68*mod(floor(st.x/.8)+floor(st.y/.8),2.));
      // Rivals skip dynamic shadows. Ground each car with a soft contact patch.
      for(int i=0;i<6;i++){
        if(i>=count)break;
        vec2 d=roadXZ-poses[i].xy;
        vec2 local=vec2(dot(d,vec2(poses[i].w,-poses[i].z)),dot(d,poses[i].zw));
        float gap=length(max(abs(local)-vec2(.7,1.65),vec2(0.)));
        base*=.22+.78*smoothstep(.05,.9,gap);
      }
      diffuseColor.rgb=base;`)
  }
  function prepare(cars:T.Group[]){
    count.value=cars.length
    cars.forEach((car,i)=>poses[i].set(car.position.x,car.position.z,Math.sin(car.rotation.y),Math.cos(car.rotation.y)))
  }
  return {material,prepare}
}

export function buildHarbor(texture:T.Texture,sand:T.Texture,palm:T.Texture,spruce:T.Texture){
  const scene=new T.Scene()
  scene.background=new T.Color(0xc3dfea)
  scene.fog=new T.Fog(0xc3dfea,200,730)
  scene.environmentIntensity=.48
  const {sky,sun}=lightCourse(scene)
  sky.color.setHex(0xe4f2ff)
  sky.groundColor.setHex(0xc4bba5)
  sky.intensity=1.65
  sun.intensity=2.25
  sun.color.setHex(0xfff4de)
  const sunOffset=new T.Vector3(-24,39,21)
  sun.position.copy(sunOffset)
  const updateCoast=coast(scene,sand,palm,spruce)
  const surface=asphalt(texture)
  const pier=promenade(scene)
  const signs=['NEON   HARBOR','PIER   02','OCEAN   BRIDGE','SOUTH   BEACH'].map(s=>sign(s,'#ffac58'))
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  for(let m=0;m<3200;m+=200){
    const b=district(scene,harbor)
    road(b,m,m+200,surface.material)
    trackside(b,m,m+200,signs,pier.lamps)
    sectors.push({center:point(m+100,0,0),show:b.finish()})
  }
  const port=district(scene,harbor)
  docks(scene,port)
  wheel(port)
  port.finish()
  function prepare(_renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[]){
    for(const sector of sectors)sector.show(sector.center.distanceTo(camera.position)-100)
    surface.prepare(cars)
  }
  return {harbor:true,scene,sun,sunOffset,weather:updateCoast,prepare,illuminate:pier.illuminate}
}
