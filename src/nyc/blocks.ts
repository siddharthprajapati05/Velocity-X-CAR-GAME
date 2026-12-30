import * as T from 'three'
import { ball, box, cone, drum, lit, metal, pi, plane, pos, random, solid, type District, type Sign } from './kit.ts'
import { crossing, underground, waterfront } from './streets.ts'
import { forkAt, manhattan } from './route.ts'

export function architecture(facades:T.Texture,shops:T.Texture,ads:T.Texture,tree:T.Texture,retail:T.Texture,clock:{value:number}){
  // Derive storeys from the instance dimensions. The gradient of the unwrapped
  // UV keeps the mip level stable across tile boundaries at oblique angles.
  const cityNight={value:0}
  const skins=Array.from({length:4},(_,i)=>{
    const glass=i>=2
    const mat=new T.MeshStandardMaterial({map:facades,roughness:glass?.205:.79,metalness:glass?.42:.02})
    mat.name=['Brownstone','Limestone','Curtain wall','Bronze glass'][i]
    mat.customProgramCacheKey=()=>mat.name
    mat.onBeforeCompile=s=>{
      s.uniforms.cityNight=cityNight
      s.fragmentShader='uniform float cityNight;\n'+s.fragmentShader
      s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec2 extent=vec2(length(instanceMatrix[abs(normal.x)>.5?2:0].xyz),length(instanceMatrix[1].xyz));
        vMapUv*=max(vec2(1.),floor(extent/vec2(16.,${glass?'18.5':'14.5'})+.5));
      `)
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        vec2 tile=vMapUv*.492;
        vec2 atlas=vec2(${i%2?'.504':'.004'},${glass?'.004':'.504'})+fract(vMapUv)*.492;
        vec3 pane=textureGrad(map,atlas,dFdx(tile),dFdy(tile)).rgb;
        float floorTint=.86+.14*fract(sin(dot(floor(vMapUv*vec2(6.,5.)),vec2(5.1,7.3)))*1743.1);
        diffuseColor.rgb*=pane*floorTint;
        vec2 bay=abs(fract(vMapUv*vec2(6.,5.))-.5);
        float bulb=smoothstep(.931,.987,floorTint)*(1.-smoothstep(.28,.34,bay.x))*(1.-smoothstep(.21,.31,bay.y));
        vec3 glow=mix(vec3(.46,.74,1.),vec3(1.,.59,.22),step(.961,floorTint));
        totalEmissiveRadiance+=pane*.13+cityNight*bulb*glow*(.19+.45*pane);
      `)
    }
    return mat
  })
  // The racing advert has its own slanted masthead on the rotating screens.
  const masthead=document.createElement('canvas')
  masthead.width=512
  masthead.height=128
  const ctx=masthead.getContext('2d')!
  ctx.fillStyle='#c10818'
  ctx.fillRect(0,0,512,128)
  ctx.fillStyle='#fff'
  ctx.font='italic 900 86px Arial, sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText('ZERO GRAVITY',256,68,456)
  const title=new T.CanvasTexture(masthead)
  title.colorSpace=T.SRGBColorSpace
  const displays=new T.MeshBasicMaterial({map:ads})
  displays.addEventListener('dispose',()=>title.dispose())
  displays.name='Digital billboards'
  displays.onBeforeCompile=s=>{
    s.uniforms.cityTime=clock
    s.uniforms.racingTitle={value:title}
    const v='varying float phase;\n'
    s.vertexShader=v+s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      phase=dot(instanceMatrix[3].xyz,vec3(.079,.371,.023));
    `)
    s.fragmentShader=v+'uniform float cityTime; uniform sampler2D racingTitle;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      float frame=cityTime*.18+phase;
      vec2 adUV=.5+(vMapUv-.5)*(.975-.055*fract(frame));
      float id=mod(floor(frame)+step(.87+.13*vMapUv.y,fract(frame)),4.);
      vec2 cell=vec2(mod(id,2.),floor(id*.5));
      vec3 poster=texture2D(map,(cell+adUV)*.5).rgb;
      float band=adUV.y-.58-.20*adUV.x;
      if(id==2. && band>=0.){
        poster=texture2D(racingTitle,vec2(adUV.x,band/.23)).rgb;
      }
      diffuseColor.rgb*=poster*(1.22+.075*cos(cityTime*3.+vMapUv.y*160.));
    `)
  }
  const windows=[shops,retail].map(map=>new T.MeshBasicMaterial({map}))
  const shopFronts=Array.from({length:4},(_,i)=>{
    const g=plane.clone(),uv=g.getAttribute('uv')
    for(let k=0;k<4;k++)uv.setY(k,(3-i+.012+.976*uv.getY(k))/4)
    return g
  })
  const foliage=new T.MeshStandardMaterial({map:tree,alphaTest:.48,side:T.DoubleSide,roughness:.94})
  return {cityNight,skins,displays,shopFronts,windows,foliage}
}

const steel=0x303d43,cream=0xd1bda0
export function blocks(b:District,start:number,end:number,art:ReturnType<typeof architecture>,sign:Sign){
  const {put,lod,beam}=b
  const rand=random(391+start)
  const choose=(n:number)=>Math.floor(rand()*n)
  for(let m=start+10;m<end;m+=20){
    const times=m<320 || m>=7740
    const bend=manhattan.bends.find(t=>m>=t.start-10 && m<t.start+t.size+10)
    const intersection=Math.round((m-60)/120)*120+60
    const open=Math.abs(m-intersection)<12 && crossing(intersection)
    for(const s of [-1,1]){
      if(s===1 && waterfront(m))continue
      const inner=bend?.turn===s
      const w=inner?12:19.6,depth=inner?14:22
      const front=21+rand()*1.3
      const x=(front+depth/2)*s
      const yaw=-s*pi/2
      // Setbacks and secondary streets create views down the side blocks.
      if(m%60===10 && !inner){
        lod(760)
        const height=55+rand()*168
        const set=74+rand()*23
        put(m,s*set,height/2-1,36,height+2,32+rand()*18,0xc0c8d1,art.skins[1+choose(3)])
        put(m,s*set,height+6,23,12,18,0x75818b)
        if(height>173)put(m,s*set,height+27,.64,30,.64,steel)
      }
      if(open)continue
      const shop=(Math.floor(m/20)*3+(s>0?0:5)+choose(3))%8
      const kind=times?2+choose(2):m>3500 && m<4900?choose(2):choose(4)
      const height=kind===0?16+choose(5)*3.5:kind===1?30+choose(11)*4:47+choose(31)*4
      const color=[0xffe7cd,0xe8edfa,0xd9cbba,0xc8d5de,0xf5f6ed][choose(5)]
      lod(660)
      put(m,x,height/2+5,depth,height,w,color,art.skins[kind])
      put(m,x,2.46,depth,5.12,w,kind===1?cream:steel)
      if(m%400===110 && !inner){
        // Ribbed art-deco crowns above a stepped limestone silhouette.
        let floor=height+5
        for(let tier=0;tier<4;tier++){
          const width=17-tier*3.6,rise=18-tier*2
          put(m,x,floor+rise/2,width,rise,width,0xffefd3,art.skins[3])
          for(const edge of [-1,1])for(const corner of [-1,1])
            put(m+corner*width*.48,x+edge*width*.48,floor+rise/2,.82,rise+.5,.82,cream)
          put(m,x,floor+rise,width+.9,.67,width+.9,0xffc888,lit)
          floor+=rise
        }
        put(m,x,floor+6,5.7,12,5.7,cream,metal,cone)
        put(m,x,floor+19,.39,17,.39,steel)
        put(m,x,floor+27.5,.7,.8,.7,0xff4833,lit)
      }else if(height>67){
        const crown=9+choose(7)*4
        put(m,x,height+5+crown/2,depth*.78,crown,w*.76,color,art.skins[kind])
        put(m,x,height+crown+6,depth*.8,2,w*.8,steel)
        if(rand()<.36)put(m,x,height+crown+15,.28,18,.28,steel,metal,drum)
      }
      lod(320)
      put(m,x,height+5.24,depth+.75,.56,w+.45,kind<2?cream:steel)
      put(m,x,5.05,depth+.47,.32,w+.06,kind<2?cream:steel)
      if(kind===0 && m%400!==110 && rand()<.52){
        for(const j of [-1,1])for(const k of [-1,1])put(m+j*1.35,x+k*1.35,height+6.8,.22,3,.22,steel)
        put(m,x,height+10,4.3,4,4.3,0x774836,solid,drum)
        put(m,x,height+12.66,4.68,1.33,4.68,steel,metal,cone)
      }
      if(kind===1 || kind===3)for(const offset of [-.47,0,.47]){
        put(m+w*offset,(front-.16)*s,5+height/2,.45,height,.28,kind===1?cream:steel)
      }
      if(times || (rand()<.1 && !inner)){
        const size=times?12+rand()*4:9
        const count=times&&m%40===10?2:1
        for(let j=0;j<count;j++){
          const y=6+(j+.5)*(size+.8)
          const tilt=yaw-s*.24
          put(m,s*(front-2.3),y,.65,size+.66,size+.6,0x191f25,solid,box,-s*.24)
          put(m-.1,s*(front-2.68),y,size,size,1,0xffffff,art.displays,plane,tilt)
          for(const k of [-1,1])put(m+size*k*.36,s*(front-1.12),y,2.55,.3,.3,steel)
        }
      }
      if(underground(m))continue
      lod(182)
      put(m,(front-.05)*s,2.55,w-.45,4.68,1,0xffffff,art.windows[shop>>2],art.shopFronts[shop%4],yaw)
      if(Math.abs(m-intersection)<32 && crossing(intersection)){
        const edge=Math.sign(intersection-m)
        put(m+edge*(w/2+.04),x,2.55,depth-.3,4.68,1,0xffffff,art.windows[shop>>2],art.shopFronts[shop%4],edge>0?0:pi)
      }
      if(shop===0 || shop===2){
        const canopy=shop===0?0x26292b:0x701913
        put(m,(front-1.4)*s,3.59,3.1,.27,w*.69,canopy)
        put(m,(front-2.97)*s,3.57,.1,.12,w*.69,0xffc975,lit)
        for(const k of [-1,1])put(m+k*w*.31,(front-2.65)*s,1.85,.12,3.42,.12,0xb89655,metal,drum)
      }
      if((shop===1 || shop===5) && !inner){
        for(const j of [-5,0,5]){
          const cx=18.45*s
          put(m+j,cx,.58,.09,.86,.09,steel,metal,drum)
          put(m+j,cx,1.03,1.27,.09,1.27,0x905e3d,solid,drum)
          for(const k of [-1,1]){
            put(m+j+k,cx,.39,.29,.46,.33,steel,metal,drum)
            put(m+j+k,cx,.63,.48,.06,.54,0x936744)
            put(m+j+k*1.23,cx,.87,.47,.56,.07,steel)
          }
          put(m+j,cx,1.79,.06,1.5,.06,steel)
          put(m+j,cx,2.59,2.74,.55,2.74,0x1e574a,solid,cone)
        }
      }
      if(!times && m%60===30 && !inner){
        const h=6.4+rand()*3.1
        lod(265)
        for(let j=0;j<3;j++)put(m,14.3*s,h/2+.14,h*.67,h,1,0xffffff,art.foliage,plane,j*pi/3+.23)
        put(m,14.3*s,.19,1.32,.08,1.32,steel)
      }
      lod(155)
      if(m%80===30){
        const red=0xbf2921
        put(m-4,12.7*s,.56,.33,.81,.33,red,metal,drum)
        put(m-4,12.7*s,.98,.42,.25,.42,red,metal,ball)
        put(m-4,12.7*s,.72,.56,.17,.17,red)
      }
      if(m%160===10 && !inner && forkAt(m)===undefined){
        const green=0x154c43
        put(m,14*s,.183,2.2,.04,6,0x11161b)
        for(const k of [-1,1]){
          put(m,(14+k)*s,.75,.1,1.16,6,green)
          put(m-2.93,(14+k)*s,1.28,.13,2.27,.13,green)
          put(m-2.93,(14+k)*s,2.46,.44,.44,.44,0x6ff1a2,lit,ball)
        }
        sign(b,5,m-3,14*s,1.8,2.5,.52)
        for(let j=0;j<6;j++)put(m-2.78+j*.43,14*s,.21,1.93,.03,.24,0x767779-j*0x101010)
      }
      if(m%100===30 && !inner){
        const v=13.55*s
        put(m+5,v,.82,1.02,1.01,1.72,0x949a9e,metal)
        put(m+5,v,1.3,1.13,.14,1.85,0xffb71a)
        put(m+5,v,1.87,.07,1.21,.07,steel)
        put(m+5,v,2.39,2.24,.53,2.24,s>0?0xe49b15:0xb51c25,solid,cone)
        for(const j of [-.5,.5])put(m+5+j,v,.38,.44,.44,1.09,steel,solid,drum,0,0,pi/2)
        put(m+5,v+1*s,1.02,.45,1.67,.38,0x27364a,solid,drum)
        put(m+5,v+1*s,1.91,.22,.28,.23,0xb78361,solid,ball)
      }
    }
  }
  for(const m of [1290,3690,5070,6310,7370])if(m>=start && m<end){
    lod(500)
    const orange=0xe4982a
    for(const j of [-1,1]){
      put(m+1.3*j,-18,33,.39,66,.39,orange)
      put(m,-18+j,33,.39,66,.39,orange)
      for(let i=0;i<64;i+=4)beam(pos(m+j*1.3,-18,i),pos(m-1.3*j,-18,i+4),.15,.15,orange)
      put(m-11,-18,62+j*.8,.61,.36,54,orange)
    }
    put(m+12,-18,60.5,2,2,6,steel)
    put(m-28,-18,51,.08,20,.08,steel)
    put(m-28,-18,41,1,1,2,orange)
    for(let i=-7;i<8;i+=2)put(m+i,-12.45,.55,.43,.79,.43,0xf95511,solid,cone)
  }
}
