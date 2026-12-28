import * as T from 'three'
import {box,lit,metal,pi,plane,random,district,type District} from '../nyc/kit.ts'
import {caldera,elevation,bridges,launches,gate,exit} from './route.ts'

const steel=0x373747,ember=0xff601a,gold=0xffc556
function at(m:number,side:number,h:number){
  const p=caldera.circuitPoint(m,side)
  return new T.Vector3(p.x,elevation(m)+h,p.z)
}
function sign(label:string){
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=192
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#121421'
  ctx.fillRect(0,0,1536,192)
  ctx.fillStyle='#ff5921'
  for(let i=0;i<4;i++)for(const s of [-1,1])ctx.fillRect(751+s*(554+51*i),0,34,192)
  ctx.fillStyle='#fff2d0'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='italic 900 116px Arial'
  ctx.fillText(label,768,99,1010)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map})
}
function asphalt(texture:T.Texture,time:{value:number}){
  const material=new T.MeshStandardMaterial({map:texture,color:0x77737f,roughness:.59,metalness:.13})
  const poses=Array.from({length:6},()=>new T.Vector4())
  const lifts=poses.map(()=>0)
  const count={value:0}
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{poses:{value:poses},lifts:{value:lifts},count,time})
    s.vertexShader='attribute float jump; varying vec3 roadUV,world;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      world=position;roadUV=vec3(uv,jump);`)
    s.fragmentShader=`varying vec3 roadUV,world;
      uniform vec4 poses[6];
      uniform float time,lifts[6];
      uniform int count;
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=roadUV.xy;
      float edge=abs(p.x);
      float grit=texture2D(map,p*.115).r;
      diffuseColor.rgb*=.29+grit*1.7;
      float line=1.-smoothstep(.07,.12,abs(edge-10.32));
      float dash=(1.-smoothstep(.04,.093,abs(edge-3.45)))*step(.66,fract(p.y/9.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.73,.6),max(line,dash)*.89);
      if(abs(p.y)<1.5 || p.y>9998.5){
        float tile=mod(floor(p.x*1.33)+floor(p.y*1.33333333),2.);
        diffuseColor.rgb=vec3(.04+tile*.91);
      }
      if(roadUV.z>.1){
        float stripe=step(.47,fract((p.y+edge*.65)*.22));
        diffuseColor.rgb=mix(vec3(.024,.02,.031),vec3(1.,.23,.012),stripe);
        totalEmissiveRadiance+=vec3(.74,.108,.001)*stripe;
      }
      float lamps=.34+.66*pow(.5+.5*cos(p.y*.7854),4.);
      float glow=exp(-.39*(11.6-edge))*lamps*(.6+grit);
      totalEmissiveRadiance+=glow*vec3(.86,.112,.009);
      if((p.y<550. || p.y>1180.) && roadUV.z<.1){
        float fracture=sin(p.x*2.2+p.y)*.12+sin(p.x*4.-p.y*.7)*.13+grit*.9;
        float rift=abs(mod(p.y+p.x*.51+sin(p.x*1.35)*.29+fracture+8.,83.)-41.);
        float hot=1.-smoothstep(.03,.17,rift);
        float shoulder=smoothstep(9.2,11.4,edge+.42*sin(p.y)+fracture);
        float pulse=.66+.28*sin(time*3.+p.y*1.9+p.x+grit*8.);
        totalEmissiveRadiance+=vec3(1.,.24,.014)*(hot+shoulder)*pulse*1.72
          +vec3(.58,.037,.001)*exp(-2.*rift);
      }
    `).replace('#include <opaque_fragment>',`
      float shade=0.;
      for(int i=0;i<6;i++){
        if(i>=count)break;
        vec2 delta=world.xz-poses[i].xy;
        vec2 front=poses[i].zw;
        vec2 q=abs(vec2(dot(delta,front),dot(delta,vec2(front.y,-front.x))));
        float height=abs(world.y-lifts[i]);
        vec2 d=max(q-vec2(1.65,.76),vec2(0.));
        shade=max(shade,exp(-dot(d,d)*4./(1.+height))/(1.+height*.64));
      }
      outgoingLight*=1.-.83*shade;
      #include <opaque_fragment>
    `)
  }
  function shadows(cars:T.Group[]){
    count.value=cars.length
    cars.forEach(({position:p,rotation:r},i)=>{
      poses[i].set(p.x,p.z,Math.sin(r.y),Math.cos(r.y))
      lifts[i]=p.y
    })
  }
  return {material,shadows}
}
function surface(b:District,start:number,mat:T.Material){
  const pos:number[]=[],uv:number[]=[],jump:number[]=[],indices:number[]=[]
  for(let m=start;m<=start+250;m+=2){
    const i=pos.length/3
    for(const x of [-11.6,11.6]){
      pos.push(...at(m,x,0).toArray())
      uv.push(x,m)
      jump.push(+launches.some(lip=>m>=lip-26 && m<=lip))
    }
    if(m<start+250)indices.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('jump',new T.Float32BufferAttribute(jump,1))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const road=new T.Mesh(geo,mat)
  road.name='Caldera asphalt'
  road.receiveShadow=true
  b.register(road,770,false)
}

function crossing(b:District,start:number,end:number){
  const first=start+270,last=end-270
  for(const m of [first,last]){
    const y=elevation(m)
    for(const s of [-1,1]){
      b.put(m,s*13,y+15,2.2,75,3,steel,metal)
      b.put(m,s*13,y+52.7,2.4,.6,3.2,ember,lit)
      b.put(m-1.55,s*13,y+24,.32,48,.12,gold,lit)
    }
    for(const h of [26,46])b.put(m,0,y+h,27,1.5,2.1,steel)
    for(const s of [-1,1])b.beam(at(m,s*12,27),at(m,-s*12,45),1.2,1.2,steel)
  }
  for(const s of [-1,1]){
    const cable=(m:number)=>{
      const t=(m-first)/(last-first)
      return at(m,s*13,6+45*(2*t-1)**2)
    }
    for(let m=first;m<last;m+=10){
      b.beam(cable(m),cable(m+10),.42,.42,gold,lit)
      b.beam(at(m,s*13,0),cable(m),.22,.22,steel)
    }
    b.beam(at(first-240,13*s,0),cable(first),.42,.42,gold,lit)
    b.beam(at(last+240,13*s,0),cable(last),.42,.42,gold,lit)
  }
  // A second viaduct crosses the lava under the high road.
  const m=start+480
  b.put(m,0,1,510,2,18,steel)
  for(const s of [-1,1]){
    b.put(m+s*8,0,2.6,510,.7,.5,ember,lit)
    for(let x=-240;x<=240;x+=30)b.put(m+s*6,x,-3,3,8,3,steel)
  }
}
export function highway(scene:T.Scene,tar:T.Texture,rock:T.Texture,time:{value:number}){
  const {material,shadows}=asphalt(tar,time)
  const rand=random(1284)
  const basalt=new T.MeshStandardMaterial({map:rock,color:0x554759,roughness:.96,flatShading:true})
  const boulder=new T.DodecahedronGeometry(.5,0)
  const banners=new Map([
    [0,sign('CALDERA   RUN')],[gate,sign('GLASS   GATE')],[exit,sign('SECTOR   02')],
    [4410,sign('SKY   CROSSING')],[6110,sign('MAGMA   SPAN')],[9680,sign('FINAL   320 M')]
  ])
  const flames:number[]=[]
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  // The suspension cables span multiple sectors and remain visible from both approaches.
  const spans=district(scene,caldera)
  for(const [a,z] of bridges)crossing(spans,a,z)
  spans.finish()
  for(let start=0;start<10000;start+=250){
    const b=district(scene,caldera)
    b.lod(700)
    surface(b,start,material)
    for(const [m,mat] of banners)if(m>=start && m<start+250){
      const y=elevation(m)
      for(const s of [-1,1])b.put(m,s*12.1,y+5.4,1.2,11.2,1.2,steel)
      b.put(m,0,y+9.9,25.4,3.2,1.1,steel)
      b.put(m-.61,0,y+9.9,25.2,3.15,1,0xffffff,mat,plane,pi)
      b.put(m-.62,0,y+8.31,25.2,.13,.15,gold,lit)
    }
    for(let m=start;m<start+250;m+=2){
      const y=elevation(m)
      const tunnel=m>=gate && m<exit
      const viaduct=bridges.some(([a,z])=>m>=a && m<z)
      const bend=caldera.bends.find(p=>m>=p.start-35 && m<p.start+p.size)
      const dy=elevation(m+2)-y
      b.put(m+1,0,y+dy/2-.79,23.25,1.53,2.32,steel,undefined,box,0,-Math.atan2(dy,2))
      if(m%30===0)b.put(m,0,(y-7)/2,8,y+6,4,steel)
      if(tunnel){
        if(m%12===0){
          b.put(m,0,33+rand()*9,80,42,56,0xcaa292,basalt,boulder,rand())
          for(const s of [-1,1])b.put(m,s*32,11,32,52,37,0xd6a693,basalt,boulder,rand())
        }
        b.put(m+1,0,9.8,28,1.8,2.1,0x1f202b)
        for(const s of [-1,1]){
          b.put(m+1,s*12.5,4.4,1.5,9.4,2.1,0x343443)
          b.put(m+1,s*10.98,7.91,2.9,.5,2.1,steel,metal,box,0,0,-s*.78)
          b.put(m+1,s*11.63,3,.22,.24,2.1,ember,lit)
          if(m%12===0){
            b.put(m,s*8,8.7,.45,.16,7,0x93eaff,lit)
            b.put(m,s*11.47,4.02,.44,7.8,.47,0x79809d,metal)
            b.put(m,s*11.19,4,.12,5,.28,0x62d9ff,lit)
          }
        }
      }
      if(m%4!==0)continue
      for(const s of [-1,1]){
        const x=s*11.48
        b.beam(at(m,x,.48),at(m+4,x,.48),.45,.93,steel)
        b.beam(at(m,x,.96),at(m+4,x,.96),.17,.13,ember,lit)
        b.put(m,x,y+1,.46,.51,.5,metalColor(m),metal)
        if(m%8===0)b.put(m,x,y+1.28,.36,.16,.39,gold,lit)
        if(bend && s===-bend.turn && m%16===0){
          b.put(m,s*11.94,y+2.6,3,2.35,.32,0x161721,undefined,box,s*.55)
          for(const h of [-1,1])b.put(m-.23,s*11.88,y+2.6+h*.43,1.59,.34,.2,gold,lit,box,s*.55,0,h*s*.61)
        }
        if(tunnel)continue
        if(!viaduct && m%8===0 && (Math.cos(m*.013+s)>.18 || Math.abs(m-gate)<45)){
          const tall=m>gate-95 && m<exit+140
          const h=tall?30+rand()*42:5+rand()**3*40
          b.put(m,s*(30+rand()*25),h*.27-5,17+rand()*15,h,16+rand()*11,0xb5a3ae,basalt,boulder,rand()*2)
          b.put(m,17*s,-2,9,7+rand()*7,10,0xd59980,basalt,boulder,rand())
        }
        if(rand()<.27 || m%120===0){
          const height=2+rand()**2*7
          const side=s*(10.35+rand()*1.5)
          for(let j=0;j<3;j++)flames.push(...at(m+j,side,.11).toArray(),height*(.62+rand()*.65))
        }
      }
    }
    const center=at(start+125,0,0)
    sectors.push({center,show:b.finish()})
  }
  return {flames,shadows,show:(eye:T.Vector3)=>{
    for(const sector of sectors)sector.show(eye.distanceTo(sector.center)-125)
  }}
}
function metalColor(m:number){return m%8===0?0x65493c:steel}
