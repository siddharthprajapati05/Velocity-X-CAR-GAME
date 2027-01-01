import * as T from 'three'
import { lightCourse } from '../course.ts'
import { district, plane, drum, solid, random, type District } from '../nyc/kit.ts'
import { landscape } from './landscape.ts'
import { japan, heightAt, crossingAt } from './route.ts'
import { pavement, point, roadway, signs } from './road.ts'
import { pagoda, shops, torii, wires } from './village.ts'

const streets=[[960,1248],[1512,1848],[2112,2256],[6528,7104],[7424,7664]]
const waterGates=[[86,31],[8040,57],[8360,-56],[11850,25]]
const gates=[...waterGates,[660,-21],[2060,21],[3890,-32],[6120,24],[9200,18]]
const temples=[[166,-44],[2290,39],[6010,-45],[7360,43],[11590,-48]]
const blossom=(m:number)=>m<2650 || m>11400 || (m>3550 && m<4700) || (m>6480 && m<7750)
const lakeSide=(m:number,s:number)=>s===1 && (m<1780 || m>11680)
const village=(m:number)=>streets.some(([a,b])=>m>=a && m<b)
const smooth=T.MathUtils.smoothstep
const mountain=(m:number)=>m>8570 && m<11400
const cliffSide=(m:number)=>m<9440 || m>10580?-1:1
function ground(m:number,x:number):number{
  const r=Math.abs(x),s=Math.sign(x)
  if(r>109){
    const base=ground(m,s*109)
    if(base<=-3)return -4
    const t=(r-109)/93
    const ridge=7*Math.sin(m*.095+r*.04)+4*Math.sin(m*.23-s*r*.08)
    return T.MathUtils.lerp(base,-4,t)+ridge*4*t*(1-t)*smooth(base,0,30)
  }
  const crossing=crossingAt(m)
  if(crossing){
    if(crossing.lake)return -3
    const depth=smooth(Math.min(m-crossing.start,crossing.end-m),0,62)
    const valley=1-smooth(r,crossing.spread+20,109)
    const knoll=9*Math.sin(m*.063+s)+6*Math.cos(m*.024+s*r*.06)
    return Math.max(-3,heightAt(m)-1.6-depth*valley*(52+6*Math.sin(m*.051))+(8+knoll)*(1-valley))
  }
  if(mountain(m)){
    const rough=1+.24*Math.sin(m*.071)+.13*Math.sin(m*.35+r)
    const cut=smooth(r,14,43)
    const inside=smooth(m,9350,9530)*(1-smooth(m,10490,10670))
    const high=s===1?inside:1-inside
    const slope=T.MathUtils.lerp(-smooth(r,14,108)*rough*61,cut*rough*25+Math.max(0,r-43)*.32,high)
    return heightAt(m)-.18+slope*smooth(Math.min(m-8570,11400-m),0,94)
  }
  if(lakeSide(m,s))return Math.max(-3,-.12-1.25*Math.max(0,r-15))
  const ridge=.5+.25*Math.sin(m*.035+s)+.25*Math.sin(m*.074+r*.12)
  const hill=smooth(r,30,109)
  const slope=m>3100 && m<6500
  const edge=smooth(r,60,109)
  const shore=smooth(Math.abs(m-8200),300,410)
  return T.MathUtils.lerp(-3,heightAt(m)-.11+hill*(slope?19+54*ridge:5+24*ridge),1-edge*(1-shore))
}

// The embankments share every road seam. The apron below the outer
// ridge rolls down into the lake well clear of the driving surface.
function banks(b:District,start:number,end:number,material:T.Material){
  const xyz:number[]=[],uv:number[]=[],colors:number[]=[],index:number[]=[]
  const widths=[0,11.5,13,15,17,21,26,31,39,50,66,82,95,109,125,141,160,180,202]
  const n=widths.length
  for(const s of [-1,1])for(let m=start;m<=end;m+=4){
    for(const r of widths){
      const x=s*r,p=japan.circuitPoint(m,x),k=xyz.length/3
      // Close the back of each ridge down to the lake. It is visible
      // from below where the route doubles back above the climb.
      const y=ground(m,x)-(r===0?.4:0)
      xyz.push(p.x,y,p.z)
      uv.push((p.x+y*.65)/5,(p.z+y*.35)/5)
      const shade=(.88+.11*Math.sin(m*.32+x)+.18*Math.cos(m*.025+x*.2))*(r>39?.65:1)
      if(mountain(m) && r<39)colors.push(.83*shade,.81*shade,.77*shade)
      else if(r<=15 || (village(m) && r<30))colors.push(1.2,1.16,1.09)
      else colors.push(.75*shade,1.13*shade,.52*shade)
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
  b.register(mesh,1550,false)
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
        outgoingLight=mix(diffuseColor.rgb,outgoingLight,.28);
        #include <opaque_fragment>`)
    }
    return mat
  }
  const leaves=foliage(sakura,'Cherry blossoms'),needles=foliage(cedar,'Japanese cedars')
  const rand=random(216)
  return (b:District,m:number,s:number)=>{
    const crossing=crossingAt(m)
    if(crossing?.lake)return
    const cliff=mountain(m) && s===cliffSide(m)
    const shore=lakeSide(m,s)
    const town=village(m)
    const clear=temples.some(([a,x])=>s*x>0 && m>a-143 && m<a+13)
    const gate=gates.some(([a,x])=>s*x>0 && m>a-40 && m<a+7)
    function tree(x:number,h:number,pink:boolean){
      const width=h*(pink?1.12+rand()*.29:.45+rand()*.19)
      const line=japan.circuitPoint(m)
      const yaw=Math.atan2(38,-16)-Math.atan2(line.tangentX,line.tangentZ)+rand()*.33-.16
      const y=ground(m,s*x)+h*(pink?.457:.48)-(x>30?3:0)
      const color=pink?[0xffe3ee,0xfff7fb,0xf4c6d0,0xffefde][Math.floor(rand()*4)]:[0xc0cbb9,0xebebd3,0xc6dad8,0xffffff][Math.floor(rand()*4)]
      b.put(m,x*s,y,width,h,1,color,pink?leaves:needles,plane,yaw)
    }
    if(!shore && heightAt(m)>16){
      for(const x of [124,143,166,183]){
        if(ground(m,s*x)>1)tree(x+rand()*6,17+rand()*14,false)
      }
    }
    if(crossing){
      for(let j=0;j<4;j++)tree(63+10*j+rand()*8,16+rand()*18,false)
      return
    }
    if(mountain(m)){
      if(cliff){
        tree(36+rand()*13,13+rand()*12,false)
        tree(63+rand()*27,17+rand()*13,false)
        if(rand()<.25)tree(16+rand()*2,10+rand()*6,false)
      }else if(rand()<.65)tree(45+rand()*45,19+rand()*15,false)
      return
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

// Layered basalt cuts on the uphill shoulder and a clear view down the
// opposite slope. Share one faceted rock mesh across the whole pass.
function basaltMesh(){
  const mesh=new T.IcosahedronGeometry(.5,2)
  const {position}=mesh.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const k=1+.14*Math.sin(x*23+y*15)*Math.cos(z*18)+.09*Math.sin(y*33)
    position.setXYZ(i,x*k,y*k,z*k)
  }
  mesh.computeVertexNormals()
  return mesh
}
const basalt=basaltMesh()
function mountainPass(b:District,start:number,end:number,rand:()=>number,rock:T.Material){
  b.lod(455)
  for(let m=start;m<end;m+=4){
    if(!mountain(m) || crossingAt(m))continue
    const s=cliffSide(m),y=heightAt(m)
    const h=3+rand()*5
    const tint=[0x686962,0x77776d,0x5e6060,0x828074][Math.floor(rand()*4)]
    b.put(m,s*(20+rand()*2),y+h*.16,8,h*1.8,9,tint,rock,basalt,rand(),rand()*.36,s*.28)
    b.put(m,s*26,y+h*.76,13,12,15,tint,rock,basalt,rand(),rand(),s*.45)
    if(m%8===0)b.put(m,s*(14.8+rand()),y+.15,2.3,2.6,3.8,0x555a4a,rock,basalt,rand())
    if(m%16===0){
      b.put(m,-s*11.95,y+.86,.14,2.15,.15,0xe2e0d8)
      b.put(m,-s*11.95,y+1.65,.16,.37,.16,0xcb5327)
    }
  }
}

export function buildJapan(tar:T.Texture,fuji:T.Texture,sakura:T.Texture,cedar:T.Texture,facades:T.Texture,ridges:T.Texture,stone:T.Texture){
  const scene=new T.Scene()
  scene.background=new T.Color(0xbdd8ea)
  scene.fog=new T.FogExp2(0x89a3b0,.0022)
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
  const earth=new T.MeshLambertMaterial({map:tar,vertexColors:true,side:T.DoubleSide})
  const rock=new T.MeshLambertMaterial({map:stone,color:new T.Color().setScalar(7)})
  const store=shops(facades),rand=random(29)
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  for(let start=0;start<12000;start+=200){
    const end=start+200
    const b=district(scene,japan,'Japan')
    roadway(b,start,end,surface.material,boards)
    banks(b,start,end,earth)
    mountainPass(b,start,end,rand,rock)
    // Lanterns face the carriageway beside the lakeshore shrines and shops.
    b.lod(245)
    for(let m=start+12;m<end;m+=20){
      if(crossingAt(m) || !village(m) && !gates.some(([gate])=>Math.abs(gate-m)<105))continue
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
    petals.visible=blossom(m) && !crossingAt(m)
  }
  return {japan:true,scene,sun,sunOffset,weather,prepare,illuminate}
}
