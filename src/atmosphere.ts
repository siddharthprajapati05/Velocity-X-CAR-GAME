import { skyCycle } from './sky-cycle.ts'
import * as T from 'three'
import { conditions,presets,type Graphics,type Conditions } from './graphics.ts'
import type {Track} from './tracks.ts'
import {film} from './film.ts'
import {weatherEffects} from './weather-effects.ts'

const edges:Record<Track,number>={alpine:10.05,harbor:10.65,'new-york':11.1,caldera:10.32,japan:9.55,desert:11.1}
const colors:Record<Track,number>={alpine:0x7edfff,harbor:0x10ffef,'new-york':0xffb651,caldera:0xff5421,japan:0xff6396,desert:0xffad3c}

// Extend the track's original shader after its markings, contact patches
// and local mirrors have been evaluated. All roads carry metre-based UVs.
function surfaces(scene:T.Scene,map:Track){
  const state={
    roadClimate:{value:new T.Vector4()},
    roadEdge:{value:edges[map]},roadAccent:{value:new T.Color(colors[map])},
    previousView:{value:null as T.Texture|null},prevRoadView:{value:new T.Matrix4()}
  }
  const materials=new Set<T.Material>()
  scene.traverse(node=>{
    if(node instanceof T.Mesh && node.name.endsWith('asphalt'))materials.add(node.material)
  })
  for(const mat of materials){
    const original=mat.onBeforeCompile,cache=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>cache+'-road-weather-'+map
    mat.onBeforeCompile=function(shader,renderer){
      original.call(this,shader,renderer)
      Object.assign(shader.uniforms,state)
      shader.vertexShader='varying vec3 asphaltPoint; varying vec2 asphaltUv;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        asphaltPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        asphaltUv=uv;`)
      shader.fragmentShader=`
        varying vec3 asphaltPoint;
        varying vec2 asphaltUv;
        uniform vec4 roadClimate;
        uniform vec3 roadAccent;
        uniform float roadEdge;
        uniform sampler2D previousView;
        uniform mat4 prevRoadView;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        {
          float wetness=roadClimate.x;
          float nightLevel=roadClimate.y;
          float m=asphaltUv.y;
          float x=abs(asphaltUv.x);
          float range=length(cameraPosition-asphaltPoint);
          float detail=1.-smoothstep(18.,95.,range);
          float coarseTex=texture2D(map,asphaltUv*vec2(.081,.043)).r;
          float fineTex=texture2D(map,asphaltUv*1.19).r;
          float seam=abs(mod(m+coarseTex*.42+.17*sin(4.*x+floor(m/29.)),29.)-14.5);
          float chip=1.-smoothstep(.006,.04+fwidth(m)*.33,seam);
          outgoingLight*=1.-detail*chip*.45*(1.-smoothstep(.03,.23,coarseTex));
          outgoingLight*=1.+detail*clamp((fineTex-.08)*1.45,-.105,.18);
          if(wetness>.001){
            float glaze=smoothstep(.025,.18,coarseTex+.11*fineTex+.034*sin(m*.51+x));
            float water=wetness*(.22+.78*glaze);
            outgoingLight*=1.-.4*water;
            vec3 V=normalize(cameraPosition-asphaltPoint);
            vec3 bounce=reflect(-V,vec3(0.,1.,0.));
            vec3 skyTint=mix(vec3(.22,.31,.43),vec3(.017,.042,.094),nightLevel);
            vec3 glint=skyTint;
            if(roadClimate.w>.5){
              vec4 uvp=prevRoadView*vec4(asphaltPoint+bounce*min(range,25.),1.);
              vec2 q=.5+.5*uvp.xy/max(.01,uvp.w);
              q.y+=clamp((fineTex-.07)*.13,-.018,.046)+.006*sin(m*35.+roadClimate.z*3.);
              vec2 inset=smoothstep(vec2(.0),vec2(.09),min(q,1.-q));
              glint=mix(glint,min(texture2D(previousView,q).rgb,vec3(2.)),inset.x*inset.y*.84);
            }
            outgoingLight=mix(outgoingLight,glint,water*(.08+.49*pow(1.-abs(V.y),3.)));
          }
          float margin=abs(x-roadEdge+.32);
          float stripe=abs(mod(m+3.,6.)-3.);
          float stud=(1.-smoothstep(.025,.055+fwidth(x)*.5,margin))*(1.-smoothstep(.06,.14+fwidth(m)*.38,stripe));
          outgoingLight+=roadAccent*stud*(.45+nightLevel*2.)*detail;
          float streak=exp(-margin*3.-stripe*1.9);
          outgoingLight+=roadAccent*nightLevel*.24*streak;
          float station=abs(mod(m+20.,40.)-20.);
          float shoulder=max(0.,roadEdge-x);
          float poolLight=exp(-.015*station*station-.043*shoulder*shoulder);
          outgoingLight+=nightLevel*poolLight*roadAccent*(.018+.095*diffuseColor.rgb);
        }
        #include <opaque_fragment>`)
    }
    mat.needsUpdate=true
  }
  return state
}

const evening=new T.Color(0xff9b55),moon=new T.Color(0x91baff),blue=new T.Color(0x476aac)
const nightFog=new T.Color(0x182844),twilight=new T.Color(0xf5a577)
export function atmosphere(scene:T.Scene,sun:T.DirectionalLight,map:Track){
  const sky=scene.children.find((o):o is T.HemisphereLight=>o instanceof T.HemisphereLight)
  const ground=surfaces(scene,map),weather=weatherEffects(scene,map)
  const rim=new T.PointLight(0x9fd5ff,0,7.6,1.7)
  rim.name='Body rim light'
  scene.add(rim)
  const originalSun=new T.Color(),originalSky=new T.Color(),originalFog=new T.Color(),haze=new T.Color()
  const cycle=skyCycle(scene)
  const snow=scene.getObjectByName('Snow flurries')
  let post:ReturnType<typeof film>|undefined
  let time=0
  function reset(){
    time=0
    weather.reset()
    ground.previousView.value=null
    if(post)post.reflection.value=null
  }
  function dispose(){
    reset()
    post?.dispose()
    post=undefined
  }
  function update(cfg:Graphics,dt:number,shelter:number){
    time+=dt
    const env=conditions(map,cfg,time,shelter)
    cycle.set(env.night,env.dusk,env.storm,time)
    return env
  }
  function draw(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],cfg:Graphics,
    env:Conditions,speed:number,airborne:boolean,dt:number){
    post??=film(renderer)
    const {storm,wet,open}=env
    const night=env.night*open,dusk=env.dusk*open
    const fog=scene.fog
    const sunPower=sun.intensity,skyPower=sky?.intensity??0,environment=scene.environmentIntensity
    const distance=fog instanceof T.Fog?fog.far:fog instanceof T.FogExp2?fog.density:0
    rim.position.set(-2.4,3.35,-2.8).applyQuaternion(cars[0].quaternion).add(cars[0].position)
    rim.intensity=night*19+dusk*5
    originalSun.copy(sun.color)
    sun.color.lerp(evening,dusk*.89).lerp(moon,night)
    sun.intensity*= (1-.41*dusk-.85*night)*(1-.49*storm)
    scene.environmentIntensity*=(1-.32*dusk-.72*night)*(1-.21*storm)
    if(sky){
      originalSky.copy(sky.color)
      sky.color.lerp(blue,.32*dusk+.84*night)
      sky.intensity*=1-.26*dusk-.53*night
    }
    if(fog){
      originalFog.copy(fog.color)
      haze.setHex(env.tint)
      fog.color.lerp(haze,storm*.72).lerp(twilight,dusk*.51).lerp(nightFog,night*.97)
      if(fog instanceof T.FogExp2)fog.density=distance*(1+storm*1.35)
      if(fog instanceof T.Fog)fog.far=distance*(1-.52*storm)
    }
    if(snow instanceof T.Points){
      snow.visible=storm>0
      snow.geometry.setDrawRange(0,Math.floor(1100*presets[cfg.quality].particles*Math.min(1,storm*3)))
    }
    const history=presets[cfg.quality].ao && time>0?post.reflection.value:null
    ground.previousView.value=history
    ground.roadClimate.value.set(wet,night,time,history?1:0)
    weather.draw(env,cfg.quality,cars,speed,airborne,dt,time)
    camera.updateMatrixWorld()
    try{
      post.draw(scene,camera,sun,cfg,env,speed)
      ground.prevRoadView.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    }finally{
      sun.color.copy(originalSun)
      sun.intensity=sunPower
      scene.environmentIntensity=environment
      if(sky){sky.color.copy(originalSky);sky.intensity=skyPower}
      if(fog)fog.color.copy(originalFog)
      if(fog instanceof T.FogExp2)fog.density=distance
      if(fog instanceof T.Fog)fog.far=distance
    }
  }
  return {update,draw,reset,dispose,reflection:ground.previousView,get clock(){return time}}
}
