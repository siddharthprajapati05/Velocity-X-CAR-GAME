import * as T from 'three'
import { pos,random } from './kit.ts'
import type { Floor } from './land.ts'

export const sunOffset=new T.Vector3(-55,16,-21)

export function atmosphere(scene:T.Scene,horizon:T.Texture,clock:{value:number},floor:Floor){
  const uniforms={land:{value:horizon},clock,lightDir:{value:sunOffset.clone().normalize()}}
  const noise=`
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise2d(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
        mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
    }
    float clouds(vec2 p){
      return .56*noise2d(p)+.26*noise2d(p*2.2)+.12*noise2d(p*4.5)+.06*noise2d(p*9.1);
    }`
  const vault=new T.Mesh(new T.SphereGeometry(1,36,26),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:noise+`
      varying vec3 ray;
      uniform sampler2D land;
      uniform float clock;
      uniform vec3 lightDir;
      void main(){
        vec3 n=normalize(ray);
        float h=max(n.y,.0);
        float u=atan(n.x,n.z)*.477465+.5;
        float shimmer=.0019*sin(n.y*554.+n.x*45.+clock*3.)*sin(n.z*77.+clock*2.);
        vec3 ridge=texture2D(land,vec2(u,.26+(n.y+shimmer)*2.7)).rgb;
        vec3 sky=mix(vec3(.98,.56,.33),vec3(.054,.214,.414),smoothstep(-.18,.64,h));
        vec2 air=n.xz/(.08+h)*vec2(2.6,5.8)+clock*vec2(.016,.006);
        float mist=smoothstep(.46,.74,clouds(air))*smoothstep(.05,.36,h);
        sky=mix(sky,vec3(1.,.75,.55),mist*.62);
        vec3 horizon=mix(ridge,vec3(1.,.62,.36),.32);
        sky=mix(horizon,sky,smoothstep(.139,.247,n.y));
        float a=max(0.,dot(n,lightDir));
        sky+=vec3(1.,.58,.235)*(.38*pow(a,11.)+1.65*pow(a,305.)+6.*smoothstep(.99974,.99991,a));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  vault.frustumCulled=false
  vault.renderOrder=-10
  vault.layers.enable(1)
  scene.add(vault)

  // Sample a wind-advected density field through each low dust bank.
  const sand=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.BackSide,uniforms,
    vertexShader:`
      varying vec3 exitPoint;
      varying vec3 viewOrigin;
      void main(){
        exitPoint=position;
        viewOrigin=inverse(modelViewMatrix)[3].xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 exitPoint;
      varying vec3 viewOrigin;
      uniform float clock;
      void main(){
        vec3 d=normalize(exitPoint-viewOrigin);
        vec3 front=mix(vec3(.5),vec3(-.5),step(vec3(0.),d));
        vec3 dist=abs(exitPoint-front)/max(abs(d),vec3(.00001));
        float travel=min(length(exitPoint-viewOrigin),min(dist.x,min(dist.y,dist.z)));
        float depth=0.;
        for(int i=0;i<8;i++){
          vec3 p=exitPoint-d*travel*(float(i)+.5)*.125;
          float f=noise2d(p.xz*4.+p.y*1.7-vec2(clock*.17,clock*.037));
          depth+=max(0.,f-.23)*max(0.,1.-dot(p,p)*4.)*(.65-p.y);
        }
        gl_FragColor=vec4(.93,.53,.225,min(.28,depth*travel*.18));
        #include <colorspace_fragment>
      }`
  })
  const volume=new T.BoxGeometry()
  const rand=random(266)
  for(const m of [189,1292,1444,2796,2912,3210,3390,4610,4960,5150,5440,5580,5780,6040,6330,6590,6750,6900,7170,7400,7650,7800]){
    const p=pos(m,(rand()>.5?-1:1)*(23+rand()*27))
    const cloud=new T.Mesh(volume,sand)
    cloud.scale.set(46+rand()*40,4+rand()*9,30+rand()*35)
    cloud.position.copy(p).setY(floor(p.x,p.z)+cloud.scale.y*.3)
    cloud.name='Windblown dust'
    scene.add(cloud)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:3*950},()=>rand()-.5),3))
  const grains=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      uniform float clock;
      varying float alpha;
      void main(){
        vec3 p=position*vec3(65.,5.,65.);
        p.x=mod(p.x+clock*(6.+position.y*4.),65.)-32.5;
        p.y+=.27*sin(p.z+clock);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(18./max(1.,gl_Position.w),.65,2.);
        alpha=.28*(1.-smoothstep(7.,32.,gl_Position.w));
      }`,
    fragmentShader:'varying float alpha;void main(){gl_FragColor=vec4(1.,.78,.51,alpha);}'
  }))
  grains.frustumCulled=false
  scene.add(grains)
  return (p:T.Vector3,cover:number)=>{
    grains.visible=cover<.04
    grains.position.set(Math.round(p.x/10)*10,p.y+1.9,Math.round(p.z/10)*10)
  }
}
