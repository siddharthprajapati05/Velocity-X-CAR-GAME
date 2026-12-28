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
export function eruption(scene:T.Scene,rock:T.Texture){
  const rand=random(1792)
  const grain=new T.DataTexture(Uint8Array.from({length:256*256},()=>rand()*256),256,256,T.RedFormat)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.minFilter=grain.magFilter=T.LinearFilter
  grain.needsUpdate=true
  const time={value:0}
  function material(fragment:string){
    return new T.ShaderMaterial({
      uniforms:{grain:{value:grain},stone:{value:rock},time},
      side:T.DoubleSide,
      vertexShader:`varying vec3 w,axis;varying vec2 v;
        void main(){
          v=uv;axis=normal;w=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader:noiseGLSL+`
        varying vec3 w,axis;varying vec2 v;
        uniform sampler2D stone;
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
    vec2 p=d.xz/(.26+abs(d.y))*1.9;
    float billow=fb(p+time*.025+fb(p*2.));
    float ember=exp(-max(0.,d.y)*6.);
    vec3 col=mix(vec3(.028,.018,.067),vec3(.84,.148,.054),ember);
    col=mix(col,vec3(.044,.028,.058),smoothstep(.25,.8,billow)*.95);
    col+=vec3(.88,.14,.025)*pow(max(0.,1.-abs(billow-.38)*4.),4.)*ember;
  `))
  sky.name='Ash sky'
  sky.material.depthWrite=false
  sky.renderOrder=-10
  scene.add(sky)
  const lava=new T.Mesh(new T.PlaneGeometry(6000,6000),material(`
    vec2 p=w.xz*.24;
    float flow=time*.11;
    float r=fb(p*.67+vec2(0.,flow));
    float f=fb(p+vec2(r*2.,flow)+fb(p*2.-flow)*.94);
    float vein=1.-smoothstep(0.,.105,abs(f-.51));
    float h=vein*.69+.34+.22*sin(17.*r+flow*4.)+.18*(n(p*7.)-.5);
    vec3 col=melt(h)+vec3(.14,.013,.004);
    col=mix(col,vec3(.52,.084,.036),smoothstep(160.,740.,range));
  `))
  lava.name='Molten lake'
  lava.rotation.x=-Math.PI/2
  lava.position.set(-700,-5,0)
  scene.add(lava)
  const basalt=material(`
    float a=v.x*38.;
    float z=v.y*15.;
    float river=abs(sin(a+1.8*fb(vec2(a*.5,z*.5))+.3*sin(z*3.+a)));
    float heat=(1.-smoothstep(.008,.21,river))*smoothstep(.2,.65,n(vec2(floor(a/3.),3.)))
      +smoothstep(.85,1.,v.y)*.69;
    float fire=heat*(.76+.52*fb(vec2(a*8.,z*4.+time*1.7)));
    vec3 col=texture2D(stone,v*vec2(35.,9.)).rgb*vec3(.21,.155,.19)
      *(.46+.46*max(0.,dot(axis,normalize(vec3(-1.,.55,.35)))));
    col+=melt(fire)+vec3(.52,.04,.003)*heat;
    col=mix(col,vec3(.31,.058,.05),smoothstep(220.,1150.,range)*.77);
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
            eye.xy+=position.xy*(106.+anchor.w*19.);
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
            float mist=fb(v*6.+seed-vec2(0.,time*.21));
            float opacity=(1.-smoothstep(.14,.51,length(p)+.46*(.52-mist)))*fade;
            vec3 col=mix(vec3(.05,.026,.047),vec3(1.,.116,.006),pow(fade,8.)*.81);
            gl_FragColor=vec4(col*(.41+mist),opacity*.9);
          `:`
            float a=fb(v*vec2(7.,4.)-vec2(seed,time*3.8));
            float x=p.x+.155*v.y*sin(v.y*6.-time*5.+seed)+.22*(a-.5);
            float h=(1.-v.y)*1.45-abs(x)*2.65+(a-.55)*1.43;
            float alpha=smoothstep(.015,.67,h)*(1.-smoothstep(.28,.5,abs(p.x)));
            gl_FragColor=vec4(melt(h*.84),alpha*fade);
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
  return {time,sky,flames:(data:number[])=>billboards(data,false)}
}
