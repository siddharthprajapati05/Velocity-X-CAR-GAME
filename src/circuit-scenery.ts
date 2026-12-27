import * as T from 'three'
import { reflectionLayer } from './winter-pavement.ts'
import { BRIDGE_CENTER_X, BRIDGE_HALF_LENGTH, BRIDGE_HEIGHT, BRIDGE_Z, TUNNEL_X, TUNNEL_ENTRY_Z, TUNNEL_EXIT_Z, circuitPoint, TRIAL_LENGTH, projectOntoTrial, roadHeight } from './trial-route.ts'
import { alpineTunnel } from './alpine-tunnel.ts'
import { alpineRoad } from './alpine-road.ts'

type WinterTextures={peaks:T.Texture,spruce:T.Texture,asphalt:T.Texture,banner:T.Texture}

const lakeZ=BRIDGE_Z-30
const cell=144

function lakeRadius(x:number,z:number) {
  return Math.hypot((x-BRIDGE_CENTER_X)/62,(z-lakeZ)/192)
}

function terrainHeight(x:number,z:number,verge:number) {
  const lake=lakeRadius(x,z)
  if (lake<1.2) return -0.11-8*(1-T.MathUtils.smoothstep(lake,0.72,1.2))
  const bank=T.MathUtils.smoothstep(verge,16.9,21.5)
  const drifts=Math.sin(x*0.44+z*0.27)*Math.sin(z*0.68-x*0.16)
  const folds=0.6*Math.sin(x*0.11+z*0.08)+0.35*Math.cos(z*0.18-x*0.055)
  const hills=T.MathUtils.smoothstep(verge,18,108)
  return -0.11+bank*(0.85+drifts*0.34+folds*0.49)
    +hills*(11+folds*5.8+7*Math.cos(x*0.038)*Math.sin(z*0.062))
}

function addSky(scene:T.Scene,peaks?:T.Texture) {
  // Sample by view direction so the far peaks stay fixed while the forest
  // and nearer hills move in parallax. Feather the ends of each panorama.
  const sky=new T.Mesh(new T.SphereGeometry(500,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{peaks:{value:peaks??null}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      uniform sampler2D peaks;
      varying vec3 direction;
      void main(){
        vec3 ray=normalize(direction);
        float azimuth=atan(ray.x,ray.z);
        float u=fract(0.50-azimuth*0.63661977);
        float elevation=asin(clamp(ray.y,-1.0,1.0));
        float v=0.15+elevation*(2.86+0.33*sin(azimuth*3.0)+0.18*cos(azimuth*5.0));
        vec3 rgb=texture2D(peaks,vec2(0.94*u,v)).rgb;
        vec3 next=texture2D(peaks,vec2(0.94*u+0.94,v)).rgb;
        rgb=mix(next,rgb,smoothstep(0.0,0.064,u));
        rgb=mix(rgb,vec3(0.012,0.12,0.31),smoothstep(0.89,1.35,v));
        rgb=mix(rgb,vec3(0.47,0.62,0.77),0.48*(1.0-smoothstep(-0.03,0.15,elevation)));
        float sun=max(dot(ray,normalize(vec3(-0.76,0.46,0.65))),0.0);
        gl_FragColor=vec4(rgb+vec3(1.0,0.79,0.5)*(0.16*pow(sun,14.0)+3.0*pow(sun,1350.0)),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.layers.enable(reflectionLayer)
  sky.name='Alpine skyline'
  sky.frustumCulled=false
  sky.renderOrder=100
  scene.add(sky)
}

function addTerrain(chunk:T.Group,cx:number,cz:number,material:T.Material) {
  const geometry=new T.PlaneGeometry(cell,cell,48,48)
  geometry.rotateX(-Math.PI/2)
  geometry.translate(cx,0,cz)
  const positions=geometry.getAttribute('position')
  const colors=new Float32Array(positions.count*3)
  const snow=new T.Color(0xe2efff)
  const shadow=new T.Color(0x8eabcb)
  const color=new T.Color()
  for (let i=0;i<positions.count;i++) {
    const x=positions.getX(i),z=positions.getZ(i)
    const verge=Math.sqrt(projectOntoTrial(x,z).distanceSquared)
    const y=terrainHeight(x,z,verge)
    positions.setY(i,y)
    const shade=0.24+0.13*Math.sin(x*0.23+z*0.17)+0.12*Math.cos(x*0.081-z*0.33)
    color.copy(snow).lerp(shadow,shade+0.43*(1-T.MathUtils.smoothstep(verge,13,16)))
    color.toArray(colors,i*3)
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const ground=new T.Mesh(geometry,material)
  ground.receiveShadow=true
  ground.name='Snowbanks'
  chunk.add(ground)
}

function valley(scene:T.Scene,noise?:T.Texture,atlas?:T.Texture) {
  const dust=noise?.clone()
  dust?.repeat.set(22,22)
  const material=new T.MeshStandardMaterial({
    vertexColors:true,roughness:0.93,bumpMap:dust??null,bumpScale:0.045
  })
  // Cull distant groups behind the fog, including in shadow passes.
  const chunks:{cx:number,cz:number,chunk:T.Group}[]=[]
  const populate=forest(atlas)
  const bounds=new T.Box2()
  for(let m=0;m<TRIAL_LENGTH;m+=20){
    const {x,z}=circuitPoint(m)
    bounds.expandByPoint(new T.Vector2(x,z))
  }
  bounds.expandByScalar(420)
  for(let i=Math.floor(bounds.min.x/cell);i<bounds.max.x/cell;i++)
  for(let j=Math.floor(bounds.min.y/cell);j<bounds.max.y/cell;j++) {
    const cx=(i+0.5)*cell,cz=(j+0.5)*cell
    const distance=projectOntoTrial(cx,cz).distanceSquared
    if(distance>520**2)continue
    const chunk=new T.Group()
    addTerrain(chunk,cx,cz,material)
    if(distance<400**2)populate(chunk,cx,cz)
    chunks.push({cx,cz,chunk})
    scene.add(chunk)
  }
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    for (const {cx,cz,chunk} of chunks) {
      chunk.visible=(cx-camera.position.x)**2+(cz-camera.position.z)**2<520**2
    }
  }
  const water=new T.Mesh(new T.PlaneGeometry(155,460),new T.MeshStandardMaterial({
    color:0x326780,roughness:0.19,metalness:0.32,bumpMap:dust??null,bumpScale:0.028
  }))
  water.name='Reservoir'
  water.rotation.x=-Math.PI/2
  water.position.set(BRIDGE_CENTER_X,-2.35,lakeZ)
  water.receiveShadow=true
  scene.add(water)
}

function forest(atlas?:T.Texture) {
  let seed=4901
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const variants=[0,1].map(variant=>{
    const geometry=new T.PlaneGeometry(1,1)
    geometry.translate(0,0.5,0)
    const uv=geometry.getAttribute('uv')
    for (let i=0;i<uv.count;i++) uv.setX(i,variant*0.5+0.004+0.492*uv.getX(i))
    return geometry
  })
  const needles=new T.MeshBasicMaterial({
    map:atlas??null,alphaTest:0.42,side:T.DoubleSide,alphaToCoverage:true
  })
  const rock=new T.IcosahedronGeometry(1,2)
  const p=rock.getAttribute('position')
  const colors=new Float32Array(p.count*3)
  const granite=new T.Color(0x4f5965),cap=new T.Color(0xe5eff7)
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const tilt=Math.sin(x*7+z*9+y*4)
    const f=1+0.13*tilt+0.08*Math.sin(x*13-y*6)
    p.setXYZ(i,x*f,y*f,z*f)
    granite.clone().lerp(cap,T.MathUtils.smoothstep(y+tilt*0.21,0.4,0.54)).toArray(colors,i*3)
  }
  rock.setAttribute('color',new T.BufferAttribute(colors,3))
  rock.computeVertexNormals()
  const rockMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:0.96})
  const matrix=new T.Matrix4()
  return (chunk:T.Group,cx:number,cz:number)=>{
    const trees:{x:number,y:number,z:number,height:number,variant:number}[]=[]
    const stones:{x:number,y:number,z:number,size:number}[]=[]
    for (let i=0;i<215;i++) {
      const x=cx+cell*(random()-0.5),z=cz+cell*(random()-0.5)
      const distance=Math.sqrt(projectOntoTrial(x,z).distanceSquared)
      if (distance<18 || lakeRadius(x,z)<1.16) continue
      const y=terrainHeight(x,z,distance)
      const grove=Math.sin(x*0.092+z*0.14)+Math.cos(z*0.081-x*0.12)
      if (i%7===0 && distance<68) stones.push({x,y,z,size:0.65+random()*Math.min(3.5,(distance-15)*0.5)})
      if (grove < -0.68 || (distance<34 && random()<0.32)) continue
      // Open views at the end of the start straight and across the reservoir.
      const vista=(z>360 && Math.abs(x)<120) || (z<BRIDGE_Z-10 && x<-615)
      const height=(5.5+random()*9.5+grove*0.8)*(vista?0.39:1)
      if (distance<12.5+height*0.34) continue
      trees.push({x,y,z,height,variant:random()<0.52?0:1})
    }
    for (const [variant,geometry] of variants.entries()) {
      const group=trees.filter(p=>p.variant===variant)
      const foliage=new T.InstancedMesh(geometry,needles,group.length*2)
      group.forEach(({x,y,z,height},i)=>{
        const yaw=random()*Math.PI
        const width=height*(0.42+random()*0.24)
        const color=new T.Color(0xf0f6ff).multiplyScalar(0.67+random()*0.42)
        for (let plane=0;plane<2;plane++) {
          matrix.makeRotationY(yaw+plane*Math.PI/2).scale(new T.Vector3(width,height,1))
          matrix.setPosition(x,y-0.38,z)
          foliage.setMatrixAt(i*2+plane,matrix)
          foliage.setColorAt(i*2+plane,color)
        }
      })
      foliage.name=variant?'Snow firs':'Norway spruce'
      foliage.layers.enable(reflectionLayer)
      foliage.castShadow=true
      chunk.add(foliage)
    }
    if (!stones.length) return
    const boulders=new T.InstancedMesh(rock,rockMaterial,stones.length)
    stones.forEach(({x,y,z,size},i)=>{
      matrix.makeRotationY(random()*Math.PI*2).scale(new T.Vector3(size,size*(0.58+random()),size*0.82))
      boulders.setMatrixAt(i,matrix.setPosition(x,y-0.18,z))
    })
    boulders.castShadow=boulders.receiveShadow=true
    boulders.name='Snow-capped granite'
    chunk.add(boulders)
  }
}

function bridgeRibbon(scene:T.Scene,zStart:number,zEnd:number,lift:number,material:T.Material) {
  const vertices:number[]=[]
  const uv:number[]=[]
  const indices:number[]=[]
  for (let i=0;i<=100;i++) {
    const x=BRIDGE_CENTER_X+BRIDGE_HALF_LENGTH*(i/50-1)
    const y=roadHeight(x,BRIDGE_Z)+lift
    vertices.push(x,y,BRIDGE_Z+zStart,x,y,BRIDGE_Z+zEnd)
    uv.push(0,i/100,1,i/100)
    if (i) indices.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,material)
  mesh.receiveShadow=true
  scene.add(mesh)
}

function bridge(scene:T.Scene) {
  const shoulder = new T.MeshStandardMaterial({color:0xc7d7e7,roughness:0.9})
  const metal = new T.MeshStandardMaterial({color:0x74868a,roughness:0.58,metalness:0.28})
  bridgeRibbon(scene,-13.6,13.6,-0.03,shoulder)
  for (const side of [-1,1]) {
    bridgeRibbon(scene,side*12.9-0.18,side*12.9+0.18,1.18,metal)
    bridgeRibbon(scene,side*12.9-0.10,side*12.9+0.10,0.64,metal)
  }
  const boxes: {x:number,y:number,z:number,w:number,h:number,d:number}[]=[]
  for (let i=0;i<=52;i++) {
    const x=BRIDGE_CENTER_X+BRIDGE_HALF_LENGTH*(i/26-1)
    for (const side of [-1,1]) boxes.push({x,y:roadHeight(x,BRIDGE_Z)+0.62,z:BRIDGE_Z+side*12.9,w:0.23,h:1.24,d:0.32})
  }
  for (const x of [BRIDGE_CENTER_X-22,BRIDGE_CENTER_X+22]) {
    boxes.push({x,y:BRIDGE_HEIGHT-0.75,z:BRIDGE_Z,w:1.65,h:1.4,d:26.3})
    for (const side of [-1,1]) boxes.push({x,y:-1.45,z:BRIDGE_Z+side*7.8,w:2.0,h:10.4,d:2.65})
  }
  const batch=new T.InstancedMesh(new T.BoxGeometry(),metal,boxes.length)
  const matrix=new T.Matrix4()
  boxes.forEach(({x,y,z,w,h,d},i)=>batch.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z)))
  batch.receiveShadow=true
  scene.add(batch)

  // Open side trusses leave the pine slopes and reservoir visible from the deck.
  const truss = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0x395861,roughness:0.67,metalness:0.22
  }),26)
  const lower=new T.Vector3(),upper=new T.Vector3()
  const beamCentre=new T.Vector3(),beamSize=new T.Vector3()
  const rotation=new T.Quaternion(),vertical=new T.Vector3(0,1,0)
  let beamIndex=0
  function beam(a:T.Vector3,b:T.Vector3,width:number) {
    beamCentre.copy(a).lerp(b,0.5)
    beamSize.subVectors(b,a)
    const length=beamSize.length()
    rotation.setFromUnitVectors(vertical,beamSize.normalize())
    beamSize.set(width,length,width)
    truss.setMatrixAt(beamIndex++,matrix.compose(beamCentre,rotation,beamSize))
  }
  for (const side of [-1,1]) {
    const z=BRIDGE_Z+side*13.15
    const y=BRIDGE_HEIGHT
    const start=BRIDGE_CENTER_X-32
    beam(lower.set(start,y-0.23,z),upper.set(start+64,y-0.23,z),0.65)
    beam(lower.set(start,y+1.4,z),upper.set(start+64,y+1.4,z),0.24)
    beam(lower.set(start+8,y+4.15,z),upper.set(start+56,y+4.15,z),0.32)
    for (let i=0;i<5;i++) {
      const x=start+8+i*12
      beam(lower.set(x,y-0.23,z),upper.set(x,y+4.15,z),0.25)
      if (i<4) beam(lower.set(x,y-0.23,z),upper.set(x+12,y+4.15,z),0.22)
    }
    beam(lower.set(start,y+1.4,z),upper.set(start+8,y+4.15,z),0.26)
  }
  truss.receiveShadow=true
  scene.add(truss)
  truss.castShadow=true
}

export function buildCircuitScenery(scene:T.Scene,textures?:WinterTextures) {
  scene.fog=new T.FogExp2(0xb4cfe7,0.0054)
  addSky(scene,textures?.peaks)
  valley(scene,textures?.asphalt,textures?.spruce)
  bridge(scene)
  alpineTunnel(scene)
  return alpineRoad(scene,textures?.asphalt,textures?.banner)
}

// Wrap a small volume in world coordinates. Flakes maintain their position
// as the camera turns, and distant ones fade before they wrap.
export function addFlurries(scene:T.Scene) {
  const positions=new Float32Array(1100*3)
  for (let i=0;i<positions.length;i++) positions[i]=Math.random()*48
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  const elapsed={value:0}
  const snow=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{elapsed},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float elapsed;
      varying float opacity;
      void main() {
        float seed=fract(position.z*5.43);
        vec3 drift=vec3(0.9*elapsed+0.28*sin(1.7*elapsed+position.x),
                        -elapsed*(1.35+seed),0.34*elapsed);
        vec3 relative=mod(position+drift-cameraPosition+24.0,48.0)-24.0;
        float d=length(relative);
        opacity=0.64*smoothstep(1.3,3.8,d)*(1.0-smoothstep(15.0,24.0,d));
        vec3 world=cameraPosition+relative;
        if(abs(world.x-(${TUNNEL_X.toFixed(1)}))<12.5 && world.z<${TUNNEL_ENTRY_Z.toFixed(4)} && world.z>${TUNNEL_EXIT_Z.toFixed(4)}) opacity=0.0;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*relative,1.0);
        gl_PointSize=clamp((19.0+seed*8.0)/max(1.0,d),1.2,4.5);
      }`,
    fragmentShader:`
      varying float opacity;
      void main() {
        float alpha=1.0-smoothstep(0.12,0.5,length(gl_PointCoord-0.5));
        gl_FragColor=vec4(0.92,0.97,1.0,alpha*opacity);
        #include <colorspace_fragment>
      }`
  }))
  snow.frustumCulled=false
  snow.name='Snow flurries'
  scene.add(snow)
  return (dt:number)=>{elapsed.value+=dt}
}
