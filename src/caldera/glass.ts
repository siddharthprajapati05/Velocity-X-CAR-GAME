import * as T from 'three'
import type {Lap} from '../trial-route.ts'
import {random} from '../nyc/kit.ts'
import {gate} from './route.ts'

export function glassGate(scene:T.Scene){
  const pane=new T.Mesh(new T.PlaneGeometry(23.1,8.8),new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){
        vec2 p=v*vec2(23.,8.8);
        vec2 edge=abs(fract(v*vec2(6.,2.))-.5);
        float seam=smoothstep(.491,.498,max(edge.x,edge.y));
        float sheen=pow(.5+.5*cos(p.x*1.75+p.y*1.1),15.)*.35;
        float band=1.-smoothstep(.12,.15,abs(p.y-1.55));
        vec3 c=mix(vec3(.045,.34,.51),vec3(.7,.99,1.),seam+sheen);
        c=mix(c,vec3(.72,.98,1.),band*step(.5,fract(p.x*.9-p.y)));
        gl_FragColor=vec4(c,.39+.32*v.y+seam*.32+band*.3+sheen);
        #include <colorspace_fragment>
      }`
  }))
  pane.position.set(0,4.4,gate)
  pane.name='Glass gate'
  scene.add(pane)
  const rand=random(731)
  const triangle=new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-.5,-.4,0,.5,-.4,0,.2,.8,0],3))
  triangle.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,metalness:.46,roughness:.13,
    transparent:true,depthWrite:false,emissive:0x325269})
  const shards=new T.InstancedMesh(triangle,mat,440)
  shards.name='Glass fragments'
  shards.frustumCulled=false
  shards.position.z=gate
  scene.add(shards)
  const chips=Array.from({length:shards.count},(_,i)=>{
    shards.setColorAt(i,new T.Color(i%3?0xbcf6ff:0xffffff))
    return {x:rand()*22.8-11.4,y:rand()*8.7,spin:rand()*32-16,tilt:rand()*16-8,
      burst:rand()*11,vy:rand()*14-3,carry:.35+rand()*.84,size:.08+rand()**2*.92}
  })
  const body=new T.Object3D()
  const flash=new T.PointLight(0xb4f6ff,0,17)
  scene.add(flash)
  return (state:NonNullable<Lap['glass']>)=>{
    const t=state.age
    pane.visible=t<0
    shards.visible=t>=0 && t<1.6
    flash.intensity=shards.visible?230*Math.exp(-17*t):0
    if(!shards.visible)return
    flash.position.set(state.side,2,gate+state.speed*t)
    mat.opacity=Math.min(.92,(1.6-t)*1.4)
    chips.forEach(({x,y,spin,tilt,burst,vy,carry,size},i)=>{
      const dx=x-state.side
      const forward=state.speed*carry*Math.exp(-Math.abs(dx)*.07)
      body.position.set(x+Math.sign(dx)*burst*t,y+vy*t-9.8*t*t,forward*t+burst*t)
      body.rotation.set(spin*t,tilt*t,tilt+spin*t)
      body.scale.set(size,size*(.6+burst*.08),1)
      body.updateMatrix()
      shards.setMatrixAt(i,body.matrix)
    })
    shards.instanceMatrix.needsUpdate=true
  }
}
