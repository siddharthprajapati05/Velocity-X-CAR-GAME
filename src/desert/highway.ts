import * as T from 'three'
import { mirrorView } from '../winter-pavement.ts'
import type { Deck } from '../nyc/route.ts'
import { ramps,desert,splits,split,shade,profile,tunnelStart,tunnelEnd } from './route.ts'
import { pi,steel,glow,drum,pos,bearing,sweep, type Batch,type Signs } from './kit.ts'

function pavement(map:T.Texture,sand:T.Texture){
  const material=new T.MeshStandardMaterial({map,roughness:.86})
  const target=new T.WebGLRenderTarget(640,360)
  material.addEventListener('dispose',()=>target.dispose())
  const mirror=new T.PerspectiveCamera()
  const poses=Array.from({length:6},()=>new T.Vector4())
  const count={value:0},blend={value:0}
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{dustMap:{value:sand},tunnelMirror:{value:target.texture},blend,poses:{value:poses},count})
    const varying='varying vec4 clipPos; varying vec3 road;\n'
    s.vertexShader=varying+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      clipPos=gl_Position; road=position;`)
    s.fragmentShader=varying+`
      uniform sampler2D dustMap, tunnelMirror;
      uniform int count;
      uniform vec4 poses[6];
      uniform float blend;
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float m=st.y;
      float u=abs(st.x);
      float underground=smoothstep(1729.,1738.,m)*(1.-smoothstep(2722.,2731.,m));
      float grain=texture2D(map,st*.31).r;
      float tar=texture2D(map,st*vec2(.61,.032)).r;
      float grooves=abs(mod(st.x+.16*sin(m*.04),3.7)-1.85);
      float wear=1.-smoothstep(.15,.52,abs(grooves-.85));
      vec3 asphalt=vec3(.90,.96,1.)*(.018+.62*grain+.23*tar)*(1.-.24*wear);
      float aa=clamp(fwidth(st.x),.004,.14);
      float cracks=abs(fract((m+sin(st.x*2.8)*.26+tar*2.)/43.)-.5)*43.;
      asphalt*=1.-.65*(1.-smoothstep(.01,.05,cracks));
      float line=1.-smoothstep(.075-aa,.075+aa,abs(mod(st.x+1.85,3.7)-1.85));
      float edge=1.-smoothstep(.10-aa,.10+aa,abs(u-11.1));
      float divide=max(step(250.,m)-step(1250.,m),step(3550.,m)-step(4550.,m));
      float centre=divide*(1.-smoothstep(.09-aa,.09+aa,abs(u-.38)));
      asphalt=mix(asphalt,vec3(.76,.77,.74),line*step(.60,fract(m/10.))*.88);
      asphalt=mix(asphalt,vec3(1.,.59,.07),max(edge,centre));
      vec3 dust=texture2D(dustMap,st*vec2(.12,.042)).rgb;
      float wind=sin(.24*m+st.x)*.4+sin(.078*m)*.63;
      float drift=smoothstep(8.9,12.4,u+wind+3.*(dust.r-.46));
      asphalt=mix(asphalt,dust,drift*(1.-underground)*(1.-divide*.78));
      float ramp=min(abs(m-5718.),abs(m-6238.));
      if(ramp<12.)asphalt=mix(vec3(.045),vec3(1.,.43,.035),step(.48,fract((m+u*.52)/4.)));
      if(m<2.1)asphalt=vec3(.04+.79*mod(floor(st.x/.7)+floor(m/.7),2.));
      diffuseColor.rgb=asphalt;
    `).replace('#include <opaque_fragment>',`
      if(underground>0.){
        vec3 lamps=mix(vec3(.09,.7,1.),vec3(1.,.42,.06),step(0.,st.x));
        float bars=pow(.5+.5*cos(m*.7854),5.);
        vec3 polished=asphalt*(vec3(.42,.61,.84)+bars*.6)+lamps*(.006+.13*pow(u/12.,4.));
        vec2 q=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
        q.y+=.055*(grain-.065);
        vec3 shine=texture2D(tunnelMirror,q).rgb;
        outgoingLight=mix(outgoingLight,polished+shine*blend*.23,underground*.96);
      }
      float occlusion=0.;
      for(int i=0;i<6;i++){
        if(i>=count)break;
        vec3 delta=road-poses[i].xyz;
        vec2 f=vec2(sin(poses[i].w),cos(poses[i].w));
        vec2 local=vec2(dot(f,delta.xz),dot(vec2(f.y,-f.x),delta.xz));
        float d=length(max(abs(local)-vec2(1.65,.74),vec2(0.)));
        occlusion=max(occlusion,.88*(1.-smoothstep(.0,.86,d))/(1.+delta.y*delta.y));
      }
      outgoingLight*=1.-occlusion;
      #include <opaque_fragment>`)
  }
  function prepare(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,cars:T.Group[],m:number){
    count.value=cars.length
    cars.forEach((car,i)=>poses[i].set(car.position.x,car.position.y,car.position.z,car.rotation.y))
    blend.value=0
    if(camera.userData.lowGraphics || !shade(m))return
    mirrorView(camera,mirror)
    mirror.far=155
    mirror.updateProjectionMatrix()
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
      blend.value=shade(m)
    }finally{
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate=auto
    }
  }
  return {material,prepare}
}

export function highway(scene:T.Scene,b:Batch,sign:Signs,tar:T.Texture,sand:T.Texture,rock:T.Texture){
  const road=pavement(tar,sand)
  const edge=new T.MeshStandardMaterial({color:0x847465,side:T.DoubleSide})
  const rim=new T.MeshStandardMaterial({color:0xc7c3b5,metalness:.55,roughness:.42,side:T.DoubleSide})
  const cliff=new T.MeshStandardMaterial({map:rock,side:T.DoubleSide})
  function span(first:number,end:number,deck:Deck){
    const lo=deck===1?0:-11.65,hi=deck===-1?0:11.65
    sweep(scene,'Mirage asphalt',first,end,deck,[[lo,0],[hi,0]],road.material)
    sweep(scene,'Roadbed',first,end,deck,[[lo,0],[lo,-1.3],[hi,-1.3],[hi,0]],edge).castShadow=true
    for(const side of [lo,hi]){
      const x=side+(side===hi?-.19:.19)
      if(deck===1 && first>=3550){
        sweep(scene,'Ridge retaining wall',first,end,deck,[[side,-.2,0],[side,-49,3]],cliff)
      }
      const from=side===0 && first===split(first)?first+6:first
      const to=side===0 && split(end-1)!+1000===end?end-6:end
      sweep(scene,'Steel barrier',from,to,deck,[[x,.47],[x,.62],[x+.065,.69],[x,.76],[x,.87]],rim)
      for(let m=from;m<to;m+=5){
        b.put(pos(m,x,.4,deck),.14,.84,.14,0x838587,steel)
        if(m%2===0)b.put(pos(m,x,.94,deck),.16,.13,.08,side===hi?0xffbd43:0xff5635,glow)
      }
    }
    if(deck===1 && first<1250){
      for(let m=first+20;m<end;m+=40){
        const lower=profile(m,-1)
        const x=profile(m,1).shift+5.8
        if(Math.abs(x-lower.shift+5.8)<13)continue
        const p=pos(m,5.8,0,deck)
        const h=p.y-lower.height+6
        b.put(p.clone().setY(p.y-h/2-1),3.4,h,3.8,0xa98269)
        b.put(p.clone().setY(p.y-2),10.8,1.8,4.1,0x9d8370)
      }
    }
  }
  for(let i=0;i<8000;i+=50){
    if(split(i)!==undefined){span(i,i+50,1);span(i,i+50,-1)}
    else span(i,i+50,0)
  }
  function gantry(m:number,ids:number[]){
    const yaw=bearing(m)
    for(const x of [-12.5,12.5])b.put(pos(m,x,3.5),.42,9,.42,0x4e5253,steel)
    b.put(pos(m,0,7.19),25.5,.65,.5,0x393f40,steel,undefined,yaw)
    for(const [j,id] of ids.entries())sign(b,id,pos(m,ids.length===1?0:6.05-j*12.1,7.15-(m===0?.12:0)).add(new T.Vector3(-.32*Math.sin(yaw),0,-.32*Math.cos(yaw))),ids.length===1?19:11.8,yaw+pi)
  }
  gantry(0,[0])
  gantry(158,[1,2])
  gantry(1670,[5])
  gantry(3450,[3,4])
  for(const r of ramps)gantry(r-96,[8])
  gantry(7860,[14])
  for(const a of splits)for(const deck of [-1,1] as const){
    const m=a+850
    for(const side of [deck*.6,deck*11])b.put(pos(m,side,3.25,deck),.16,6.6,.16,0x939187,steel)
    b.beam(pos(m,deck*.6,6.45,deck),pos(m,deck*11,6.45,deck),.25,.25,0x706657)
    sign(b,9,pos(m-.23,deck*5.8,6.45,deck),8,bearing(m,deck)+pi,1.33)
  }
  for(const bend of desert.bends){
    for(let m=bend.start-20;m<bend.start+bend.size;m+=25){
      const x=-bend.turn*12.3
      b.put(pos(m,x,.65),.13,2.8,.13,0x747777,steel)
      sign(b,bend.turn>0?12:13,pos(m,x,2),4,bearing(m)+pi+bend.turn*.62,1.12)
    }
  }
  return road.prepare
}
