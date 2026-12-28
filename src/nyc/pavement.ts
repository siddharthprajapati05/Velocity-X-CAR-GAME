import * as T from 'three'
import { mirrorView } from '../winter-pavement.ts'
import { bridge, cover, forkAt, manhattan } from './route.ts'
import { pos, type District } from './kit.ts'

// Sixteen 100 m patches on open streets. Keep the grid, tunnels and forks dry.
const wetStarts=[150,1010,1280,1900,2240,3170,3430,3890,
  4370,4660,5140,6120,6460,7140,7480,7740]
export function wetDistance(m:number){
  const lap=manhattan.lapMeters(m)
  let nearest=Infinity
  for(const start of wetStarts){
    const gap=Math.abs(lap-start-50)
    nearest=Math.min(nearest,gap,manhattan.length-gap)
  }
  return nearest-50
}

export function pavement(map:T.Texture,waterfront=false){
  const material=new T.MeshStandardMaterial({map,roughness:1})
  const mirror=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(448,252)
  const cars=Array.from({length:6},()=>new T.Vector4())
  const altitudes=cars.map(()=>new T.Vector2())
  const reflection={value:0}
  const n={value:0}
  material.customProgramCacheKey=()=>waterfront?'waterfront':'city'
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{cityMirror:{value:target.texture},reflection,poses:{value:cars},heights:{value:altitudes},n})
    const vary='varying vec3 street; varying vec4 clipPos; varying vec3 zone;\n'
    s.vertexShader=vary+'attribute vec3 surfaceType;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      street=position;
      clipPos=gl_Position;
      zone=surfaceType;
    `)
    s.fragmentShader=vary+`
      uniform sampler2D cityMirror;
      uniform float reflection;
      uniform vec4 poses[6];
      uniform vec2 heights[6];
      uniform int n;
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float fine=texture2D(map,st*0.28).r;
      float wear=texture2D(map,st*vec2(.15,.028)).g;
      float band=abs(mod(st.x+1.85,3.7)-1.85);
      float aa=clamp(fwidth(st.x)*.5,.003,.13);
      float stripe=(1.-smoothstep(.066-aa,.066+aa,band))*smoothstep(.61,.64,fract(st.y*.1));
      float curb=1.-smoothstep(.077-aa,.077+aa,abs(st.x+8.65));
      float edge=1.-smoothstep(.09-aa,.09+aa,abs(abs(st.x)-11.1));
      float tracks=1.-smoothstep(.22,.67,abs(band-.98));
      float wet=smoothstep(0.,8.,-zone.z);
      float water=wet*smoothstep(.075,.127,wear+.023*cos(st.x*2.+st.y*.14)+fine*.25);
      float grain=.006+fine*.69+wear*.24;
      vec3 base=vec3(.86,.89,.93)*mix(.085,grain,.48+.52*wet)*(1.-tracks*(.08+.11*wet))*(1.-.37*water);
      base=mix(base,vec3(.78,.81,.82),max(stripe,curb)*(.59+fine));
      base=mix(base,vec3(1.,.67,.09),edge*.87);
      if(zone.y>1.5)base=mix(base,vec3(.98,.62,.05),1.-smoothstep(.07-aa,.07+aa,abs(st.x-.45)));
      else if(zone.y>.5){
        float arrow=step(.49,fract((st.y+abs(st.x-5.8)*.55)/3.5));
        base=mix(vec3(.065),vec3(.98,.45,.04),arrow);
      }
      ${waterfront?`
        float line=1.-smoothstep(.08-aa,.08+aa,abs(abs(st.x)-3.35));
        vec3 neon=st.x>0.?vec3(.005,.9,1.):vec3(1.,.01,.27);
        base=vec3(.48,.62,.91)*grain*(1.-tracks*.16);
        base=mix(base,vec3(.8,.89,1.),line*step(.65,fract(st.y/10.))*.8);
        base=mix(base,neon,1.-smoothstep(.11-aa,.11+aa,abs(abs(st.x)-10.3)));
        if(abs(st.x)>10.65)base=mix(vec3(.04),neon,step(.5,fract(st.y*.25)));
        if(st.y<1.6)base=mix(vec3(.012),vec3(.9),mod(floor(st.x/.8)+floor(st.y/.8),2.));
      `:''}
      diffuseColor.rgb=base;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(1.,.81,wet)-.5*water;
    `).replace('#include <opaque_fragment>',`
      outgoingLight-=totalSpecular*(.94*(1.-wet));
      float light=.62+.29*cos(st.y*.523599);
      outgoingLight=mix(outgoingLight,base*vec3(.95,.88,.75)*light,zone.x*.82);
      vec2 viewUV=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
      viewUV.y+=(fine-.08)*.069+.0015*sin(st.y*57.);
      vec3 reflected=texture2D(cityMirror,viewUV).rgb;
      outgoingLight=mix(outgoingLight,reflected,reflection*${waterfront?'(.15+.26*water)':'water*.19'}*(1.-zone.x)*step(street.y,.02));
      float shade=0.;
      for(int i=0;i<6;i++){
        if(i>=n) break;
        vec2 delta=street.xz-poses[i].xy;
        vec2 local=vec2(dot(delta,vec2(poses[i].w,-poses[i].z)),dot(delta,poses[i].zw));
        float drop=abs(heights[i].x-street.y);
        float contact=length(max(abs(local)-vec2(.7,1.65),vec2(0.)));
        shade=max(shade,.87*(1.-smoothstep(.05,.9,contact))/(1.+drop*drop));
        if(local.y< -1.7 && local.y> -6. && drop<1.){
          float halo=length(vec2((abs(local.x)-.62)*1.6,(local.y+2.24)*.51));
          outgoingLight.r+=(1.-smoothstep(0.,1.4,halo))*(.035+.22*heights[i].y);
        }
      }
      outgoingLight*=1.-shade;
      #include <opaque_fragment>
    `)
  }
  function prepare(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,rigs:T.Group[],progress:number){
    n.value=rigs.length
    rigs.forEach((r,i)=>{
      cars[i].set(r.position.x,r.position.z,Math.sin(r.rotation.y),Math.cos(r.rotation.y))
      altitudes[i].set(r.position.y,r.userData.braking?1:0)
    })
    reflection.value=0
    const distance=waterfront?0:wetDistance(progress)
    if(distance>=140 || rigs[0].position.y>.08)return
    mirrorView(camera,mirror)
    if(!waterfront)mirror.layers.set(2)
    mirror.far=waterfront?700:145
    mirror.updateProjectionMatrix()
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
      reflection.value=1-T.MathUtils.smoothstep(distance,90,140)
    } finally {
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate=auto
    }
  }
  return {material,prepare}
}

// Isolated quads keep a sharp lip at the jump and a continuous base below it.
export function pave(b:District,first:number,last:number,material:T.Material) {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[],zones:number[]=[]
  for(let m=first;m<last;m+=2){
    const a=forkAt(m+1)
    function strip(lo:number,hi:number,upper:boolean,ramp=false){
      const start=vertices.length/3
      for(const t of [m,m+2]) {
        const profile=bridge(t-(a??0))
        const y=upper?profile.base+(ramp?profile.ramp:0):0
        for(const x of [lo,hi]) {
          vertices.push(...pos(t,x+(upper?profile.shift:0),y).toArray())
          uv.push(x,t)
          zones.push(cover(t,upper?1:-1),ramp?1:upper?2:0,wetDistance(t))
        }
      }
      indices.push(start,start+2,start+1,start+2,start+3,start+1)
    }
    if(a===undefined)strip(-11.6,11.6,false)
    else {
      strip(-11.6,0,false)
      strip(0,11.6,true)
      if(m-a>=298 && m-a<330)strip(0,11.6,true,true)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('surfaceType',new T.Float32BufferAttribute(zones,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,material)
  mesh.receiveShadow=true
  mesh.name='Six-lane asphalt'
  b.register(mesh,465,false)
}
