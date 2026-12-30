import * as T from 'three'
import { tunnelCover } from './alpine-tunnel.ts'
import { BRIDGE_CENTER_X, BRIDGE_HALF_LENGTH, BRIDGE_Z, TUNNEL_START, TUNNEL_LENGTH } from './trial-route.ts'

export const reflectionLayer=1

export function reflectVehicle(car:T.Group) {
  car.traverse(part=>part.layers.enable(reflectionLayer))
}

// Reflect across y=0. Retaining a right-handed camera flips the vertical
// image axis, which is inverted again when sampling the road in screen space.
export function mirrorView(source:T.PerspectiveCamera,mirror:T.PerspectiveCamera) {
  mirror.copy(source)
  mirror.layers.set(reflectionLayer)
  mirror.position.y*=-1
  mirror.quaternion.x*=-1
  mirror.quaternion.z*=-1
  mirror.far=65
  mirror.updateProjectionMatrix()
}

export function winterPavement(map?:T.Texture) {
  const material=new T.MeshStandardMaterial({map:map??null,roughness:0.79})
  const mirror=new T.PerspectiveCamera()
  const target=new T.WebGLRenderTarget(640,360)
  const vehicles=Array.from({length:6},()=>new T.Vector4())
  const lamps=vehicles.map(()=>new T.Vector2())
  const count={value:0}
  const reflected={value:0}
  const clear=new T.Color()
  material.addEventListener('dispose',()=>target.dispose())
  function update(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,cars:T.Group[]) {
    count.value=cars.length
    for(const [i,rig] of cars.entries()){
      const {x,z}=rig.position
      lamps[i].set(rig.userData.headlights?1:0,rig.userData.braking?1:0)
      vehicles[i].set(x,z,Math.sin(rig.rotation.y),Math.cos(rig.rotation.y))
    }
    // Exclude the road itself and reuse the valley's shadow map.
    reflected.value=0
    if(camera.userData.lowGraphics || !cars.length || !map || camera.userData.driverIntro)return
    const {x,z}=camera.position
    if(tunnelCover(x,z)===1 || (Math.abs(z-BRIDGE_Z)<16 && Math.abs(x-BRIDGE_CENTER_X)<BRIDGE_HALF_LENGTH))return
    mirrorView(camera,mirror)
    const previous=renderer.getRenderTarget()
    const shadows=renderer.shadowMap.autoUpdate
    const alpha=renderer.getClearAlpha()
    renderer.getClearColor(clear)
    try {
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.setClearColor(0,0)
      renderer.render(scene,mirror)
      reflected.value=1
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearColor(clear,alpha)
      renderer.shadowMap.autoUpdate=shadows
    }
  }

  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      carImage:{value:target.texture}, hasImage:reflected,
      vehiclePose:{value:vehicles}, lampState:{value:lamps}, vehicleCount:count
    })
    const varyings='varying vec3 roadPos; varying vec4 roadClip;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      roadPos=(modelMatrix*vec4(transformed,1.0)).xyz;
      roadClip=gl_Position;
    `)
    shader.fragmentShader=varyings+`
      uniform sampler2D carImage;
      uniform float hasImage;
      uniform int vehicleCount;
      uniform vec4 vehiclePose[6];
      uniform vec2 lampState[6];
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      float pool=0.0, shelter=0.0, lamp=0.0;
      vec2 ripple=vec2(0.0);
      #ifdef USE_MAP
        vec2 st=vMapUv;
        float x=abs(st.x);
        float grain=texture2D(map,st/3.8).r;
        float patchTone=texture2D(map,st*vec2(0.22,0.033)).r;
        float worn=texture2D(map,st*vec2(0.8,0.013)).r;
        float path=abs(mod(st.x+2.25+0.21*sin(st.y*0.21),4.5)-2.25);
        float rubber=1.0-smoothstep(0.06,0.48,abs(path-0.86));
        vec3 base=vec3(0.82,0.88,0.96)*(grain*0.72+patchTone*0.23+0.006);
        base*=1.0-rubber*clamp(0.14+1.8*worn,0.0,0.38);
        float aa=clamp(fwidth(st.x),0.01,0.14);
        float white=1.0-smoothstep(0.09-aa,0.09+aa,abs(x-10.0));
        float lane=1.0-smoothstep(0.066-aa,0.066+aa,abs(x-3.36));
        float dash=step(0.65,fract((st.y+1.0)*0.125));
        base=mix(base,vec3(0.85,0.87,0.88)*(0.8+grain),max(white,lane*dash*0.72));
        if (x>10.32 && x<11.18) {
          float stripe=step(0.5,fract(st.y*0.25));
          base=mix(vec3(0.76,0.032,0.009),vec3(0.89),stripe)*(0.8+grain);
        }

        float m=st.y-${TUNNEL_START.toFixed(1)};
        shelter=smoothstep(-3.0,18.0,min(m,${TUNNEL_LENGTH.toFixed(1)}-m));
        lamp=0.5+0.5*cos(0.52359878*(m-6.0));
        // Broad drifts with broken slush edges and two swept tyre paths.
        float flecks=clamp((grain+patchTone-0.16)*3.3,-0.45,0.8);
        float drift=sin(0.15708*st.y+1.4*st.x)+0.72*sin(st.y*0.062832-st.x*0.73);
        float snowLine=x+drift*1.5+flecks*2.1;
        float snow=max(smoothstep(8.1,9.6,snowLine),smoothstep(1.22,1.94,drift+flecks));
        snow*=(1.0-shelter)*(1.0-0.83*rubber);
        base=mix(base,vec3(0.53,0.65,0.77)*(0.87+grain),snow);

        // Keep planar water off the elevated deck and its two ramps.
        float deck=(1.0-step(16.0,abs(roadPos.z-(${BRIDGE_Z.toFixed(3)}))))*
          (1.0-smoothstep(${BRIDGE_HALF_LENGTH.toFixed(1)},96.0,abs(roadPos.x-(${BRIDGE_CENTER_X.toFixed(1)}))));
        float basin=cos(0.06283185*(st.y+6.0)+1.4*sin(st.y*0.020944))+0.27*cos(st.x*1.74+st.y*0.22)
          +0.21*sin(st.x*0.61-st.y*0.094248)-0.009*x*x;
        pool=smoothstep(0.42,0.64,basin+flecks*0.58)*(1.0-snow)*(1.0-deck)*(1.0-shelter);
        ripple=vec2(sin(st.y*37.0+st.x*4.0)*0.00085,0.003*flecks+0.0012*sin(st.x*23.0+st.y*9.0));
        diffuseColor.rgb=base*(1.0-0.59*pool);
      #endif
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,0.12,pool);
    `).replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*(0.46+0.31*lamp)*vec3(1.0,0.91,0.79),shelter);
      if(pool>0.0){
        vec2 screen=roadClip.xy/roadClip.w*vec2(0.5,-0.5)+0.5;
        vec4 car=texture2D(carImage,screen+ripple)*hasImage;
        float grazing=1.0-clamp(normalize(cameraPosition-roadPos).y,0.0,1.0);
        vec3 sky=vec3(0.38,0.53,0.69)*(0.52+0.48*grazing);
        vec3 mirrorColor=sky*(1.0-car.a)+car.rgb;
        outgoingLight=mix(outgoingLight,mirrorColor,pool*(0.48+0.43*pow(grazing,3.0)));
      }

      // Compute occlusion in each car's frame directly on the road mesh.
      // This keeps the contact patch attached even on both bridge ramps.
      float shade=0.0;
      for(int i=0;i<6;i++){
        if(i>=vehicleCount)break;
        vec4 pose=vehiclePose[i];
        vec2 delta=roadPos.xz-pose.xy;
        vec2 local=vec2(dot(delta,vec2(pose.w,-pose.z)),dot(delta,pose.zw));
        vec2 p=abs(local);
        // Pairs of soft beams spread from the nose. Keep a visible light
        // footprint even on the tunnel's baked road lighting.
        if(local.y>2.1 && local.y<48.0 && lampState[i].x>0.5){
          float reach=local.y-2.1;
          float width=0.33+reach*0.155;
          float across=abs(p.x-0.69-reach*0.041)/width;
          float beam=(1.0-smoothstep(0.,1.48,across))*smoothstep(0.4,4.,reach)
            *(1.0-smoothstep(5.,45.,reach));
          outgoingLight+=beam*(0.08+0.78*shelter)*(0.05+diffuseColor.rgb)*vec3(0.80,0.91,1.);
        }
        if(local.y< -1.9 && local.y> -5. && lampState[i].y>0.5){
          float bleed=length(vec2((p.x-0.58)*1.7,(local.y+2.2)*0.78));
          outgoingLight+=vec3(0.15,0.003,0.002)*(1.0-smoothstep(0.08,1.65,bleed))*(0.4+pool+shelter);
        }
        float chassis=length(max(p-vec2(0.68,1.58),vec2(0.0)));
        float tyre=length((p-vec2(0.86,1.36))*vec2(1.5,0.86));
        float contact=0.72*(1.0-smoothstep(0.12,0.67,chassis))
          +0.19*(1.0-smoothstep(0.22,1.13,chassis));
        shade=max(shade,max(contact,0.97*(1.0-smoothstep(0.09,0.42,tyre))));
      }
      outgoingLight*=1.0-shade;
      #include <opaque_fragment>
    `)
  }
  return {material,update}
}
