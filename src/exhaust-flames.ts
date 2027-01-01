import * as T from 'three'
import { reflectionLayer } from './winter-pavement.ts'
import { lengthScale } from './driving.ts'

// Measured in metres on the rear of each model at its base length. Each opening
// has a centre and two radii, including the wide, single central outlets.
type Outlet=[x:number,y:number,z:number,rx:number,ry:number]
function pair(x:number,y:number,z:number,rx:number,ry=rx):Outlet[] {
  return [[-x,y,z,rx,ry],[x,y,z,rx,ry]]
}
export const outlets:Record<string,Outlet[]>={
  'lamborghini-aventador':pair(0.256,0.504,-2.065,0.042),
  'bugatti-chiron':[...pair(0.402,0.353,-2.185,0.036),...pair(0.402,0.256,-2.185,0.036)],
  'mclaren-p1':[[0,0.557,-2.126,0.122,0.034]],
  'ferrari-laferrari':[...pair(0.60,0.269,-2.079,0.038),...pair(0.70,0.269,-2.057,0.038)],
  'porsche-911-gt3-rs':pair(0.054,0.35,-2.17,0.036),
  'nissan-gt-r-r35':[...pair(0.521,0.319,-2.122,0.05),...pair(0.653,0.325,-2.072,0.05)],
  'bmw-m3':[...pair(0.25,0.32,-2.162,0.036),...pair(0.356,0.32,-2.154,0.036)],
  'koenigsegg-jesko':[[0,0.512,-2.179,0.102,0.033]],
  'toyota-supra':[[0.51,0.289,-2.12,0.049,0.049]],
  'ford-mustang':pair(0.571,0.273,-2.013,0.031),
  'audi-r8':pair(0.661,0.31,-2.013,0.055,0.044),
  'pagani-huayra':[...pair(0.042,0.677,-2.147,0.028),...pair(0.042,0.593,-2.166,0.028)]
}
for (const [id,pipes] of Object.entries(outlets)) {
  const scale=lengthScale(id)
  for (const pipe of pipes) for(let i=0;i<pipe.length;i++) pipe[i]*=scale
}

// A small repeating noise volume gives the main view and puddle reflection
// the same moving gas density, independent of the camera angle.
function turbulence(){
  const size=32
  const data=new Uint8Array(size**3*4)
  let seed=784
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const texture=new T.Data3DTexture(data,size,size,size)
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

const vertexShader=`
  varying vec3 entry;
  varying vec3 eye;
  void main(){
    entry=position;
    eye=inverse(modelViewMatrix)[3].xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

// Integrate light along the ray through a short volume behind the outlet.
// Noise travels away from the pipe. Mixing with air breaks up the cool
// outer flame first, leaving a short cyan-white core and blue wisps.
const fragmentShader=`
  varying vec3 entry;
  varying vec3 eye;
  uniform sampler3D noiseField;
  uniform float time, phase, power, velocity, wave;
  uniform vec2 radius;
  void main(){
    vec3 ray=normalize(entry-eye);
    vec3 face=mix(vec3(-0.32,-0.32,-1.8),vec3(0.32,0.32,0.),greaterThanEqual(ray,vec3(0.)));
    vec3 exitDist=abs(face-entry)/max(abs(ray),vec3(0.000001));
    float stepSize=min(exitDist.x,min(exitDist.y,exitDist.z))/24.;
    float t=time+phase;
    float pulse=0.91+0.065*sin(t*27.)+0.045*sin(t*43.+sin(11.*t));
    float reach=(1.25+0.40*velocity)*pulse*(0.20+0.80*power);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584))));
    vec3 p=entry+ray*stepSize*jitter;
    vec3 energy=vec3(0.);
    float flow=mod(time*5.8,32.);
    for(int i=0;i<24;i++){
      float z=-p.z;
      float u=z/reach;
      if(u>=0. && u<1.12 && dot(p.xy,p.xy)<0.094){
        vec3 q=vec3(p.xy*17.,(z-flow)*4.)+phase;
        vec3 swirl=texture(noiseField,q/32.).xyz-0.5;
        vec3 fine=texture(noiseField,(q*2.5+swirl*1.6)/32.).xyz-0.5;
        vec2 centre=vec2(0.,0.048*u*u)+(swirl.xy+0.42*fine.xy)*(0.012+0.14*u);
        float shock=cos(z*32.-1.3*sin(t*14.))*(1.-smoothstep(0.,0.53,u));
        vec2 width=mix(radius,vec2(0.063),smoothstep(0.,0.60,u))
                  +0.042*sin(3.14*min(u,1.))+0.005*shock;
        float r=length((p.xy-centre)/width);
        float eddy=(swirl.z+0.62*fine.z)*smoothstep(0.,0.36,u);
        float heat=1.-u+0.80*eddy;
        float edge=r+0.57*u-0.76*eddy;
        float plume=1.-smoothstep(0.38,1.04,edge);
        float fringe=1.-smoothstep(0.8,1.48,edge);
        float gas=(0.82*plume+0.18*fringe)*smoothstep(0.05,0.58,heat);
        float core=(1.-smoothstep(0.0,0.72,r))*(1.-smoothstep(0.04,0.54,u));
        energy+=vec3(0.006,0.125,1.)*gas*(0.72+0.28*shock)
               +vec3(0.22,0.86,1.)*core*(1.1+0.5*shock)
               +vec3(1.55,1.24,1.)*core*core;
      }
      p+=ray*stepSize;
    }
    energy=mix(energy,vec3(energy.r+.62*energy.b,.075*energy.b+.33*energy.g,energy.b*1.4),wave);
    energy*=stepSize*power*12.;
    float opacity=1.-exp(-energy.b*1.5);
    if(opacity<0.004)discard;
    gl_FragColor=vec4((1.-exp(-energy))/opacity,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function exhaustFlames(scene:T.Scene,glow:T.Texture,illuminate=true){
  const jets=new T.Group()
  jets.name=illuminate?'Nitro jets':'Rival nitro jets'
  const box=new T.BoxGeometry(0.64,0.64,1.8).translate(0,0,-0.9)
  const wave={value:0},noiseField={value:turbulence()},time={value:0},power={value:0},velocity={value:0}
  const slots=Array.from({length:4},(_,i)=>{
    const radius={value:new T.Vector2()}
    const flame=new T.Mesh(box,new T.ShaderMaterial({
      uniforms:{noiseField,time,power,velocity,wave,radius,phase:{value:1.723*i}},
      vertexShader,fragmentShader,transparent:true,depthWrite:false
    }))
    flame.name='Exhaust flame'
    const halo=new T.Sprite(new T.SpriteMaterial({
      map:glow,color:0x208aff,transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }))
    halo.position.z=-0.09
    flame.add(halo)
    jets.add(flame)
    return {flame,radius,halo}
  })
  jets.traverse(part=>part.layers.enable(reflectionLayer))
  jets.visible=false
  scene.add(jets)

  // Keep the same light count between frames so ignition never needs a
  // new set of shaders for the car, road or surroundings.
  const lights=(illuminate?[0,1]:[]).map(()=>{
    const light=new T.PointLight(0x198aff,0,1.45)
    light.layers.enable(reflectionLayer)
    scene.add(light)
    return light
  })
  const sources=[new T.Vector3(),new T.Vector3()]
  function reset(id:string){
    const pipes=outlets[id]
    jets.visible=false
    for(const [i,{flame,radius,halo}] of slots.entries()){
      flame.visible=i<pipes.length
      if(!flame.visible)continue
      const [x,y,z,rx,ry]=pipes[i]
      flame.position.set(x,y,z)
      radius.value.set(rx,ry)
      halo.scale.set(0.34+rx*4,0.34+ry*4,1)
    }
    for(const [i,light] of lights.entries()){
      light.intensity=0
      const centre=sources[i].set(0,0,0)
      for(let j=i;j<pipes.length;j+=2)centre.add(slots[j].flame.position)
      centre.divideScalar(Math.max(1,Math.ceil((pipes.length-i)/2)))
      centre.z-=0.20
    }
  }
  function draw(rig:T.Group,clock:number,speed:number,amount:number,rear:boolean,shock=false){
    jets.visible=amount>0.005 && !rear
    jets.position.copy(rig.position)
    jets.quaternion.copy(rig.quaternion)
    time.value=clock
    power.value=amount
    velocity.value=Math.min(1,speed/85)
    wave.value=shock?1:0
    for(const {flame,halo} of slots){
      flame.scale.set(1,1,shock?1.55:1)
      halo.material.color.setHex(shock?0xce43ff:0x208aff)
      halo.material.opacity=(shock?.96:.65)*amount
    }
    for(const [i,light] of lights.entries()){
      light.position.copy(sources[i]).applyQuaternion(rig.quaternion).add(rig.position)
      light.color.setHex(shock?0xb440ff:0x198aff)
      light.intensity=slots[i].flame.visible?amount*(shock?2.7:1)*(0.64+0.09*Math.sin(clock*42+i)):0
    }
  }
  return {reset,draw,hide(){jets.visible=false}}
}
