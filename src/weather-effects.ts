import * as T from 'three'
import {presets,type Conditions,type Graphics} from './graphics.ts'
import type {Track} from './tracks.ts'
import {random} from './nyc/kit.ts'

// Pre-seeded world cells wrap around the eye. Reconstruct the previous end
// of each raindrop from camera travel, keeping streaks stable through turns.
export function weatherEffects(scene:T.Scene,map:Track){
  const rand=random(487),snow=map==='alpine',sand=map==='desert',ash=map==='caldera'
  const rain=!snow && !sand && !ash
  const amount=rain?4200:snow?2000:860
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3])
  const seeds=new Float32Array(amount*4)
  for(let i=0;i<seeds.length;i++)seeds[i]=rand()
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
  const clock={value:0},force={value:0},movement={value:new T.Vector3()},night={value:0}
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    defines:{PRECIP:rain?0:snow?1:sand?2:3},
    uniforms:{clock,force,movement,night},
    vertexShader:`
      attribute vec4 seed;
      uniform vec3 movement;
      uniform float force,clock;
      varying float fade;
      varying vec2 coord;
      void main(){
        vec3 wind=vec3(1.6+seed.w*3.,-17.-8.*seed.w,1.);
        float radius=.011;
        #if PRECIP==1
          wind=vec3(3.+seed.w*4.,-2.7-seed.w*2.,1.);
          radius=.023;
        #elif PRECIP==2
          wind=vec3(14.+seed.w*6.,-.29,1.);
          radius=.24+seed.w*.35;
        #elif PRECIP==3
          wind=vec3(4.+seed.w*2.,.27+seed.w*2.,1.);
          radius=.022+seed.w*.031;
        #endif
        vec3 local=mod(seed.xyz*48.+wind*clock-cameraPosition+24.,48.)-24.;
        float dist=length(local);
        fade=force*smoothstep(1.,4.,dist)*(1.-smoothstep(14.,24.,dist))*(.37+.63*seed.w);
        coord=vec2(position.x,position.y*2.-1.);
        vec3 pt=mat3(viewMatrix)*local;
        #if PRECIP==0
          vec3 tail=mat3(viewMatrix)*(movement-wind)*.017;
          vec2 side=normalize(vec2(tail.y,-tail.x)+vec2(.0001));
          pt+=tail*position.y;
          pt.xy+=side*position.x*max(radius,dist*.00148);
        #else
          pt.xy+=coord*radius;
          pt.x+=.52*sin(seed.x*26.+clock*1.2);
        #endif
        gl_Position=projectionMatrix*vec4(pt,1.);
      }`,
    fragmentShader:`
      varying float fade;
      varying vec2 coord;
      uniform float night;
      void main(){
        float opacity=fade*(1.-smoothstep(.05,1.,dot(coord,coord)));
        vec3 tint=vec3(.68,.85,1.);
        #if PRECIP==0
          opacity*=.69;
        #elif PRECIP==1
          tint=vec3(.86,.94,1.);
        #elif PRECIP==2
          tint=vec3(.98,.53,.17);opacity*=.14;
        #elif PRECIP==3
          tint=vec3(2.8,.52,.09);opacity*=.91;
        #endif
        gl_FragColor=vec4(tint*(1.-night*.35),opacity);
        #include <colorspace_fragment>
      }`
  })
  mat.forceSinglePass=true
  const air=new T.Mesh(geometry,mat)
  air.name=rain?'Wind-driven rain':snow?'Blowing snow':sand?'Sirocco dust':'Volcanic ash'
  air.frustumCulled=air.visible=false
  air.renderOrder=5
  scene.add(air)

  // Fixed pool for both rear tyres of nearby racers. The plume is left
  // behind in world space, with a short ballistic rise and wind drag.
  const length=620
  const points=new T.BufferGeometry()
  const coords=new T.BufferAttribute(new Float32Array(length*3),3).setUsage(T.DynamicDrawUsage)
  const life=new T.BufferAttribute(new Float32Array(length),1).setUsage(T.DynamicDrawUsage)
  points.setAttribute('position',coords)
  points.setAttribute('life',life)
  const spray=new T.Points(points,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{night,tint:{value:new T.Color(sand?0xeeb476:ash?0xa69794:0xd6ebff)}},
    vertexShader:`
      attribute float life;
      varying float alpha;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        alpha=life*smoothstep(1.75,4.8,-p.z);
        gl_PointSize=clamp((92.+295.*(1.-life))/max(1.,-p.z),2.,80.);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float night;
      varying float alpha;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(tint*(1.-night*.76),.115*alpha*(1.-smoothstep(.09,1.,r)));
        #include <colorspace_fragment>
      }`
  }))
  spray.name='Tyre spray'
  spray.frustumCulled=spray.visible=false
  scene.add(spray)
  const velocity=Array.from({length},()=>new T.Vector3())
  const last=new T.Vector3(),p=new T.Vector3(),travel=new T.Vector3()
  let cursor=0,started=false,bank=0
  function reset(){
    started=false
    bank=cursor=0
    movement.value.setScalar(0)
    life.array.fill(0)
    spray.visible=air.visible=false
  }
  function draw(env:Conditions,quality:Graphics['quality'],cars:T.Group[],speed:number,airborne:boolean,dt:number,time:number){
    const scale=presets[quality].particles,player=cars[0]
    night.value=env.night
    clock.value=time
    force.value=env.storm
    geometry.instanceCount=Math.floor(amount*scale*(.28+.72*env.storm))
    air.visible=env.storm>.01
    travel.setScalar(0)
    if(dt>0 && started){
      travel.subVectors(player.position,last).divideScalar(dt).clampLength(0,104)
      movement.value.lerp(travel,1-Math.exp(-18*dt))
    }
    last.copy(player.position)
    started=true
    if(dt<=0)return
    const cloud=rain?env.wet:Math.max(.12*env.open,env.storm)
    bank+=dt*scale*cloud*Math.min(1,Math.max(0,(speed-7)/30))*155
    const n=Math.min(10,Math.floor(bank))
    bank-=Math.floor(bank)
    if(n)for(const car of cars){
      if(car===player && airborne || car.position.distanceToSquared(last)>52**2 ||
        Math.abs(car.position.y-last.y)>3 || Math.abs(car.rotation.z)>.4)continue
      for(let j=0;j<n;j++)for(const side of [-1,1]){
        const i=cursor++%length
        p.set(side*(.77+rand()*.15),.09,-1.48-rand()*.72).applyQuaternion(car.quaternion).add(car.position)
        p.addScaledVector(travel,-dt*(j+rand())/n)
        coords.setXYZ(i,p.x,p.y,p.z)
        velocity[i].set(side*(1+rand()*2),.85+rand()*2.85,-rand()*3).applyQuaternion(car.quaternion)
        life.setX(i,1)
      }
    }
    if(!n && !spray.visible)return
    let active=false
    for(let i=0;i<length;i++){
      if(life.getX(i)<=0)continue
      p.fromBufferAttribute(coords,i).addScaledVector(velocity[i],dt)
      velocity[i].y-=dt*3.7
      coords.setXYZ(i,p.x,p.y,p.z)
      life.setX(i,Math.max(0,life.getX(i)-dt*2.4))
      active=true
    }
    coords.needsUpdate=life.needsUpdate=true
    spray.visible=active
  }
  return {draw,reset}
}
