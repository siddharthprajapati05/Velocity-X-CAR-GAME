import * as T from 'three'
import {random} from '../nyc/kit.ts'

const noiseGLSL=`
  uniform sampler2D grain;
  uniform float time;
  float n(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
  float fb(vec2 p){
    return .53*n(p)+.27*n(p*2.13)+.135*n(p*4.37)+.065*n(p*9.2);
  }
  vec3 melt(float h){
    return mix(vec3(.015,.007,.014),vec3(.38,.018,.003),smoothstep(.05,.37,h))
      +vec3(1.,.19,.006)*smoothstep(.34,.68,h)
      +vec3(.35,.71,.17)*smoothstep(.66,1.,h);
  }
`

// All hot surfaces share the same scrolling noise field and simulation clock.
export function eruption(scene:T.Scene,rock:T.Texture,magma:T.Texture,horizon:T.Texture){
  const rand=random(1792)
  const grain=new T.DataTexture(Uint8Array.from({length:256*256},()=>rand()*256),256,256,T.RedFormat)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.minFilter=grain.magFilter=T.LinearFilter
  grain.needsUpdate=true
  const time={value:0}
  function material(fragment:string){
    return new T.ShaderMaterial({
      uniforms:{grain:{value:grain},stone:{value:rock},magma:{value:magma},horizon:{value:horizon},time},
      side:T.DoubleSide,
      vertexShader:`varying vec3 w,axis;varying vec2 v;
        void main(){
          v=uv;axis=normal;w=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader:noiseGLSL+`
        varying vec3 w,axis;varying vec2 v;
        uniform sampler2D stone,magma,horizon;
        void main(){
          float range=length(cameraPosition-w);
          ${fragment}
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`
    })
  }
  const sky=new T.Mesh(new T.SphereGeometry(1030,40,22),material(`
    vec3 d=normalize(w-cameraPosition);
    float yaw=atan(d.x,d.z)/3.14159265;
    vec2 st=vec2(.68+yaw,.057+asin(clamp(d.y,-1.,1.))*1.28);
    vec3 col=texture2D(horizon,st).rgb;
    col=mix(col,vec3(.012,.019,.055),smoothstep(.64,1.,d.y));
    col+=vec3(.37,.065,.014)*exp(-abs(d.y)*19.);
  `))
  sky.name='Ash sky'
  sky.material.depthWrite=false
  sky.renderOrder=-10
  scene.add(sky)
  const lava=new T.Mesh(new T.PlaneGeometry(6000,6000),material(`
    vec2 p=w.xz*.024;
    float flow=time*.075;
    vec2 eddy=vec2(fb(p*4.+flow),fb(p*6.-flow));
    vec3 plates=texture2D(magma,p+eddy*.18).rgb;
    vec3 current=texture2D(magma,vec2(p.x-p.y,p.x+p.y)*.46-eddy*.32+flow*.14).rgb;
    float heat=fb(p*.92+flow*.22);
    vec3 col=mix(plates,current,smoothstep(.34,.66,heat));
    col+=vec3(.19,.019,.001)*pow(heat+.21,3.)+current.g*vec3(.37,.13,.012);
    col=mix(col,vec3(.48,.075,.035),smoothstep(85.,600.,range));
  `))
  lava.name='Molten lake'
  lava.rotation.x=-Math.PI/2
  lava.position.set(-700,-5,0)
  scene.add(lava)
  const basalt=material(`
    vec2 p=v*vec2(64.,19.);
    float ridge=fb(p*vec2(.68,.23));
    vec3 crag=texture2D(stone,p*vec2(.53,.83)).rgb;
    float side=max(0.,dot(normalize(axis),normalize(vec3(-.8,.45,.5))));
    vec3 col=crag*(.18+.65*side)*(.27+ridge)*vec3(.83,.76,.91);
    float channel=fb(p*vec2(.57,.095)+ridge*.7+fb(p*1.58)*.27);
    float distanceToFlow=abs(channel-.52);
    float core=1.-smoothstep(.002,.018,distanceToFlow);
    float banks=exp(-distanceToFlow*31.);
    float stream=smoothstep(.32,.65,fb(vec2(v.x*23.,v.y*1.8)));
    float surge=texture2D(magma,p*.59+vec2(0.,time*.13)).g;
    float rim=smoothstep(.84,1.,v.y+ridge*.051);
    col+=vec3(1.,.106,.006)*(banks*.62*stream+rim*.55);
    col+=vec3(1.6,.36,.023)*core*stream*(.65+surge*2.);
    col+=vec3(.43,.038,.003)*exp(-max(w.y,0.)*.086)*(.37+ridge);
    col=mix(col,vec3(.26,.065,.054),smoothstep(80.,1120.,range)*.73);
  `)
  // Angular ridges continue down the entire cone. Jitter the individual
  // rings as well, leaving a depressed crater and a broken, glowing rim.
  function mountain(x:number,z:number,radius:number,height:number){
    const xyz:number[]=[],uv:number[]=[],idx:number[]=[]
    const cols=144,rows=46
    const ridges=Array.from({length:cols},()=>rand()*.095)
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const k=j*(cols+1)+i,t=j/rows,a=i*2*Math.PI/cols
      const ridge=ridges[i%cols]+.06*Math.sin(7*a)+.043*Math.cos(19*a)
      const radiusAt=radius*(.115+.88*(1-t)**1.52)*(1+ridge+.028*rand())
      xyz.push(Math.cos(a)*radiusAt,-9+t*height+height*(.04*Math.sin(5*a)*t+.016*rand()),Math.sin(a)*radiusAt)
      uv.push(i/cols,t)
      if(i<cols && j<rows)idx.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const cone=new T.Mesh(geo,basalt)
    cone.position.set(x,0,z)
    cone.name='Active volcano'
    scene.add(cone)
    return new T.Vector3(x,height-10,z)
  }
  const vents=[
    mountain(-194,646,172,119),mountain(365,1090,293,181),
    mountain(-1140,1900,362,246),mountain(-890,465,317,198),
    mountain(-2130,7,244,148),mountain(-1490,-936,302,212),
    mountain(-1990,-1910,332,177),mountain(-515,-1880,325,237),
    mountain(590,-1855,284,175),mountain(785,-693,310,201),
    mountain(280,262,210,136)
  ]
  const origins:number[]=[],motion:number[]=[],plumes:number[]=[]
  for(const v of vents){
    for(let i=0;i<550;i++){
      origins.push(v.x,v.y,v.z)
      const a=rand()*6.28,r=rand()**2*91
      motion.push(Math.cos(a)*r,Math.sin(a)*r,13+rand()**2*94,rand())
    }
    for(let i=0;i<10;i++)plumes.push(v.x+i*10,v.y+i*16+7,v.z,i)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(origins,3))
  geo.setAttribute('burst',new T.Float32BufferAttribute(motion,4))
  const sparks=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec4 burst;uniform float time;varying float glow;
      void main(){
        float t=fract(time/(2.5+burst.z*.027)+burst.w);
        float surge=.68+.32*sin(time*.92+position.x);
        vec3 p=position+vec3(burst.x*t,burst.z*surge*4.*t*(1.-t)-39.*t*t,burst.y*t);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(1970./max(1.,-eye.z),1.,22.);
        glow=(1.-t*.7)*(1.-smoothstep(600.,1040.,-eye.z));
      }`,
    fragmentShader:`varying float glow;
      void main(){
        float r=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.33+.55*r*r,.12,r*glow);
      }`
  }))
  sparks.name='Eruption spray'
  sparks.frustumCulled=false
  sparks.renderOrder=4
  scene.add(sparks)

  function billboards(data:number[],smoke:boolean){
    const planes=new T.InstancedBufferGeometry()
    const quad=new T.PlaneGeometry()
    planes.setIndex(quad.index)
    planes.setAttribute('position',quad.attributes.position)
    planes.setAttribute('uv',quad.attributes.uv)
    planes.setAttribute('anchor',new T.InstancedBufferAttribute(new Float32Array(data),4))
    planes.instanceCount=data.length/4
    const mesh=new T.Mesh(planes,new T.ShaderMaterial({
      uniforms:{grain:{value:grain},time},transparent:true,depthWrite:false,
      blending:smoke?T.NormalBlending:T.AdditiveBlending,
      vertexShader:`attribute vec4 anchor;uniform float time;varying vec2 v;varying float seed,fade;
        void main(){
          v=uv;seed=anchor.x*.36+anchor.z*.9;
          vec4 eye=viewMatrix*vec4(anchor.xyz,1.);
          ${smoke?`
            eye.xy+=position.xy*(98.+anchor.w*17.);
            eye.x+=anchor.w*1.7*sin(time*.47+seed);
            fade=(1.-anchor.w*.08)*(1.-smoothstep(690.,1080.,-eye.z));
          `:`
            eye.xy+=vec2(position.x*.82,uv.y-.08)*anchor.w;
            fade=1.-smoothstep(165.,410.,-eye.z);
          `}
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:noiseGLSL+`varying vec2 v;varying float seed,fade;
        void main(){
          vec2 p=v-.5;
          ${smoke?`
            vec2 wind=vec2(.09,.29)*time;
            float mist=fb(v*7.+seed-wind);
            mist=.72*mist+.28*fb(v*23.+seed-wind*2.3+mist);
            float opacity=1.-smoothstep(.11,.49,length(p)+.66*(.52-mist));
            opacity*=fade*(1.-smoothstep(.39,.5,length(p)));
            vec3 col=mix(vec3(.034,.021,.037),vec3(.66,.079,.009),pow(fade,7.)*.74);
            gl_FragColor=vec4(col*(.26+mist*1.24),opacity*.94);
          `:`
            float a=fb(v*vec2(7.,4.)-vec2(seed,time*3.8));
            float x=p.x+.155*v.y*sin(v.y*6.-time*5.+seed)+.22*(a-.5);
            float h=(1.-v.y)*1.45-abs(x)*2.65+(a-.55)*1.43;
            float alpha=smoothstep(.015,.67,h)*(1.-smoothstep(.25,.5,abs(p.x)));
            alpha*=smoothstep(0.,.14,v.y)*(1.-smoothstep(.85,1.,v.y));
            gl_FragColor=vec4(melt(h*.78),alpha*fade*.74);
          `}
          #include <colorspace_fragment>
        }`
    }))
    mesh.name=smoke?'Crater smoke':'Road fire'
    mesh.renderOrder=smoke?2:3
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  billboards(plumes,true)
  function flames(data:number[]){
    billboards(data,false)
    // Three flames per fire. Lift a handful of embers from each cluster
    // in world space so they move past the camera as the car drives by.
    const starts:number[]=[],drift:number[]=[]
    for(let i=0;i<data.length;i+=12)for(let j=0;j<9;j++){
      starts.push(data[i]+rand()-.5,data[i+1],data[i+2]+rand()*2)
      drift.push(rand(),rand()*2-1,data[i+3]*(.6+rand()*.9))
    }
    const particles=new T.BufferGeometry()
    particles.setAttribute('position',new T.Float32BufferAttribute(starts,3))
    particles.setAttribute('drift',new T.Float32BufferAttribute(drift,3))
    const cinders=new T.Points(particles,new T.ShaderMaterial({
      uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute vec3 drift;uniform float time;varying float intensity;
        void main(){
          float age=fract(time*(.68+.22*drift.y)+drift.x);
          vec3 p=position+vec3((drift.y*3.+1.3)*age,drift.z*age,age*age*3.);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          float d=-eye.z;
          gl_PointSize=clamp(62./max(1.,d),1.,5.);
          intensity=sin(age*3.14159)*(1.-smoothstep(48.,100.,d));
        }`,
      fragmentShader:`varying float intensity;
        void main(){
          float glow=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(1.,.45,.095,glow*intensity);
        }`
    }))
    cinders.name='Windblown embers'
    cinders.renderOrder=4
    scene.add(cinders)
  }
  return {time,sky,flames}
}
