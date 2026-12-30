import * as T from 'three'
import {box,lit,metal,pi,plane,random,district,type District} from '../nyc/kit.ts'
import {caldera,elevation,bridges,launches,gate,exit,forks,forkAt,separation} from './route.ts'
import {mirrorView} from '../winter-pavement.ts'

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
// Tile 200 metres of puddles around the course. Rank the noise samples so
// the 30% controls the area that reflects, independently of brightness.
function wetPatches(){
  const width=128,height=1024,rand=random(4781)
  const field=new Float32Array(width*height)
  for(let scale=1;scale<=8;scale*=2){
    const cols=8*scale,rows=32*scale
    const grid=Float32Array.from({length:cols*rows},rand)
    for(let y=0;y<height;y++){
      const v=y*rows/height,j=Math.floor(v)
      const a=j*cols,b=((j+1)%rows)*cols
      for(let x=0;x<width;x++){
        const u=x*cols/width,i=Math.floor(u),k=(i+1)%cols
        const top=T.MathUtils.lerp(grid[a+i],grid[a+k],u-i)
        const bottom=T.MathUtils.lerp(grid[b+i],grid[b+k],u-i)
        field[y*width+x]+=T.MathUtils.lerp(top,bottom,v-j)/scale
      }
    }
  }
  const cutoff=field.slice().sort()[Math.floor(field.length*.70)]
  const mask=Uint8Array.from(field,v=>v>=cutoff?255:0)
  const texture=new T.DataTexture(mask,width,height,T.RedFormat)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

function asphalt(texture:T.Texture,magma:T.Texture,time:{value:number}){
  const material=new T.MeshStandardMaterial({map:texture,color:0x49494b,roughness:1})
  const patches=wetPatches()
  const mirror=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(448,252)
  material.addEventListener('dispose',()=>{
    target.dispose()
    patches.dispose()
  })
  const reflection={value:0},deck={value:0}
  const poses=Array.from({length:6},()=>new T.Vector4())
  const lifts=poses.map(()=>0)
  const brakes=poses.map(()=>0)
  const count={value:0}
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{poses:{value:poses},lifts:{value:lifts},brakes:{value:brakes},count,time,
      roadMirror:{value:target.texture},lavaMap:{value:magma},patches:{value:patches},reflection,deck})
    const vary='varying vec3 roadUV,world; varying vec4 clipPos; varying float divided;\n'
    s.vertexShader=vary+'attribute float jump,splitRoad;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      world=position;roadUV=vec3(uv,jump);divided=splitRoad;`).replace('#include <project_vertex>',`
      #include <project_vertex>
      clipPos=gl_Position;`)
    s.fragmentShader=vary+`
      uniform vec4 poses[6];
      uniform float time,lifts[6],brakes[6],reflection,deck;
      uniform sampler2D roadMirror,lavaMap,patches;
      uniform int count;
      // Linear interpolation keeps the broken edges angular at every scale.
      float fault(float x){
        vec2 h=fract((floor(x)+vec2(0.,1.))*.1031);
        h*=h+33.33;
        h=fract(h*(h+h));
        return mix(h.x,h.y,fract(x))-.5;
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=roadUV.xy;
      float edge=abs(p.x);
      float grit=texture2D(map,p*.115).r;
      float coarse=texture2D(map,p*vec2(.061,.019)).g;
      float rubber=1.-smoothstep(.08,.48,abs(abs(mod(p.x+1.725,3.45)-1.725)-.92));
      vec2 patchUV=vec2(p.x/23.2+.5,p.y/200.);
      float wet=smoothstep(.12,.88,texture2D(patches,patchUV).r);
      float tunnel=smoothstep(0.,18.,min(p.y-550.,1180.-p.y));
      diffuseColor.rgb*=(.21+grit*2.35+coarse*.55)*(1.-.22*rubber)*mix(.46,.75,wet);
      float aa=clamp(fwidth(p.x)*.52,.006,.16);
      float line=1.-smoothstep(.096-aa,.096+aa,abs(edge-10.32));
      line=max(line,divided*(1.-smoothstep(.09-aa,.09+aa,abs(edge-.96))));
      float dash=(1.-smoothstep(.071-aa,.071+aa,abs(edge-mix(3.45,5.8,divided))))*step(.66,fract(p.y/9.));
      float paint=max(line,dash);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.69,.59),paint*(.48+grit*1.7));
      if(abs(p.y)<1.5 || p.y>9998.5){
        float tile=mod(floor(p.x*1.33)+floor(p.y*1.33333333),2.);
        diffuseColor.rgb=vec3(.04+tile*.91);
      }
      if(roadUV.z>.1){
        float stripe=step(.47,fract((p.y+edge*.65)*.22));
        diffuseColor.rgb=mix(vec3(.024,.02,.031),vec3(.94,.24,.012),stripe)*(.48+grit*2.);
        totalEmissiveRadiance+=vec3(.34,.063,.001)*stripe;
      }
      float lamps=.34+.66*pow(.5+.5*cos(p.y*.7854),4.);
      float glow=exp(-.84*(11.6-edge))*lamps*(.42+grit);
      totalEmissiveRadiance+=glow*mix(vec3(.75,.094,.007),vec3(.04,.24,.44),tunnel);
      // Each fault splits in both directions. Only the molten rock moves.
      const float spacing=22.;
      float band=floor(p.y/spacing);
      float along=mod(p.y,spacing)-spacing*.5-fault(band+13.)*5.;
      if((p.y<550. || p.y>1180.) && p.y<9980. && roadUV.z<.1){
        float x=p.x*(mod(band,2.)*2.-1.);
        float u=x+band*31.;
        float split=x+4.+fault(band+43.)*7.;
        float jagged=1.83*fault(u*.72)+.59*fault(u*2.4)+.22*fault(u*8.3);
        // Keep the branches inside the narrower bands without thinning the lava.
        float y=along+.65*(x*fault(band+8.)+jagged)+(grit-.08)*.36;
        float fork=y+split*(.46+.33*fault(band+56.))+.38*(fault(split*3.)-fault(0.));
        float spur=x-1.+fault(band+91.)*6.;
        float lateral=y-spur*(.62+.36*fault(band+32.))+.46*(fault(spur*2.)-fault(0.));
        float tip=7.+fault(band+71.)*15.;
        float width=(.115+.09*fault(u*1.73))*(1.-smoothstep(tip-4.,tip,x));
        float branch=.067*smoothstep(0.,.45,split)*(1.-smoothstep(3.,7.,split));
        float gap=min(abs(y)-width+max(0.,x-tip),
                      abs(fork)-branch+max(0.,abs(split-3.5)-3.5));
        gap=min(gap,abs(lateral)-.065*(1.-smoothstep(1.,4.,spur))+max(0.,abs(spur-2.)-2.));
        float core=1.-smoothstep(-.04,.04,gap);
        float heat=exp(-6.*max(0.,gap));
        vec3 flow=texture2D(lavaMap,vec2(u*.23-time*.28,along*.37)).rgb;
        wet*=1.-heat;
        diffuseColor.rgb*=1.-.86*heat;
        totalEmissiveRadiance+=vec3(.43,.036,.002)*heat
          +core*(vec3(.84,.076,.002)+flow*vec3(2.2,1.5,.65));
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=1.-.32*wet;
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.directSpecular*=wet;
      reflectedLight.indirectSpecular*=wet;
    `).replace('#include <opaque_fragment>',`
      vec2 screen=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
      screen.y+=(grit-.08)*.094+.0027*sin(p.y*42.);
      vec3 reflected=texture2D(roadMirror,screen).rgb;
      float film=wet*(.14+.04*rubber)*(1.-paint*.86);
      float level=1.-smoothstep(.04,.65,abs(world.y-deck));
      outgoingLight=mix(outgoingLight,reflected,reflection*film*level);
      float shade=0.;
      for(int i=0;i<6;i++){
        if(i>=count)break;
        vec2 delta=world.xz-poses[i].xy;
        vec2 front=poses[i].zw;
        vec2 q=abs(vec2(dot(delta,front),dot(delta,vec2(front.y,-front.x))));
        float height=abs(world.y-lifts[i]);
        float tail=dot(delta,front)+2.55;
        float red=exp(-tail*tail*.74-4.*(q.y-.72)*(q.y-.72)-height*2.);
        outgoingLight.r+=wet*red*(.025+.22*brakes[i]);
        vec2 d=max(q-vec2(1.65,.76),vec2(0.));
        shade=max(shade,exp(-dot(d,d)*4./(1.+height))/(1.+height*.64));
      }
      outgoingLight*=1.-.83*shade;
      #include <opaque_fragment>
    `)
  }
  function prepare(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,cars:T.Group[],m:number){
    count.value=cars.length
    cars.forEach(({position:p,rotation:r,userData},i)=>{
      poses[i].set(p.x,p.z,Math.sin(r.y),Math.cos(r.y))
      lifts[i]=p.y
      brakes[i]=userData.braking?1:0
    })
    // Fade the planar pass out before a crest or jump can misalign it.
    deck.value=elevation(m)
    const slope=Math.abs(elevation(m+10)-deck.value)+Math.abs(elevation(m-10)-deck.value)
    reflection.value=camera.userData.driverIntro || camera.userData.lowGraphics ? 0 : 1-T.MathUtils.smoothstep(slope+Math.abs(lifts[0]-deck.value),.08,.85)
    if(!reflection.value)return
    mirrorView(camera,mirror)
    mirror.position.y+=2*deck.value
    mirror.far=1150
    mirror.updateProjectionMatrix()
    const previous=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
    }finally{
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate=auto
    }
  }
  return {material,prepare}
}
function surface(b:District,start:number,mat:T.Material,deck:number){
  const pos:number[]=[],uv:number[]=[],jump:number[]=[],splitRoad:number[]=[],indices:number[]=[]
  for(let m=start;m<=start+250;m+=2){
    const i=pos.length/3
    const shift=deck*separation(m)
    const fork=forkAt(m)
    for(const x of [deck===1?0:-11.6,deck===-1?0:11.6]){
      pos.push(...at(m,x+shift,0).toArray())
      uv.push(x,m)
      splitRoad.push(fork?Math.min(1,(m-fork.start)/12,(fork.end-m)/12):0)
      jump.push(+launches.some(lip=>m>=lip-26 && m<=lip))
    }
    if(m<start+250)indices.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('jump',new T.Float32BufferAttribute(jump,1))
  geo.setAttribute('splitRoad',new T.Float32BufferAttribute(splitRoad,1))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const road=new T.Mesh(geo,mat)
  road.name='Caldera asphalt'
  road.receiveShadow=true
  b.register(road,770,false)
}

// Displace shared vertex positions consistently. All samples stay inside
// the original half-metre radius before the roadside instances are scaled.
function cliffRock(){
  const geo=new T.IcosahedronGeometry(.5,2)
  const attr=geo.attributes.position
  const p=new T.Vector3()
  for(let i=0;i<attr.count;i++){
    p.fromBufferAttribute(attr,i)
    const fault=Math.sin(p.x*23+p.y*3)*Math.cos(17*p.z-p.y*7)
    p.multiplyScalar(.88+.082*fault+.038*Math.sin(p.x*42+p.z*35+p.y*16))
    attr.setXYZ(i,p.x,p.y,p.z)
  }
  geo.computeVertexNormals()
  return geo
}

function cliffMaterial(rock:T.Texture,time:{value:number}){
  const mat=new T.MeshStandardMaterial({map:rock,roughness:.94,flatShading:true})
  mat.name='Fractured basalt'
  mat.onBeforeCompile=s=>{
    s.uniforms.time=time
    const vary='varying vec3 basaltPos;\n'
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      basaltPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`)
    // Project the texture at a constant world scale, even on stretched cliffs.
    s.fragmentShader=vary+'uniform float time;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 axis=normalize(cross(dFdx(basaltPos),dFdy(basaltPos)));
      vec3 weights=pow(abs(axis),vec3(5.));
      weights/=dot(weights,vec3(1.));
      vec3 p=basaltPos*.084;
      vec3 rock=texture2D(map,p.zy).rgb*weights.x
               +texture2D(map,p.xz).rgb*weights.y
               +texture2D(map,p.xy).rgb*weights.z;
      float grain=texture2D(map,(p.xy+p.zy)*2.1).g;
      diffuseColor.rgb=rock*(.51+grain*1.6)*vec3(.85,.87,1.);
      float heat=exp(-.15*max(0.,basaltPos.y+1.))*(.73-.5*axis.y);
      heat*=.83+.17*sin(time*3.8+p.x+p.z*5.);
      totalEmissiveRadiance+=vec3(1.,.116,.017)*heat*(.2+rock.r*2.);
    `)
  }
  return mat
}

function tunnelLining(texture:T.Texture){
  const mat=new T.MeshStandardMaterial({map:texture,roughness:.68,metalness:.18})
  mat.name='Tunnel lining'
  mat.onBeforeCompile=s=>{
    // The tunnel occupies the first straight. Use world coordinates so
    // the aggregate and lighting continue across the two-metre sections.
    const vary='varying vec3 lining;\n'
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      lining=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`)
    s.fragmentShader=vary+s.fragmentShader.replace('#include <map_fragment>',`
      float x=abs(lining.x);
      vec2 uv=vec2(lining.z,lining.y+lining.x)*.17;
      float grain=texture2D(map,uv).r;
      float seam=abs(mod(lining.z+2.,4.)-2.);
      float panels=.56+.44*smoothstep(.012,.054,seam);
      diffuseColor.rgb*=panels*(.65+grain*3.);
      float rib=abs(mod(lining.z+6.,12.)-6.);
      vec2 light=vec2(max(rib-3.,0.),x-8.);
      float strip=exp(-length(light))*smoothstep(8.,8.7,lining.y);
      float pillar=exp(-rib*1.32)*smoothstep(10.,11.,x);
      totalEmissiveRadiance+=(.6+grain*3.)*(vec3(.047,.29,.46)*(strip+pillar)
        +vec3(.46,.052,.006)*exp(-abs(lining.y-3.)*3.));
    `)
  }
  return mat
}

const ice=0x64deff
function crossing(b:District,start:number,end:number,stayed:boolean){
  const fork=forks.find(f=>f.start>=start && f.end<=end)!
  const first=fork.start+fork.ease,last=fork.end-fork.ease
  const high=last-first>900
  const towers=high?[first,(first+last)/2,last]:[first,last]
  const height=high?73:stayed?64:54
  for(const deck of [-1,1]){
    const tint=deck===1?ice:gold
    const center=deck*(fork.spread+5.8)
    const base=elevation((first+last)/2)
    const point=(m:number,side:number,h:number)=>at(m,center+side,base+h-elevation(m))
    for(const m of towers){
      for(const s of [-1,1]){
        const x=center+s*8.4
        // Twin buttresses and a floodlit portal above the flight envelope.
        b.put(m,x,(base-6)/2,4.8,base+6,7,0x39303a)
        b.put(m,x,base+height/2,2.6,height,4.2,0x76544a,metal)
        b.put(m,x,base+height,3.1,1.2,4.8,steel,metal)
        b.put(m,x,base+height+1,1.1,.9,1.2,ember,lit)
        for(const face of [-1,1]){
          b.put(m+face*2.15,x,base+height*.5,.24,height-2,.14,tint,lit)
        }
        for(let h=3;h<height;h+=9)b.put(m,x,base+h,2.98,.56,4.6,0x897060,metal)
        b.beam(point(m,s*7.4,14),point(m,s*3,23),1.3,1.5,steel,metal)
        b.beam(point(m,s*7.5,25),point(m,-s*7.5,height-4),1.05,1.4,0x885344,metal)
      }
      for(const h of [24,height-3]){
        b.put(m,center,base+h,17,2.1,3.1,steel,metal)
        b.put(m-1.6,center,base+h-.75,15,.27,.14,tint,lit)
      }
    }
    for(const s of [-1,1]){
      const side=s*8.4
      for(let i=1;i<towers.length;i++){
        const a=towers[i-1],z=towers[i]
        const count=Math.ceil((z-a)/12)
        // The high crossing uses a fan of stays. The other two carry
        // vertical hangers from a continuous parabolic suspension cable.
        const cable=(t:number)=>point(a+t*(z-a),side,8+(height-9)*(2*t-1)**2)
        for(let j=0;j<count;j++){
          const t=j/count,m=a+t*(z-a)
          const joint=point(m,side,-1)
          b.beam(point(m,s*5,-1),joint,.8,.8,0x82635a,metal)
          b.beam(joint,point(m,s*5,-3.7),.42,.42,steel,metal)
          b.beam(joint,point(a+(j+1)*(z-a)/count,side,-1),.6,.6,steel,metal)
          if(stayed){
            if(j)b.beam(point(t<=.5?a:z,side,height-1),joint,.25,.25,0xba9476,metal)
          }else{
            b.beam(cable(t),cable((j+1)/count),.58,.58,0xac836c,metal)
            if(j)b.beam(joint,cable(t),.19,.19,0x93877d,metal)
          }
          const lamp=stayed?point(m,side,-.55):cable(t)
          b.put(m,center+side,lamp.y,.76,.62,.76,tint,lit)
        }
      }
      for(const [m,dir] of [[first,-1],[last,1]]){
        // Keep the anchor clear of the curving road below the towers.
        b.beam(point(m,side,height-1),point(m+dir*156,side,-2),.58,.58,0xac836c,metal)
        b.put(m+dir*156,center+side,(base-8)/2,3.4,base+5,6,steel)
        b.put(m+dir*156,center+side,base-1.5,3.6,.4,6.2,tint,lit)
      }
    }
  }
  // A second viaduct crosses the lava under the high road.
  const m=start+480
  b.put(m,0,1,510,2,18,steel)
  for(const s of [-1,1]){
    b.put(m+s*8,0,2.6,510,.7,.5,ember,lit)
    for(let x=-240;x<=240;x+=30)b.put(m+s*6,x,-3,3,8,3,steel)
  }
}
export function highway(scene:T.Scene,tar:T.Texture,rock:T.Texture,magma:T.Texture,time:{value:number}){
  const {material,prepare}=asphalt(tar,magma,time)
  const rand=random(1284)
  const basalt=cliffMaterial(rock,time)
  const lining=tunnelLining(tar)
  const boulder=cliffRock()
  const banners=new Map([
    [0,sign('CALDERA   RUN')],[gate,sign('GLASS   GATE')],[exit,sign('SECTOR   02')],
    [4410,sign('SKY   CROSSING')],[6110,sign('MAGMA   SPAN')],[9680,sign('FINAL   320 M')]
  ])
  for(const f of forks)banners.set(f.start-36,sign('↖   SPLIT   ↗'))
  const flames:number[]=[]
  const fires:{point:T.Vector3,side:number,power:number}[]=[]
  const sectors:{center:T.Vector3,show:(distance:number)=>void}[]=[]
  // The suspension cables span multiple sectors and remain visible from both approaches.
  for(const [i,[a,z]] of bridges.entries()){
    const span=district(scene,caldera)
    span.lod(700)
    crossing(span,a,z,i===1)
    const show=span.finish()
    sectors.push({center:at((a+z)/2,0,0),show:d=>show(d-(z-a)/2)})
  }
  for(let start=0;start<10000;start+=250){
    const b=district(scene,caldera)
    b.lod(700)
    const divided=forks.some(f=>f.start<start+250 && f.end>start)
    for(const deck of divided?[-1,1]:[0])surface(b,start,material,deck)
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
      const fork=forkAt(m)
      const shift=separation(m)
      for(const deck of fork?[-1,1]:[0]){
        const x=deck*(separation(m+1)+5.8)
        b.put(m+1,x,y+dy/2-.79,deck?11.65:23.25,1.53,2.32,steel,undefined,box,0,-Math.atan2(dy,2))
        if(m%(viaduct?80:30)===0)b.put(m,deck*(shift+5.8),(y-7)/2,deck?5:8,y+6,4,steel)
      }
      if(tunnel){
        if(m%12===0){
          b.put(m,0,33+rand()*9,80,42,56,0xcaa292,basalt,boulder,rand())
          for(const s of [-1,1])b.put(m,s*32,11,32,52,37,0xd6a693,basalt,boulder,rand())
        }
        b.put(m+1,0,9.8,28,1.8,2.1,0x1f202b,lining)
        for(const s of [-1,1]){
          b.put(m+1,s*12.5,4.4,1.5,9.4,2.1,0x343443,lining)
          b.put(m+1,s*10.98,7.91,2.9,.5,2.1,steel,metal,box,0,0,-s*.78)
          b.put(m+1,s*11.63,3,.22,.24,2.1,ember,lit)
          if(m%12===0){
            b.put(m,0,8.67,21,.32,.57,0x58657a,metal)
            b.put(m,s*8,8.7,.45,.16,7,0x93eaff,lit)
            b.put(m,s*11.47,4.02,.44,7.8,.47,0x79809d,metal)
            b.put(m,s*11.19,4,.12,5,.28,0x62d9ff,lit)
            b.put(m+5.8,s*11.64,1.42,.19,.18,11.3,0x9eb7cc,metal)
            b.put(m+5.8,s*11.64,6.5,.19,.28,11.3,0x798498,metal)
          }
        }
      }
      if(m%4!==0)continue
      const next=separation(m+4)
      for(const s of [-1,1]){
        const x=s*(11.48+shift),endX=s*(11.48+next)
        const tint=fork && s===1?ice:ember
        b.beam(at(m,x,.48),at(m+4,endX,.48),.45,.93,steel)
        b.beam(at(m,x,.96),at(m+4,endX,.96),.18,.17,0x9c9291,metal)
        b.beam(at(m,x-s*.26,.67),at(m+4,endX-s*.26,.67),.105,.095,tint,lit)
        b.put(m,x,y+1,.46,.51,.5,metalColor(m),metal)
        if(fork){
          const d=Math.min(m+2-fork.start,fork.end-m-2)
          if(d>10){
            b.beam(at(m,s*shift,.51),at(m+4,s*next,.51),.48,1.02,steel)
            b.beam(at(m,s*shift,1.07),at(m+4,s*next,1.07),.23,.19,tint,lit)
            if(m%8===0)b.put(m,s*shift,y+.7,.58,1.46,.62,metalColor(m),metal)
          }
          if(m===fork.start+12 || m===fork.end-12){
            for(let h=0;h<3;h++)b.put(m,s*shift,y+.27+h*.49,.7,.46,1.4,h===1?steel:gold,lit)
          }
          if(viaduct && m%20===0){
            const edge=(n:number,h:number)=>at(n,s*(separation(n)+11.32),h)
            b.beam(edge(m,-4),edge(m+20,-4),.66,.66,steel,metal)
            b.beam(edge(m,-1),edge(m+10,-4),.47,.47,0x9b6452,metal)
            b.beam(edge(m+10,-4),edge(m+20,-1),.47,.47,0x9b6452,metal)
            b.beam(edge(m,-4),at(m,s*shift,-4),.68,.68,steel)
          }
        }
        if(m%8===0){
          b.put(m,x,y+1.28,.36,.2,.39,gold,lit)
          b.put(m,x,y+1.42,.48,.08,.48,0x292933,metal)
          b.put(m,x-s*.3,y+.44,.18,.67,.25,0x8c8380,metal)
        }
        if(bend && s===-bend.turn && m%16===0){
          b.put(m,s*11.94,y+2.6,3,2.35,.32,0x161721,undefined,box,s*.55)
          for(const h of [-1,1])b.put(m-.23,s*11.88,y+2.6+h*.43,1.59,.34,.2,gold,lit,box,s*.55,0,h*s*.61)
        }
        if(tunnel)continue
        if(!viaduct && m%8===0 && (Math.cos(m*.013+s)>.18 || Math.abs(m-gate)<45)){
          const tall=m>gate-95 && m<exit+140
          const h=tall?30+rand()*42:5+rand()**3*40
          b.put(m,s*(shift+30+rand()*25),h*.27-5,17+rand()*15,h,16+rand()*11,0xb5a3ae,basalt,boulder,rand()*2)
          b.put(m,(shift+17)*s,-2,9,7+rand()*7,10,0xd59980,basalt,boulder,rand())
          if(shift>24)b.put(m,0,h*.23-5,22,h,19,0x988692,basalt,boulder,m*.7)
        }
        if(rand()<.27 || m%120===0){
          const height=2+rand()**2*7
          const side=s*(shift+10.35+rand()*1.5)
          fires.push({point:at(m,side,height*.4),side:s===1?1:0,power:height})
          for(let j=0;j<3;j++)flames.push(...at(m+j,side,.11).toArray(),height*(.62+rand()*.65))
        }
      }
    }
    const center=at(start+125,0,0)
    sectors.push({center,show:b.finish()})
  }
  // Blend the nearest fires on each shoulder into two moving lights.
  function light(lights:T.PointLight[],car:T.Vector3){
    for(const lamp of lights){
      lamp.position.set(0,0,0)
      lamp.intensity=0
    }
    for(const {point,power,side} of fires){
      const d2=point.distanceToSquared(car)
      if(d2>784)continue
      const weight=power*(1-d2/784)**3
      lights[side].position.addScaledVector(point,weight)
      lights[side].intensity+=weight
    }
    for(const lamp of lights){
      if(lamp.intensity>0)lamp.position.divideScalar(lamp.intensity)
      else lamp.position.copy(car)
      lamp.intensity=Math.min(186,lamp.intensity*17)
    }
  }
  return {flames,prepare,light,show:(eye:T.Vector3)=>{
    for(const sector of sectors)sector.show(eye.distanceTo(sector.center)-125)
  }}
}
function metalColor(m:number){return m%8===0?0x65493c:steel}
