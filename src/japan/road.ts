import * as T from 'three'
import { type District, box, solid, pi, plane, drum, lit } from '../nyc/kit.ts'
import { heightAt, japan, crossings, crossingAt, separation } from './route.ts'

export function point(m:number,x:number,y=0){
  const p=japan.circuitPoint(m,x)
  return new T.Vector3(p.x,heightAt(m)+y,p.z)
}

export function pavement(map:T.Texture){
  const material=new T.MeshLambertMaterial({map})
  const cars=Array.from({length:6},()=>new T.Vector4())
  const count={value:0}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{cars:{value:cars},count})
    shader.vertexShader='attribute vec3 approach; varying float turn,splitRoad,median; varying vec2 roadXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      roadXZ=position.xz;
      turn=approach.x; splitRoad=approach.y; median=approach.z;`)
    shader.fragmentShader=`
      varying vec2 roadXZ;
      varying float turn,splitRoad,median;
      uniform vec4 cars[6];
      uniform int count;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float grain=texture2D(map,st*.27).r;
      float wear=texture2D(map,st*vec2(.13,.028)).r;
      float x=abs(st.x);
      float aa=clamp(fwidth(st.x)*.52,.004,.14);
      float lane=1.-smoothstep(.085-aa,.085+aa,abs(x-mix(2.25,5.8,median)));
      float edge=1.-smoothstep(.105-aa,.105+aa,abs(x-10.1));
      float shoulder=smoothstep(10.2,10.28,x);
      float stripe=smoothstep(.58,.61,fract(st.y/10.));
      // A painted taper opens the centre lane before each divider.
      float taper=smoothstep(.26,1.,median);
      float border=1.-smoothstep(.075-aa,.075+aa,abs(x-1.08*taper));
      float hatch=step(.72,fract((st.y-x*1.45)/3.4))*(1.-step(taper,x));
      float paint=max(edge,lane*stripe);
      float axle=abs(mod(st.x+2.25,4.5)-2.25);
      float rubber=1.-smoothstep(.06,.64,abs(mix(axle,abs(x-5.8),splitRoad)-.87));
      float tar=(.013+grain*.39+wear*.18)*(1.-.16*rubber+.15*shoulder);
      // Overlapping paving passes, worn paint and transverse expansion joints.
      float seam=abs(x-7.4+.42*wear+.04*sin(st.y*.74));
      tar*=.84+.16*smoothstep(.01,.066+aa,seam);
      float joint=abs(mod(st.y+16.,32.)-16.);
      tar*=1.-.52*splitRoad*(1.-smoothstep(.02,.12,joint));
      vec3 paving=vec3(.98,1.,1.025)*tar;
      float band=step(.77,fract(st.y/7.5))*step(x,10.);
      paving=mix(paving,vec3(2.12,.76,.54)*tar,turn*band);
      vec3 base=mix(paving,vec3(.52+grain),paint*clamp(.76+wear,0.,1.));
      float amber=max(taper*max(border,hatch*(1.-splitRoad)),
        1.-smoothstep(.08-aa,.08+aa,abs(x-10.55)));
      base=mix(base,vec3(.78,.327,.038),amber);
      if(x>10.97)base=vec3(.08+grain*.5)*(.43+.57*step(.4,fract(st.y*5.)));
      base*=1.-.43*max(smoothstep(10.7,11.65,x),splitRoad*(1.-smoothstep(0.,1.25,x)));
      if(st.y<1.6)base=vec3(.016+.67*mod(floor(st.x/.8)+floor(st.y/.8),2.));
      for(int i=0;i<6;i++){
        if(i>=count)break;
        vec2 d=roadXZ-cars[i].xy;
        vec2 local=vec2(dot(d,vec2(cars[i].w,-cars[i].z)),dot(d,cars[i].zw));
        float gap=length(max(abs(local)-vec2(.68,1.6),vec2(0.)));
        base*=.21+.79*smoothstep(.04,.88,gap);
      }
      diffuseColor.rgb=base;`)
  }
  return {material,prepare:(rigs:T.Group[])=>{
    count.value=rigs.length
    rigs.forEach((r,i)=>cars[i].set(r.position.x,r.position.z,Math.sin(r.rotation.y),Math.cos(r.rotation.y)))
  }}
}

const destinations=[
  ['河口湖','Lake Kawaguchi'],['杉の谷','Cedar Valley'],['忍野','Oshino'],
  ['北尾根','North Ridge'],['山中湖','Lake Yamanaka'],['富士山','Mt. Fuji Pass']
]
export function signs(){
  return destinations.map(([kanji,roman],i)=>{
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=352
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#124d9c'
    ctx.fillRect(0,0,1024,352)
    ctx.strokeStyle='#fff'
    ctx.lineWidth=8
    ctx.strokeRect(12,12,1000,328)
    ctx.fillStyle='#fff'
    ctx.textAlign='center'
    ctx.font='bold 144px sans-serif'
    ctx.fillText(kanji,560,172,670)
    ctx.font='64px Arial'
    ctx.fillText(roman,560,275,670)
    ctx.font='bold 98px sans-serif'
    ctx.fillText('↖↗',146,210,213)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const mat=new T.MeshBasicMaterial({map})
    mat.name=roman+' '+i
    return mat
  })
}

// The towers stand on the parallel part of each crossing, leaving the
// curved approaches clear. All cable anchors follow the local road grade.
function bridgeSpan(b:District,f:typeof crossings[number],s:number){
  const from=f.start+f.ease,to=f.end-f.ease,span=to-from
  const center=s*(f.spread+5.8)
  const steel=f.style==='stays' || (f.style==='arch' && !f.lake)?0xd9d6c8:
    f.style==='truss'?0x406666:0xad3828
  const cable=0x949995
  const post=(m:number,x:number,h:number,w:number)=>{
    b.put(m,x,heightAt(m)+h/2,w,h,w,steel)
    b.put(m,x,heightAt(m)+h+.21,.31,.42,.31,0xff5326,lit,drum)
  }
  for(const side of [-1,1]){
    const x=center+side*5.92
    const at=(u:number,h:number)=>point(from+u*span,x,h)
    if(f.style==='arch'){
      const arch=(u:number)=>span*.78*u*(1-u)
      for(let i=0;i<24;i++){
        const u=i/24,v=(i+1)/24
        b.beam(at(u,arch(u)),at(v,arch(v)),.82,.85,steel)
        if(i%2===0 && i>0)b.beam(at(u,0),at(u,arch(u)),.14,.14,cable)
        if(side===1 && i%4===0 && arch(u)>10){
          const a=at(u,arch(u))
          b.beam(a,point(from+u*span,center-5.92,arch(u)),.46,.48,steel)
        }
      }
    }else if(f.style==='stays'){
      const mid=(from+to)/2
      post(mid,x,54,2.25)
      for(const dir of [-1,1])for(let j=1;j<=10;j++){
        b.beam(point(mid,x,22+j*3),point(mid+dir*j*15,x,0),.19,.19,0xd5dad9)
      }
    }else if(f.style==='suspension'){
      for(const m of [from,to]){
        post(m,x,32,1.85)
        if(side===1)for(const h of [21,29])b.put(m,center,heightAt(m)+h,12,1.51,1.5,steel)
        const anchor=m+(m===from?-88:88)
        b.beam(point(m,x,31),point(anchor,s*(separation(anchor)+5.8)+side*5.92,0),.42,.42,steel)
      }
      const sag=(u:number)=>6+100*(u-.5)**2
      for(let i=0;i<32;i++){
        const u=i/32,v=(i+1)/32
        b.beam(at(u,sag(u)),at(v,sag(v)),.43,.43,steel)
        if(i)b.beam(at(u,0),at(u,sag(u)),.115,.115,cable)
      }
    }else if(f.style==='truss'){
      b.beam(at(0,9),at(1,9),.69,.65,steel)
      for(let i=0;i<=12;i++){
        const u=i/12
        b.beam(at(u,0),at(u,9),.46,.48,steel)
        if(i)b.beam(at(u,i%2?9:0),at((i-1)/12,i%2?0:9),.31,.3,steel)
        if(side===1)b.beam(at(u,9),point(from+span*u,center-5.92,9),.45,.43,steel)
      }
    }else{
      // Concrete spandrels and a shallow arch below the valley viaduct.
      const arch=(u:number)=>-2-64*(u-.5)**2
      for(let i=0;i<16;i++){
        const u=i/16,v=(i+1)/16
        b.beam(at(u,arch(u)),at(v,arch(v)),1.4,1.65,0xa09d91)
        if(i%2===0)b.beam(at(u,-1),at(u,arch(u)),.85,.83,0x99988c)
      }
    }
  }
}

export function roadway(b:District,start:number,end:number,mat:T.Material,boards:T.Material[]){
  const xyz:number[]=[],uv:number[]=[],bands:number[]=[],indices:number[]=[]
  for(let m=start;m<=end;m+=2){
    const approach=japan.bends.some(a=>m>a.start-64 && m<a.start-6)
    const gap=separation(m)
    const fork=crossings.find(f=>m>=f.start-76 && m<=f.end+56)
    const median=fork?T.MathUtils.smoothstep(m,fork.start-76,fork.start)*
      (1-T.MathUtils.smoothstep(m,fork.end,fork.end+56)):0
    for(const s of [-1,1]){
      const i=xyz.length/3
      for(const x of s<0?[-11.72,0]:[0,11.72]){
        bands.push(approach?1:0,Math.min(1,gap*2),median)
        xyz.push(...point(m,x+s*gap).toArray())
        uv.push(x,m)
      }
      if(m<end)indices.push(i,i+4,i+1,i+4,i+5,i+1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('approach',new T.Float32BufferAttribute(bands,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const road=new T.Mesh(geo,mat)
  road.name='Japan asphalt'
  road.receiveShadow=true
  b.register(road,730,false)

  b.lod(600)
  for(const [i,f] of crossings.entries()){
    const m=f.start-48
    if(m>=start && m<end){
      const y=heightAt(m)
      b.put(m,-12.7,y+4.6,.36,9.5,.36,0x7d8683,solid,drum)
      for(const h of [7.3,9])b.put(m,-7.1,y+h,11.4,.19,.21,0x777d7d)
      b.put(m-.22,-6,y+8.2,9.2,3.2,.2,0x525657)
      b.put(m-.34,-6,y+8.2,9.12,3.13,1,0xffffff,boards[i],plane,pi)
    }
    const mid=(f.start+f.end)/2
    if(mid>=start && mid<end)for(const s of [-1,1])bridgeSpan(b,f,s)
  }
  for(let m=start;m<end;m+=4){
    const y=heightAt(m),f=crossingAt(m)
    const bend=japan.bends.find(a=>m>=a.start-30 && m<a.start+a.size)
    for(const s of [-1,1]){
      const x=s*(11.6+separation(m))
      const rail=f?.style==='suspension'?0xb23825:0xc6c9c6
      const edge=(offset:number)=>{
        const a=x-s*offset,c=s*(11.6+separation(m+4)-offset)
        b.beam(point(m,a,-.22),point(m+4,c,-.22),.57,.67,0x93938c)
        b.put(m,a,y+.52,.15,.95,.2,0x777e80)
        b.beam(point(m,a,.79),point(m+4,c,.79),.18,.2,rail)
        b.beam(point(m,a,.56),point(m+4,c,.56),.14,.14,rail)
        if(m%12===0)b.put(m,a,y+1,.14,.13,.1,0xffb135,lit)
      }
      edge(0)
      if(bend && bend.turn!==s && m%16===0){
        b.put(m,x,y+1.7,1.55,1.32,.12,0xfff2cb,solid,box,-s*.64)
        for(const k of [-1,1]){
          b.put(m-.13,x,y+1.7+k*.27,.85,.24,.08,0xd63c23,solid,box,-s*.64,0,s*k*.73)
        }
      }
      if(!f)continue
      if(m>=f.start+8 && m<f.end-8)edge(11.46)
      if(m===f.start+8 || m===f.end-8){
        const nose=s*(separation(m)+.15)
        for(let j=0;j<5;j++)b.put(m,nose,y+.16+j*.3,.44,.3,.58,j%2?0x252622:0xffac1c)
        b.put(m,nose,y+1.61,.23,.23,.23,0xffbc36,lit,drum)
      }
      const middle=(d:number)=>s*(5.8+separation(d))
      // Shear the slab along the span. A rotated box leaves wedge-shaped
      // gaps between segments as the carriageways fan out on an incline.
      const a=point(m,middle(m),-.78),c=point(m+4,middle(m+4),-.78)
      const {tangentX:tx,tangentZ:tz}=japan.circuitPoint(m)
      const slab=new T.Matrix4().makeBasis(new T.Vector3(11.72*tz,0,-11.72*tx),
        new T.Vector3(0,1.48,0),c.clone().sub(a))
      b.add(box,solid,slab.setPosition(a.lerp(c,.5)),0x746f67)
      // Keep the water and gorge open under the suspended main span.
      const inset=Math.min(m-f.start,f.end-m)
      const tower=f.style==='stays' && m===(f.start+f.end)/2
      if(tower || inset===f.ease || (inset<f.ease-15 && inset%40===20)){
        const d=Math.min(74,y+8)
        b.put(m,middle(m),y-d/2-1,tower?8:3.5,d,3.1,0x948e82)
        b.put(m,middle(m),y-2.12,10.8,1.7,3.5,0xb2ab9e)
        for(const j of [-1,1])b.beam(point(m,middle(m),-7),point(m,middle(m)+j*4,-2.4),1.6,2.35,0x978f84)
      }
    }
  }
}
