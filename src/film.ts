import * as T from 'three'
import {presets,type Graphics,type Conditions} from './graphics.ts'

const vertexShader=`
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const downsample=`
  varying vec2 st;
  uniform sampler2D image;
  uniform vec2 pixel;
  void main(){
    vec2 r=pixel*.85;
    gl_FragColor=.25*(texture2D(image,st-r)+texture2D(image,st+r)
       +texture2D(image,st+vec2(r.x,-r.y))+texture2D(image,st+vec2(-r.x,r.y)));
  }`
const glow=`
  varying vec2 st;
  uniform sampler2D history;
  uniform vec2 pixel;
  uniform float night;
  vec3 bright(vec2 p){
    vec3 c=min(texture2D(history,p).rgb,vec3(6.));
    float peak=max(max(c.r,c.g),c.b);
    return c*smoothstep(.68-night*.39,1.55-night*.81,peak);
  }
  void main(){
    vec3 b=bright(st)*2.;
    for(int i=0;i<12;i++){
      float a=float(i)*2.4;
      b+=bright(st+vec2(cos(a),sin(a))*pixel*sqrt(float(i)+1.)*4.);
    }
    gl_FragColor=vec4(b/14.,1.);
  }`

// Scene colour remains linear until this pass. Keep the centre and HUD
// sharp, compress only highlights, and estimate contact shade from depth.
const finish=`
  varying vec2 st;
  uniform sampler2D image,depthMap,bloom;
  uniform vec2 pixel,clipPlanes,sunUV;
  uniform mat4 inverseLens;
  uniform mat3 worldBasis;
  uniform vec3 sunDirection;
  uniform float strength,night,daylight,exposure;
  uniform int samples,streaks;
  uniform bool hasBloom;
  float viewZ(vec2 p){
    float z=texture2D(depthMap,p).x;
    return clipPlanes.x/(1.-z*(1.-clipPlanes.x/clipPlanes.y));
  }
  float shadow(float z){
    if(samples==0 || z>65.)return 1.;
    float radius=clamp(.15/(.14+z),.001,.023);
    vec2 offset=radius*vec2(pixel.x/pixel.y,1.);
    float darkness=0.;
    for(int i=0;i<10;i++){
      if(i>=samples)break;
      float angle=float(i)*2.4;
      vec2 v=vec2(cos(angle),sin(angle))*offset*sqrt((float(i)+1.)/float(samples));
      float gap=z-viewZ(st+v);
      darkness+=smoothstep(.04,.23,gap)*(1.-smoothstep(.28,1.1,gap));
    }
    return 1.-.48*darkness/float(samples);
  }
  void main(){
    vec2 axis=st-vec2(.5,.535);
    vec3 c=texture2D(image,st).rgb;
    float z=viewZ(st);
    vec3 dir=normalize(worldBasis*(inverseLens*vec4(st*2.-1.,1.,1.)).xyz);
    if(streaks>0 && strength>.001){
      vec2 span=axis*smoothstep(.14,.65,length(axis))*strength;
      for(int i=1;i<=7;i++){
        if(i>streaks)break;
        c+=texture2D(image,st-span*float(i)/float(streaks)).rgb;
      }
      c/=float(streaks+1);
    }
    float empty=step(clipPlanes.y*.999,z);
    if(empty<.5)c*=shadow(z);
    float toward=max(0.,dot(dir,sunDirection));
    if(hasBloom){
      vec3 light=texture2D(bloom,st).rgb*.36;
      vec2 r=pixel*7.;
      light+=.16*(texture2D(bloom,st+r).rgb+texture2D(bloom,st-r).rgb+
        texture2D(bloom,st+vec2(-r.x,r.y)).rgb+texture2D(bloom,st+vec2(r.x,-r.y)).rgb);
      c+=light*(.14+.29*night)*(1.-empty*night);
      // Integrate sun visibility toward the light. Tree trunks, buildings
      // and tunnel roofs interrupt the shafts at their actual silhouettes.
      if(daylight>.01 && toward>.66 && samples>0){
        float visibility=0.;
        vec2 delta=(sunUV-st)*.045;
        for(int i=0;i<14;i++){
          vec2 q=st+delta*float(i);
          if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))break;
          visibility+=step(.99992,texture2D(depthMap,q).r);
        }
        c+=vec3(1.,.73,.41)*visibility*.017*pow(toward,9.)*daylight;
      }
    }
    if(empty<.5)c*=mix(vec3(1.),vec3(.88,.95,1.08),.36*night);
    c=max(vec3(0.),c*exposure);
    float peak=max(c.r,max(c.g,c.b));
    if(peak>.65){
      float white=.65+.35*(1.-exp(-2.86*(peak-.65)));
      c=mix(c*white/peak,vec3(white),.35*smoothstep(1.4,5.,peak));
    }
    c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.075);
    c*=1.-.21*smoothstep(.13,.58,dot(axis,axis));
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <colorspace_fragment>
  }`

export function film(renderer:T.WebGLRenderer){
  const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  const world=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1)})
  const small=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
  const halo=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
  const flat=new T.Scene(),lens=new T.Camera(),size=new T.Vector2(),light=new T.Vector3()
  const uniforms={
    image:{value:world.texture},history:{value:small.texture},bloom:{value:halo.texture},depthMap:{value:world.depthTexture},
    pixel:{value:new T.Vector2()},clipPlanes:{value:new T.Vector2()},sunUV:{value:new T.Vector2()},
    inverseLens:{value:new T.Matrix4()},worldBasis:{value:new T.Matrix3()},sunDirection:{value:new T.Vector3()},
    strength:{value:0},streaks:{value:0},samples:{value:0},night:{value:0},
    daylight:{value:0},exposure:{value:1},hasBloom:{value:false}
  }
  const [copy,blur,grade]=[downsample,glow,finish].map(fragmentShader=>new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,depthWrite:false,depthTest:false,toneMapped:false
  }))
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),grade)
  quad.frustumCulled=false
  flat.add(quad)
  const reflection={value:null as T.Texture|null}
  function draw(scene:T.Scene,camera:T.PerspectiveCamera,sun:T.DirectionalLight,settings:Graphics,
    env:Conditions,speed:number){
    const preset=presets[settings.quality],u=uniforms
    const prev=renderer.getRenderTarget()
    renderer.getDrawingBufferSize(size)
    const x=size.x,y=size.y
    if(world.width!==x || world.height!==y){
      reflection.value=null
      world.setSize(x,y)
      small.setSize(Math.ceil(x/4),Math.ceil(y/4))
      halo.setSize(small.width,small.height)
    }
    const aa=settings.quality==='ultra'?4:settings.quality==='high'?2:0
    if(world.samples!==aa){world.dispose();world.samples=aa}
    u.pixel.value.set(1/x,1/y)
    u.clipPlanes.value.set(camera.near,camera.far)
    u.inverseLens.value.copy(camera.projectionMatrixInverse)
    u.worldBasis.value.setFromMatrix4(camera.matrixWorld)
    const direction=u.sunDirection.value.subVectors(sun.position,sun.target.position).normalize()
    light.copy(direction).multiplyScalar(100).add(camera.position).project(camera)
    u.sunUV.value.set(.5+.5*light.x,.5+.5*light.y)
    u.daylight.value=env.open*(1-env.night)*(1-env.storm*.72)
    u.night.value=env.night
    u.exposure.value=renderer.toneMappingExposure*(1.05+env.night*.11)
    u.strength.value=.049*T.MathUtils.smoothstep(speed,29,98)
    u.streaks.value=settings.motion?preset.blur:0
    u.samples.value=preset.ao
    u.hasBloom.value=settings.quality!=='low'
    try{
      renderer.setRenderTarget(world)
      renderer.render(scene,camera)
      if(u.hasBloom.value){
        quad.material=copy
        renderer.setRenderTarget(small)
        renderer.render(flat,lens)
        quad.material=blur
        renderer.setRenderTarget(halo)
        renderer.render(flat,lens)
      }
      reflection.value=preset.ao?small.texture:null
      quad.material=grade
      renderer.setRenderTarget(prev)
      renderer.render(flat,lens)
    }finally{renderer.setRenderTarget(prev)}
  }
  function dispose(){
    for(const resource of [world,small,halo,copy,blur,grade,quad.geometry])resource.dispose()
    reflection.value=null
  }
  return {draw,dispose,reflection}
}
