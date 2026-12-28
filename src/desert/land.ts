import * as T from 'three'
import { groundStation,profile,smooth,split,tunnelEnd,tunnelStart } from './route.ts'
import { pi,pos,random,type Batch } from './kit.ts'

export const pool=pos(4090,-37,0,-1)
const spacing=5,columns=720,rows=720,ox=-2400,oz=-1400
function relief(x:number,z:number){
  const {m,side}=groundStation(x,z,-1)
  const {height,shift}=profile(m,-1)
  const dist=Math.abs(side-shift)
  const fork=split(m)
  const roll=8*Math.sin(x*.032+Math.sin(z*.039))+12*Math.sin(.022*z+.009*x)+6*Math.cos(.052*x+.019*z)
  const ridges=1-Math.abs(Math.sin(.028*x+.018*z+.7*Math.sin(z*.027)))
  const dunes=14+roll+12*ridges
  let h=height-.37
  if(fork===250){
    const edge=Math.abs(side-shift+5.8)
    return h+smooth((edge-15)/39)*(13+roll*.4+ridges*7)
  }
  if(fork===3550){
    const upper=profile(m,1)
    const width=side-upper.shift
    // A shelf rises to meet the mountain highway. Keep the village level.
    const rise=smooth((width+5)/12)*smooth((side-shift-8)/14)
    const outward=Math.max(width,shift-side)
    const lake=Math.hypot((x-pool.x)/19,(z-pool.z)/47)
    return h+(upper.height-height-1.65)*rise+smooth((outward-67)/65)*dunes-1.85*smooth((1.14-lake)/.31)
  }
  if(m>=5480 && m<=6480){
    h-=Math.max(0,2.16-.09*Math.min(Math.abs(m-5730),Math.abs(m-6250)))
  }
  const flat=m<220||m>7730||m>3110&&m<3490||m>4650&&m<5000?55:17
  return h+smooth((dist-flat)/73)*dunes
}
export function landscape(scene:T.Scene,b:Batch,sand:T.Texture,stone:T.Texture,clock:{value:number}){
  const elevations=new Float32Array((columns+1)*(rows+1))
  const sample=(ix:number,iz:number)=>elevations[ix+iz*(columns+1)]
  for(let iz=0;iz<=rows;iz++)for(let ix=0;ix<=columns;ix++)
    elevations[ix+iz*(columns+1)]=relief(ox+ix*spacing,oz+iz*spacing)
  // Barycentric sampling of the rendered triangles also anchors moving feet.
  function floor(x:number,z:number){
    const u=(x-ox)/spacing,v=(z-oz)/spacing
    const i=Math.floor(u),j=Math.floor(v),a=u-i,c=v-j
    const l=sample(i+1,j),r=sample(i,j+1)
    return a+c<=1?sample(i,j)*(1-a-c)+a*l+c*r:sample(i+1,j+1)*(a+c-1)+(1-c)*l+(1-a)*r
  }
  const sandMat=new T.MeshStandardMaterial({map:sand,roughness:1})
  sandMat.name='Wind ripples'
  sandMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 grains=texture2D(map,vMapUv*.16).rgb;
      vec3 drifts=texture2D(map,vMapUv*.011).rgb;
      diffuseColor.rgb*=mix(grains,drifts,.43)*(.95+.07*sin(vMapUv.x*.031+vMapUv.y*.013));`)
  }
  for(let i=0;i<columns;i+=60)for(let j=0;j<rows;j+=60){
    const geo=new T.PlaneGeometry(300,300,60,60).rotateX(-pi/2)
    for(let k=0;k<geo.attributes.position.count;k++){
      const ix=i+k%61,iz=j+Math.floor(k/61)
      const x=ox+ix*spacing,z=oz+iz*spacing
      geo.attributes.position.setXYZ(k,x,sample(ix,iz),z)
      geo.attributes.uv.setXY(k,x,z)
    }
    geo.computeVertexNormals()
    const tile=new T.Mesh(geo,sandMat)
    tile.receiveShadow=true
    tile.name='Aeolian dune field'
    scene.add(tile)
  }
  const rand=random(80732)
  const cliff=new T.MeshStandardMaterial({map:stone,roughness:1})
  cliff.name='Stratified sandstone'
  cliff.onBeforeCompile=s=>{
    s.uniforms.heatTime=clock
    s.vertexShader='uniform float heatTime;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      float heat=smoothstep(80.,380.,gl_Position.w);
      gl_Position.x+=heat*.0012*gl_Position.w*sin(gl_Position.y*2.+heatTime*3.4);
    `)
  }
  // Eroded caps, shelves and talus, with correlated fluting across the strata.
  const shapes=Array.from({length:6},(_,i)=>{
    const g=new T.CylinderGeometry(.5,.5,1,22,15)
    const p=g.attributes.position
    const cuts=Array.from({length:22},()=>.82+rand()*.23)
    const seam=Array.from({length:16},()=>rand()*.09)
    for(let k=0;k<p.count;k++){
      const a=Math.atan2(p.getX(k),p.getZ(k)),j=(Math.round(22*a/(pi*2))+22)%22
      const t=p.getY(k)+.5
      const wall=1-.38*Math.min(1,t*3)-t*(.10+.04*i)+seam[Math.round(t*15)]-.07*Math.cos(t*17+i)
      const r=wall*cuts[j]
      p.setXYZ(k,p.getX(k)*r,p.getY(k)+t*(.04*Math.cos(a*3+i)+.07*Math.sin(a*2)),p.getZ(k)*r)
      const uv=g.attributes.uv
      uv.setXY(k,uv.getX(k)*4,uv.getY(k)*2)
    }
    g.computeVertexNormals()
    return g
  })
  function mesa(p:T.Vector3,w:number,h:number,d:number){
    const base=floor(p.x,p.z)
    b.put(p.setY(Math.min(base,-1)+h*.5-6),w,h+12,d,[0xe3b090,0xffdfb7,0xe5b69c,0xfbe2c7][Math.floor(rand()*4)],cliff,shapes[Math.floor(rand()*shapes.length)],rand()*.55)
  }
  for(let m=0;m<8000;m+=35+rand()*28){
    if(m>7080 && m<7800)continue
    const side=rand()>.5?1:-1
    const peak=m>1550 && m<2820 || m>3500 && m<4510
    const h=(peak?96:31)+rand()*(peak?142:81)
    const distance=(peak?165:185)+rand()*160
    const p=pos(m,side*distance)
    const {side:near}=groundStation(p.x,p.z)
    if(Math.abs(near)<142)continue
    mesa(p,75+rand()*130,h,75+rand()*96)
  }
  for(let m=320;m<1190;m+=18+rand()*14){
    for(const side of [-1,1]){
      const p=pos(m,-5.8+side*(39+rand()*16),0,-1)
      const over=profile(m,1).shift+5.8
      if(Math.abs(p.x-over)<31)continue
      mesa(p,32+rand()*23,22+rand()*54,39)
    }
  }
  // A sunlit escarpment frames the tunnel exit and the turn south.
  for(let i=0;i<8;i++)mesa(pos(2795+i*13,75+rand()*43),61,44+rand()*76,59)
  for(let m=3590;m<4510;m+=21+rand()*26)
    mesa(pos(m,58+rand()*22,0,1),66,60+rand()*135,72)
  for(let m=tunnelStart+15;m<tunnelEnd;m+=32){
    for(const side of [-1,1])mesa(pos(m,(75+rand()*56)*side),88,54+rand()*115,84)
  }
  const stoneChip=new T.DodecahedronGeometry(.5,0)
  const brush=new T.IcosahedronGeometry(.5,0)
  const grass=new T.ConeGeometry(.5,1,4)
  for(let i=0;i<3600;i++){
    const m=rand()*8000
    if(m>=tunnelStart && m<=tunnelEnd)continue
    const deck=split(m)===undefined?0:-1
    const side=(rand()>.5?1:-1)*(14+rand()**2*65)
    const p=pos(m,side,0,deck)
    if(deck && side>0 || m>3950&&m<4220 || m>7150&&m<7740 && Math.abs(side)>35)continue
    p.y=floor(p.x,p.z)
    const scale=.12+rand()**2*2.6
    if(rand()<.58){
      b.put(p,scale,scale*.83,scale*1.52,rand()<.5?0xab6441:0xde9d65,undefined,stoneChip,rand()*pi)
    }else{
      b.put(p,scale*.84,scale*.55,scale,0x726c32,undefined,brush)
      for(let k=0;k<7;k++)b.put(p.clone().add(new T.Vector3(0,scale*.18,0)),scale*.095,scale*.69,scale*.16,k%2?0xa6944a:0x72773b,undefined,grass,k*2.4,.34+rand()*.68)
    }
  }
  const water=new T.MeshStandardMaterial({color:0x11958f,roughness:.22,metalness:.44})
  water.onBeforeCompile=s=>{
    s.uniforms.wind=clock
    s.fragmentShader='uniform float wind;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 p=vViewPosition.xz;
      normal=normalize(normal+.085*vec3(sin(dot(p,vec2(2.,7.))+wind),cos(p.y*5.+wind),sin(p.x*3.-wind)));`)
  }
  const lake=new T.Mesh(new T.CircleGeometry(1,96),water)
  lake.rotation.x=-pi/2
  lake.scale.set(23,54,1)
  lake.position.copy(pool);lake.position.y=-3.64
  lake.name='Date grove spring'
  scene.add(lake)
  return floor
}
export type Floor=ReturnType<typeof landscape>
