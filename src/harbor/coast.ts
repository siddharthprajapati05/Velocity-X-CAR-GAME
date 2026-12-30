import * as T from 'three'
import { district, pi, plane, random } from '../nyc/kit.ts'
import { skyNoise } from '../sky-noise.ts'
import { family } from './beach.ts'
import { ships } from './ships.ts'
import { harbor } from './route.ts'

// Centre and radii in world metres, shared by the sand and the shallow water.
const islands=[
  new T.Vector4(-142,84,125,196),
  new T.Vector4(-398,-234,191,204),
  new T.Vector4(76,-356,127,107),
  new T.Vector4(-362,496,230,115)
]
const seaLevel=-3.5

function beaches(scene:T.Scene,sand:T.Texture,palm:T.Texture,spruce:T.Texture){
  const beach=new T.MeshLambertMaterial({map:sand,vertexColors:true})
  const trees=district(scene,harbor)
  const leaves=new T.MeshLambertMaterial({map:palm,alphaTest:.44,side:T.DoubleSide})
  leaves.name='Beach palms'
  // Use the sparse Alpine spruce silhouette with sunlit green tips on this coast.
  const pine=plane.clone()
  const uv=pine.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,.004+.492*uv.getX(i))
  const needles=new T.MeshBasicMaterial({map:spruce,alphaTest:.42,side:T.DoubleSide,alphaToCoverage:true})
  needles.name='Coastal spruce'
  needles.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float lightness=dot(diffuseColor.rgb,vec3(.25,.55,.20));
      vec3 tips=vec3(.105,.21,.056)*(.64+.87*lightness);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.82,1.26,.65),tips,smoothstep(.035,.22,lightness));`)
  }
  const rand=random(384)
  let group=0
  for(const {x,y:z,z:rx,w:rz} of islands){
    const positions:number[]=[],uv:number[]=[],colors:number[]=[],indices:number[]=[]
    const segments=192
    const rings=[0,.35,...Array.from({length:45},(_,i)=>.46+i*.01),.95,.98,1,1.03]
    function height(r:number,a:number){
      const dunes=(.5+.5*Math.sin(a*5+r*8))*(.5+.5*Math.cos(a*7-r*3))
      return seaLevel+Math.min(1,(1-r)*5)*(3.5+3*dunes*r)
    }
    function ground(px:number,pz:number){
      const dx=(px-x)/rx,dz=(pz-z)/rz
      return height(Math.hypot(dx,dz),Math.atan2(dz,dx))
    }
    // Leave the wet edge open. Group trees into small groves above the beach.
    const shade:T.Vector3[]=[]
    const clearings:T.Vector3[]=[]
    for(let i=0;i<12;i++){
      const a=i*pi/6
      const px=x+.795*rx*Math.cos(a),pz=z+.795*rz*Math.sin(a)
      if(harbor.projectOntoTrial(px,pz).distanceSquared>108**2)continue
      family(trees,px,pz,pi/2-a,group++,ground)
      clearings.push(new T.Vector3(px,0,pz))
      shade.push(new T.Vector3(px,pz,4))
    }
    for(let i=0;i<34;i++){
      const angle=rand()*2*pi,evergreen=i>=18
      for(let j=0;j<5;j++){
        const a=angle+rand()*.26,r=evergreen?.49+rand()*.33:.58+rand()*.25
        const h=evergreen?11+rand()*14:10+rand()*11,yaw=rand()*pi
        const base=new T.Vector3(x+rx*r*Math.cos(a),0,z+rz*r*Math.sin(a))
        if(clearings.some(p=>p.distanceToSquared(base)<(5+h*.24)**2))continue
        base.y=height(r,a)+h*(evergreen?.48:.43)
        shade.push(new T.Vector3(base.x+h*.42,base.z-h*.36,h*.54))
        const tint=rand()<.5?0xe6efc6:0xffffff
        for(let n=0;n<2;n++){
          const pose=new T.Matrix4().makeRotationY(yaw+n*pi/2)
          pose.scale(new T.Vector3(h*(evergreen?.61:.89),h,1)).setPosition(base)
          trees.add(evergreen?pine:plane,evergreen?needles:leaves,pose,tint)
        }
      }
    }

    for(const r of rings){
      for(let i=0;i<segments;i++){
        const a=i*2*pi/segments
        const px=x+rx*r*Math.cos(a),pz=z+rz*r*Math.sin(a)
        const j=positions.length/3,k=i===segments-1?j+1-segments:j+1
        positions.push(px,height(r,a),pz)
        uv.push(px/9,pz/9)
        const dry=1-.36*T.MathUtils.smoothstep(r,.96,1)
        // Bake soft shade under the palm crowns beyond the car's shadow camera.
        let light=dry
        for(const tree of shade){
          const d2=(tree.x-px)**2+(tree.y-pz)**2
          if(d2<tree.z**2)light=Math.min(light,.58+.42*d2/(tree.z**2))
        }
        colors.push(.91*light,1.2*light,1.65*light)
        if(r>0)indices.push(j-segments,k,j,k,j-segments,k-segments)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,beach)
    mesh.name='Sandy shoreline'
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  trees.finish()
}

export function coast(scene:T.Scene,sand:T.Texture,palm:T.Texture,spruce:T.Texture){
  beaches(scene,sand,palm,spruce)
  const updateShips=ships(scene,seaLevel)
  const clock={value:0}
  const sky=new T.Mesh(new T.SphereGeometry(1,44,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:skyNoise+`
      varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        float h=max(0.,dir.y);
        vec3 blue=mix(vec3(.55,.74,.83),vec3(.105,.36,.68),smoothstep(.0,.55,h));
        float mist=clouds(dir.xz*2.7/(h+.09));
        float cover=smoothstep(.51,.73,mist)*smoothstep(.03,.18,h);
        gl_FragColor=vec4(mix(blue,vec3(.93,.96,1.),cover*.87),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.name='Harbor sky'
  sky.frustumCulled=false
  sky.renderOrder=-10
  scene.add(sky)

  const sea=new T.Mesh(new T.PlaneGeometry(4200,4200),new T.ShaderMaterial({
    uniforms:{time:clock,islands:{value:islands}},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:skyNoise+`
      varying vec3 world;
      uniform float time;
      uniform vec4 islands[${islands.length}];
      void main(){
        vec2 p=world.xz;
        float dist=distance(world,cameraPosition);
        float shore=1000.;
        for(int i=0;i<${islands.length};i++){
          vec4 island=islands[i];
          float r=length((p-island.xy)/island.zw);
          shore=min(shore,(r-1.)*min(island.z,island.w));
        }
        float swell=noise2d(p*.09+vec2(time*.12,0.));
        float ripple=noise2d(p*vec2(.37,1.23)+swell-vec2(0.,time*.43));
        float depth=smoothstep(0.,55.,shore+8.*swell);
        vec3 sea=mix(vec3(.073,.45,.46),vec3(.016,.195,.295),depth);
        sea*=.88+.19*swell+.17*(ripple-.5)*(1.-smoothstep(30.,130.,dist));
        float wash=1.-smoothstep(.25,2.8,shore+.7*sin(time*1.5+p.x*.22)+swell);
        sea=mix(sea,vec3(.73,.87,.85),wash*(.35+.6*ripple));
        sea=mix(sea,vec3(.43,.65,.77),smoothstep(80.,1000.,dist));
        gl_FragColor=vec4(sea,1.);
        #include <colorspace_fragment>
      }`
  }))
  sea.name='Open ocean'
  sea.rotation.x=-pi/2
  sea.position.y=seaLevel
  scene.add(sea)
  return (dt:number)=>{
    clock.value+=dt
    updateShips(clock.value)
  }
}
