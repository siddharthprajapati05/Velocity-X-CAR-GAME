import * as T from 'three'
import { lightCourse } from '../course.ts'
import type { Lap } from '../trial-route.ts'
import { cover, manhattan } from './route.ts'
import { architecture, blocks } from './blocks.ts'
import { district, labels, random } from './kit.ts'
import { streets } from './streets.ts'
import { pave, pavement } from './pavement.ts'
import { life } from './life.ts'

const sunOffset=new T.Vector3(14,24,56)
function horizon(scene:T.Scene,clock:{value:number},art:ReturnType<typeof architecture>){
  const sky=new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sunDir:{value:sunOffset.clone().normalize()}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 sunDir;
      void main(){
        vec3 d=normalize(ray);
        float t=clamp(d.y*1.45,0.,1.);
        vec3 horizon=mix(vec3(.34,.27,.25),vec3(1.,.655,.418),smoothstep(-.18,.035,d.y));
        vec3 skyColor=mix(horizon,vec3(.13,.34,.64),sqrt(t));
        float a=max(0.,dot(d,sunDir));
        skyColor+=vec3(1.,.55,.22)*(.4*pow(a,9.)+1.4*pow(a,260.)+6.*smoothstep(.99986,.99994,a));
        gl_FragColor=vec4(skyColor,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.name='Manhattan sky'
  sky.frustumCulled=false
  sky.renderOrder=-10
  sky.layers.enable(2)
  scene.add(sky)
  const ground=new T.Mesh(new T.BoxGeometry(2600,4,2900),new T.MeshStandardMaterial({color:0x4a4644}))
  ground.position.set(129,-2.05,0)
  ground.receiveShadow=true
  scene.add(ground)
  // Return the seawall inland at the two ends of the riverside boulevard.
  for(const [z,length] of [[1190,310],[-1280,290],[-437,540]]){
    const pier=new T.Mesh(new T.BoxGeometry(162,4,length),ground.material)
    pier.position.set(-1251,-2.05,z)
    scene.add(pier)
  }
  const river=new T.Mesh(new T.PlaneGeometry(1400,3600),new T.MeshStandardMaterial({color:0x395767,metalness:.38,roughness:.19}))
  river.rotation.x=-Math.PI/2
  river.position.set(-1810,-2.5,0)
  river.material.onBeforeCompile=s=>{
    s.uniforms.waterClock=clock
    s.fragmentShader='uniform float waterClock;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 w=vViewPosition.xz;
      normal=normalize(normal+.075*vec3(sin(w.x*1.9+w.y*5.+waterClock),cos(w.y*3.8-waterClock),sin(w.x*4.7+waterClock)));
    `)
  }
  scene.add(river)
  const rand=random(183)
  const shore=new T.InstancedMesh(new T.BoxGeometry(),art.skins[2],58)
  for(let i=0;i<58;i++){
    const h=32+rand()*155
    shore.setMatrixAt(i,new T.Matrix4().makeScale(41,h,38).setPosition(-1500-rand()*55,h/2-3,i*43-1350))
    shore.setColorAt(i,new T.Color(0xb6b3aa))
  }
  scene.add(shore)
}

export function buildCity(textures:T.Texture[]){
  const scene=new T.Scene()
  const fog=scene.fog=new T.FogExp2(0xe2bfa5,.00335)
  const clock={value:0}
  const {sky,sun}=lightCourse(scene)
  sky.color.setHex(0xc5dbff)
  sky.groundColor.setHex(0xac846b)
  sky.intensity=1.31
  sun.color.setHex(0xffc588)
  sun.position.copy(sunOffset)
  sun.intensity=3.32
  sun.shadow.mapSize.set(1536,1536)
  sun.shadow.camera.far=138
  sun.shadow.camera.updateProjectionMatrix()
  sun.layers.enable(2)
  sky.layers.enable(2)
  const [walls,fronts,boards,leaves,road,stores]=textures
  const art=architecture(walls,fronts,boards,leaves,stores,clock)
  horizon(scene,clock,art)
  const surface=pavement(road)
  const sign=labels()
  const sectors:{center:{x:number,z:number},set:(distance:number)=>void}[]=[]
  for(let start=0;start<8000;start+=200){
    const sector=district(scene)
    pave(sector,start,start+200,surface.material)
    streets(sector,start,start+200,sign)
    blocks(sector,start,start+200,art,sign)
    sectors.push({center:manhattan.circuitPoint(start+100),set:sector.finish()})
  }
  const animate=life(scene)
  function visible(x:number,z:number){
    for(const {center,set} of sectors)set(Math.max(0,Math.hypot(center.x-x,center.z-z)-100))
  }
  visible(0,0)
  animate(0,0)
  const dusk=fog.color.clone(),tunnel=new T.Color(0x292e39)
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],lap:Lap){
    const {x,z}=cars[0].position
    visible(x,z)
    const shade=cover(lap.progress,lap.deck)
    sun.intensity=3.32*(1-.91*shade)
    sky.intensity=1.31-.6*shade
    scene.environmentIntensity=.79-.53*shade
    fog.color.copy(dusk).lerp(tunnel,shade)
    animate(lap.progress,clock.value,cars,lap.traffic)
    surface.prepare(renderer,scene,camera,cars,lap.progress)
  }
  return {city:true,scene,sun,sunOffset,illuminate:(night:number)=>{art.cityNight.value=night},weather:(dt:number)=>{clock.value+=dt},prepare}
}

