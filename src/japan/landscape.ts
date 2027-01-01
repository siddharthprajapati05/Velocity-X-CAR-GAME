import * as T from 'three'
import { japan } from './route.ts'
import { skyNoise } from '../sky-noise.ts'
import { random } from '../nyc/kit.ts'

// The summit stays at a fixed bearing. Only the foreground ridges move
// against the skyline. The lake samples the same sky with a rippled normal.
const horizon=skyNoise+`
  uniform sampler2D fuji,ridges;
  vec3 panorama(vec3 d){
    float angle=atan(d.x,d.z);
    float dip=.072*smoothstep(12.,150.,cameraPosition.y);
    float h=max(-.024,d.y+dip);
    vec3 air=mix(vec3(.84,.87,.9),vec3(.065,.315,.77),smoothstep(-.05,.44,h));
    float cloud=clouds(d.xz*vec2(1.8,3.2)/(h+.12));
    air=mix(air,vec3(.99,.95,.9),.6*smoothstep(.49,.76,cloud)*smoothstep(.05,.23,h));
    vec2 hillsUV=vec2(angle*.63662+.24,h*3.12+.08);
    vec3 hills=texture2D(ridges,hillsUV).rgb;
    air=mix(hills,air,smoothstep(.22,.29,h));
    float zoom=1.+.48*smoothstep(63.,185.,cameraPosition.y);
    vec2 uv=vec2(.5-angle*.67/zoom,.023+h*2.64/zoom);
    vec3 photo=texture2D(fuji,uv).rgb;
    float blend=(1.-smoothstep(.43,.74,abs(angle)/zoom+.06*cloud))*(1.-smoothstep(.30,.37,h/zoom));
    vec3 horizonColor=mix(air,photo,blend);
    return mix(horizonColor,vec3(.25,.366,.434),smoothstep(-.036,.024,-d.y-dip));
  }`
export function landscape(scene:T.Scene,fuji:T.Texture,ridges:T.Texture,waterGates:number[][]){
  const gates=waterGates.map(([m,x])=>{
    const p=japan.circuitPoint(m,x)
    return new T.Vector4(p.x,p.z,p.tangentX,p.tangentZ)
  })
  const time={value:0},uniforms={time,fuji:{value:fuji},ridges:{value:ridges}}
  const sky=new T.Mesh(new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:horizon+`
      varying vec3 ray;
      void main(){
        gl_FragColor=vec4(panorama(normalize(ray)),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.name='Mount Fuji'
  sky.frustumCulled=false
  sky.renderOrder=-10
  scene.add(sky)
  const lake=new T.Mesh(new T.PlaneGeometry(11000,11000),new T.ShaderMaterial({
    uniforms:{...uniforms,gates:{value:gates}},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:horizon+`
      varying vec3 world;
      uniform vec4 gates[${gates.length}];
      uniform float time;
      void main(){
        vec3 d=normalize(world-cameraPosition);
        vec2 p=world.xz;
        float swell=noise2d(p*vec2(.8,2.4)+time*.6)-.5;
        float ripple=noise2d(p*vec2(2.1,6.)+swell-time*.85)-.5;
        float wave=.048*swell+.032*ripple;
        vec3 reflected=panorama(normalize(vec3(d.x+wave,-d.y+wave,d.z)));
        // Intersect the reflected ray with the gate planes. This keeps
        // the posts rooted in the lake without a second scene render.
        for(int i=0;i<${gates.length};i++){
          vec2 delta=gates[i].xy-p;
          vec2 n=gates[i].zw;
          float t=dot(n,delta)/dot(n,d.xz);
          if(t<=0. || t>170.)continue;
          vec2 hit=d.xz*t-delta;
          float x=abs(dot(hit,vec2(n.y,-n.x))+wave*t);
          float y=-1.85+t*(wave-d.y);
          bool post=abs(x-4.2+.045*y)<.5 && y<10.;
          bool top=x<7.7 && abs(y-9.65-max(0.,x-4.)*.155)<.6;
          if(post || top || (x<6. && abs(y-7.)<.36))
            reflected=y<1.3?vec3(.026):vec3(.39,.038,.014);
        }
        vec3 water=vec3(.015,.19,.24)*(1.+.25*swell);
        vec3 lake=mix(water,reflected,.18+.62*pow(1.-abs(d.y),7.));
        float haze=smoothstep(360.,1450.,length(world-cameraPosition));
        gl_FragColor=vec4(mix(lake,vec3(.25,.366,.434),haze),1.);
        #include <colorspace_fragment>
      }`
  }))
  lake.name='Lake Kawaguchi'
  lake.rotation.x=-Math.PI/2
  lake.position.set(0,-1.85,-1000)
  scene.add(lake)

  const rng=random(883)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:3*620},()=>rng()),3))
  const petals=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying float fade;
      void main(){
        float phase=position.x*48.+time*2.;
        vec3 p=position*vec3(54.,12.,54.);
        p+=vec3(time*1.8+sin(phase),-time*1.42+cos(phase)*.35,sin(phase*.78));
        p.xz=mod(p.xz-cameraPosition.xz,54.)-27.;
        p.y=mod(p.y,12.)-2.6;
        fade=(1.-smoothstep(12.,26.,length(p)))*(.65+.35*sin(phase*2.));
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
        gl_PointSize=clamp(42./gl_Position.w,1.,7.);
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        vec2 p=gl_PointCoord-.5;
        if(length(vec2(p.x+p.y*.45,p.y*1.5))>.49)discard;
        gl_FragColor=vec4(1.,.62,.73,fade);
        #include <colorspace_fragment>
      }`
  }))
  petals.frustumCulled=false
  petals.name='Falling blossom'
  scene.add(petals)
  return {petals,weather:(dt:number)=>{time.value+=dt}}
}
