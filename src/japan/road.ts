import * as T from 'three'
import { type District, box, solid, pi, plane, drum } from '../nyc/kit.ts'
import { heightAt, japan } from './route.ts'

export function point(m:number,x:number,y=0){
  const p=japan.circuitPoint(m,x)
  return new T.Vector3(p.x,heightAt(m)+y,p.z)
}
export const bridge=(m:number)=>m>=7900 && m<8500

export function pavement(map:T.Texture){
  const material=new T.MeshLambertMaterial({map})
  const cars=Array.from({length:6},()=>new T.Vector4())
  const count={value:0}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{cars:{value:cars},count})
    shader.vertexShader='attribute float approach; varying float turn; varying vec2 roadXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      roadXZ=position.xz;
      turn=approach;`)
    shader.fragmentShader=`
      varying vec2 roadXZ;
      varying float turn;
      uniform vec4 cars[6];
      uniform int count;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float grain=texture2D(map,st*.27).r;
      float wear=texture2D(map,st*vec2(.13,.028)).r;
      float x=abs(st.x);
      float aa=clamp(fwidth(st.x)*.52,.004,.14);
      float lane=1.-smoothstep(.085-aa,.085+aa,abs(x-2.25));
      float edge=1.-smoothstep(.105-aa,.105+aa,abs(x-9.55));
      float shoulder=smoothstep(9.65,9.7,x);
      float stripe=step(.6,fract(st.y/10.));
      float paint=max(edge,lane*stripe);
      float rubber=1.-smoothstep(.06,.58,abs(abs(mod(st.x+2.25,4.5)-2.25)-.87));
      float tar=(.01+grain*.41+wear*.19)*(1.-.14*rubber+.25*shoulder);
      vec3 paving=vec3(.95,.97,1.06)*tar;
      float band=step(.74,fract(st.y/7.5))*step(x,9.4);
      paving=mix(paving,vec3(2.6,.72,.49)*tar,turn*band);
      vec3 base=mix(paving,vec3(.58+grain),paint);
      // Orange shoulder lines and dark drainage grates.
      if(abs(x-10.14)<.094)base=vec3(.85,.343,.025);
      if(x>10.97)base=vec3(.08+grain*.5)*(.43+.57*step(.4,fract(st.y*5.)));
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
  ['河口湖','Lake Kawaguchi'],['富士吉田','Fujiyoshida'],['富士山','Mt. Fuji'],
  ['山中湖','Lake Yamanaka'],['忍野','Oshino'],['河口湖','Lake Kawaguchi']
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
    ctx.font='bold 177px sans-serif'
    ctx.fillText('↑',105,220)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const mat=new T.MeshBasicMaterial({map})
    mat.name=roman+' '+i
    return mat
  })
}

export function roadway(b:District,start:number,end:number,mat:T.Material,boards:T.Material[]){
  const xyz:number[]=[],uv:number[]=[],bands:number[]=[],indices:number[]=[]
  for(let m=start;m<=end;m+=2){
    const i=xyz.length/3
    const approach=japan.bends.some(a=>m>a.start-64 && m<a.start-6)
    for(const x of [-11.72,11.72]){
      bands.push(approach?1:0)
      xyz.push(...point(m,x).toArray())
      uv.push(x,m)
    }
    if(m<end)indices.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('approach',new T.Float32BufferAttribute(bands,1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const road=new T.Mesh(geo,mat)
  road.name='Japan asphalt'
  road.receiveShadow=true
  b.register(road,730,false)

  b.lod(600)
  for(let m=start;m<end;m+=4){
    const y=heightAt(m)
    const span=bridge(m)
    const bend=japan.bends.find(a=>m>=a.start-30 && m<a.start+a.size)
    for(const s of [-1,1]){
      const x=s*11.6
      const rail=span?0xb93018:0xd0d1c8
      b.beam(point(m,x,-.22),point(m+4,x,-.22),.69,.69,0x93938c)
      b.put(m,x,y+.52,.15,.95,.2,span?rail:0x878887)
      b.beam(point(m,x,.79),point(m+4,x,.79),.18,.18,rail)
      b.beam(point(m,x,.56),point(m+4,x,.56),.14,.14,rail)
      if(m%12===0)b.put(m,x,y+1.03,.13,.11,.1,0xffb135)
      if(bend && bend.turn!==s && m%16===0){
        b.put(m,x,y+1.7,1.55,1.32,.12,0xfff2cb,solid,box,-s*.64)
        for(const k of [-1,1]){
          b.put(m-.13,x,y+1.7+k*.27,.85,.24,.08,0xd63c23,solid,box,-s*.64,0,s*k*.73)
        }
      }
      if(span && m%20===0){
        b.put(m,x,y-3,1.2,7,1.2,0x615955)
        b.put(m,x,y+.68,.42,1.5,.42,0xba351e)
        b.put(m,x,y+1.52,.52,.27,.52,0x39362f,solid,drum)
      }
    }
    if(span)b.put(m+2,0,y-.59,23.5,1.14,4.1,0x574847)
    if(m%2000===220){
      b.put(m,12.7,y+(span?.6:4.6),.36,span?17.5:9.5,.36,0x7d8683,solid,drum)
      for(const h of [7.3,9])b.put(m,7.1,y+h,11.4,.19,.21,0x777d7d)
      b.put(m-.22,6,y+8.2,9.2,3.2,.2,0x525657)
      b.put(m-.34,6,y+8.2,9.12,3.13,1,0xffffff,boards[Math.floor(m/2000)],plane,pi)
    }
  }
}
