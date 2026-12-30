import * as T from 'three'
import { lightCourse } from '../course.ts'
import { district, plane, drum, solid, random, type District } from '../nyc/kit.ts'
import { landscape } from './landscape.ts'
import { japan, heightAt } from './route.ts'
import { bridge, pavement, point, roadway, signs } from './road.ts'
import { pagoda, shops, torii, wires } from './village.ts'

const streets=[[960,1248],[1512,1848],[2700,3036],[4188,4572],[6528,7104],[9000,9288],[10944,11376]]
const waterGates=[[86,31],[8000,45],[8450,-49],[11850,25]]
const gates=[...waterGates,[526,-19],[2145,21],[4550,-40],[6120,24],[10050,22]]
const temples=[[166,-44],[2290,39],[5780,-45],[8720,45],[11190,-48]]
const blossom=(m:number)=>m<2650 || m>10000 || (m>3550 && m<4700) || (m>6480 && m<7750) || (m>8580 && m<9320)
const lakeSide=(m:number,s:number)=>s===1 && (m<1780 || m>11680)
const village=(m:number)=>streets.some(([a,b])=>m>=a && m<b)
function ground(m:number,x:number){
  const r=Math.abs(x),s=Math.sign(x)
  if(bridge(m))return -3
  if(lakeSide(m,s))return Math.max(-3,-.12-1.25*Math.max(0,r-15))
  const ridge=.5+.25*Math.sin(m*.035+s)+.25*Math.sin(m*.074+r*.12)
  const hill=T.MathUtils.smoothstep(r,30,109)
  const slope=(m>3100 && m<6500) || (m>9310 && m<10400)
  const edge=T.MathUtils.smoothstep(r,60,109)
  const shore=T.MathUtils.smoothstep(Math.abs(m-8200),300,410)
  return T.MathUtils.lerp(-3,heightAt(m)-.11+hill*(slope?19+54*ridge:5+24*ridge),1-edge*(1-shore))
}

// The embankments share every road seam. Cap the width inside hairpins
// below the tightest radius so distant terrain cannot fold into the lane.
function banks(b:District,start:number,end:number,material:T.Material){
  const xyz:number[]=[],uv:number[]=[],colors:number[]=[],index:number[]=[]
  const widths=[11.5,13,15,17,21,26,31,39,50,66,82,95,109]
  const n=widths.length
  for(const s of [-1,1])for(let m=start;m<=end;m+=4){
    for(const r of widths){
      const x=s*r,p=japan.circuitPoint(m,x),k=xyz.length/3
      xyz.push(p.x,ground(m,x),p.z)
      uv.push(p.x/5,p.z/5)
      const shade=(.88+.11*Math.sin(m*.32+x)+.18*Math.cos(m*.025+x*.2))*(r>39?.65:1)
      if(r<=15 || (village(m) && r<30))colors.push(1.4,1.31,1.13)
      else colors.push(.95*shade,1.45*shade,.47*shade)
      if(m>start && r>widths[0]){
        if(s>0)index.push(k-n-1,k-1,k,k-n-1,k,k-n)
        else index.push(k-n-1,k,k-1,k-n-1,k-n,k)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  mesh.name='Fuji foothills'
  b.register(mesh,730,false)
}

function nursery(sakura:T.Texture,cedar:T.Texture){
  // Upright tree cutouts face the eye. Their sun-facing instance transforms
  // also provide a consistent silhouette for the separate shadow pass.
  function foliage(map:T.Texture,name:string){
    const mat=new T.MeshLambertMaterial({map,alphaTest:map===cedar?.78:.42,side:T.DoubleSide})
    mat.name=name
    mat.customProgramCacheKey=()=>name
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        vec3 center=instanceMatrix[3].xyz;
        vec2 dir=normalize(cameraPosition.xz-center.xz);
        vec3 across=vec3(dir.y,0.,-dir.x);
        vec3 p=center+across*position.x*length(instanceMatrix[0].xyz);
        p.y+=position.y*instanceMatrix[1].y;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;`)
      // Remove the pale matte around the finest cedar needles.
      if(map===cedar)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if(diffuseColor.b>.19)discard;
        diffuseColor.rgb*=vec3(.68,.8,.76);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight=diffuseColor.rgb;
        #include <opaque_fragment>`)
    }
    return mat
  }
  const leaves=foliage(sakura,'Cherry blossoms'),needles=foliage(cedar,'Japanese cedars')
  const rand=random(216)
  return (b:District,m:number,s:number)=>{
    if(bridge(m))return
    const shore=lakeSide(m,s)
    const town=village(m)
    const clear=temples.some(([a,x])=>s*x>0 && m>a-143 && m<a+13)
    const gate=gates.some(([a,x])=>s*x>0 && m>a-40 && m<a+7)
    function tree(x:number,h:number,pink:boolean){
      const width=h*(pink?1.12+rand()*.29:.45+rand()*.19)
      const line=japan.circuitPoint(m)
      const yaw=Math.atan2(38,-16)-Math.atan2(line.tangentX,line.tangentZ)+rand()*.33-.16
      const y=ground(m,s*x)+h*(pink?.457:.48)-(x>30?3:0)
      const color=pink?[0xffe3ee,0xfff7fb,0xf4c6d0,0xffefde][Math.floor(rand()*4)]:0xffffff
      b.put(m,x*s,y,width,h,1,color,pink?leaves:needles,plane,yaw)
    }
    if(!clear && !gate && !town && (!shore || m<14 || (m>90 && rand()<.32))){
      const pink=blossom(m) || rand()<.09
      tree(shore?14.5:15.5+rand()*3,pink?9+rand()*5:13+rand()*10,pink)
    }
    if(shore)return
    if(!town && !gate){
      // Low hedges along the approach to the shrines.
      for(let j=0;j<3;j++){
        const z=m+j*2.63, x=s*(13.4+Math.sin(z*.28)*.5)
        const h=1.6+Math.cos(z*.23)*.45
        b.put(z,x,heightAt(z)-.34,3.2,h,1,0x6d9441,needles,plane)
      }
    }
    for(let j=0;j<5;j++){
      const r=31+j*15+rand()*11
      if(r<62 && clear)continue
      tree(r,15+rand()*19,j===0 && blossom(m) && rand()<.48)
    }
  }
}

export function buildJapan(tar:T.Texture,fuji:T.Texture,sakura:T.Texture,cedar:T.Texture,facades:T.Texture,ridges:T.Texture){
  const scene=new T.Scene()
  scene.background=new T.Color(0xbdd8ea)
  scene.fog=new T.FogExp2(0x577988,.0022)
  scene.environmentIntensity=.47
  const {sun,sky}=lightCourse(scene)
  const sunOffset=new T.Vector3(38,34,-16)
  sun.position.copy(sunOffset)
  sun.color.setHex(0xffeccf)
  sun.intensity=2.63
  sky.color.setHex(0xe0edff)
  sky.groundColor.setHex(0xd6c9b4)
  sky.intensity=1.68
  const {weather,petals}=landscape(scene,fuji,ridges,waterGates)
  const paper=new T.MeshBasicMaterial()
  paper.name='Festival lanterns'
  function illuminate(night:number){
    paper.color.setRGB(.92+night*2.1,.089+night*.48,.035+night*.071)
  }
  illuminate(0)
  const surface=pavement(tar),boards=signs(),plant=nursery(sakura,cedar)
  const earth=new T.MeshLambertMaterial({map:tar,vertexColors:true})
  const store=shops(facades),rand=random(29)
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  for(let start=0;start<12000;start+=200){
    const end=start+200
    const b=district(scene,japan,'Japan')
    roadway(b,start,end,surface.material,boards)
    banks(b,start,end,earth)
    // Lanterns face the carriageway beside the lakeshore shrines and shops.
    b.lod(245)
    for(let m=start+12;m<end;m+=20){
      if(!village(m) && !gates.some(([gate])=>Math.abs(gate-m)<105))continue
      for(const s of [-1,1]){
        const base=heightAt(m)
        b.put(m,12.22*s,base+1.79,.15,3.58,.15,0x512721)
        b.put(m,11.82*s,base+3.38,1.12,.13,.15,0x512721)
        b.put(m,11.43*s,base+2.94,.48,.66,.48,0xfffaf4,paper,drum)
        for(const h of [2.57,3.30])b.put(m,11.43*s,base+h,.4,.09,.4,0x39211c,solid,drum)
      }
    }
    b.lod(650)
    for(let m=start;m<end;m+=8){
      for(const s of [-1,1])plant(b,m+rand()*5,s)
    }
    for(const [a,z] of streets){
      for(let m=a;m<z;m+=16){
        if(m<start || m>=end)continue
        for(const s of [-1,1])if(!lakeSide(m,s) && rand()<.86)store(b,m,s,rand)
      }
      for(let m=a;m<z;m+=48)if(m>=start && m<end && !lakeSide(m,1))wires(b,m,m+48>=z)
    }
    for(const [m,x] of temples)if(m>=start && m<end)pagoda(b,m,x)
    for(const [m,x] of gates)if(m>=start && m<end)torii(b,m,x)
    sectors.push({center:point(start+100,0),show:b.finish()})
  }
  function prepare(_renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[]){
    for(const sector of sectors)sector.show(sector.center.distanceTo(camera.position)-100)
    surface.prepare(cars)
    const m=japan.projectOntoTrial(camera.position.x,camera.position.z).meters
    petals.visible=blossom(m)
  }
  return {japan:true,scene,sun,sunOffset,weather,prepare,illuminate}
}
