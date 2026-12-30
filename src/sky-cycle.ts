import * as T from 'three'
import {skyNoise} from './sky-noise.ts'

// Grade the original panoramas before rasterization resolves their edges.
// This also brings their mirror images and reflections into the same light.
const transform=`
  uniform vec4 skyCycle;
  vec3 gradeSky(vec3 c,vec3 dir){
    float night=skyCycle.x,dusk=skyCycle.y,storm=skyCycle.z,clock=skyCycle.w;
    float h=max(dir.y,0.);
    vec2 p=dir.xz/(.16+h);
    float cloudsAt=clouds(p*2.5+vec2(clock*.017,0.));
    float cover=smoothstep(.49,.87,cloudsAt+storm*.09)*smoothstep(.01,.26,h);
    float horizon=exp(-h*6.);
    vec3 amber=mix(vec3(.22,.105,.26),vec3(1.42,.39,.096),horizon);
    c=mix(c,c*vec3(.82,.44,.21)+amber*.68,dusk*.86);
    float star=hash(floor(p*180.));
    float pinpoint=1.-smoothstep(.04,.32,length(fract(p*180.)-.5));
    vec3 midnight=mix(vec3(.003,.009,.034),vec3(.052,.081,.17),horizon);
    midnight+=.12*c*vec3(.3,.46,.8)+step(.995,star)*pinpoint*smoothstep(.09,.38,h)*.67;
    float moon=max(0.,dot(dir,normalize(vec3(.41,.27,1.))));
    midnight+=vec3(.52,.74,1.)*(.21*pow(moon,330.)+2.5*smoothstep(.99980,.99986,moon)*smoothstep(.1,.27,dir.y));
    c=mix(c,midnight,night);
    c=mix(c,vec3(.28,.36,.48)*(1.-night*.89),storm*.44);
    return mix(c,vec3(.93,.93,.98)*(1.-night*.92)*(1.-storm*.61),cover*.37);
  }
`
const skies:Record<string,string>={
  'Alpine skyline':'direction','Harbor sky':'ray','Desert sky':'ray',
  'Mount Fuji':'ray','Ash sky':'w-cameraPosition','Manhattan sky':'ray'
}
export function skyCycle(scene:T.Scene){
  const skyCycle={value:new T.Vector4()}
  const trees=new Set<T.Material>()
  scene.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    const mat=node.material
    if(mat instanceof T.ShaderMaterial){
      const ray=skies[node.name]
      if(ray){
        const noise=mat.fragmentShader.includes('float clouds(')?'':skyNoise
        mat.uniforms.skyCycle=skyCycle
        mat.fragmentShader=noise+mat.fragmentShader.replace('void main()',transform+'void main()').replace('#include <colorspace_fragment>',`
          gl_FragColor.rgb=gradeSky(gl_FragColor.rgb,normalize(${ray}));
          #include <colorspace_fragment>`)
        mat.needsUpdate=true
      }else if(node.name==='Open ocean' || node.name==='Lake Kawaguchi'){
        mat.uniforms.skyCycle=skyCycle
        mat.fragmentShader='uniform vec4 skyCycle;\n'+mat.fragmentShader.replace('#include <colorspace_fragment>',`
          gl_FragColor.rgb*=mix(vec3(1.),vec3(.94,.57,.46),skyCycle.y);
          gl_FragColor.rgb*=mix(vec3(1.),vec3(.068,.087,.175),skyCycle.x);
          #include <colorspace_fragment>`)
        mat.needsUpdate=true
      }
    }
    if(['Norway spruce','Snow firs'].includes(node.name) ||
      ['Japanese cedars','Cherry blossoms','Beach palms','Coastal spruce','Date palm'].includes(mat.name))
        trees.add(mat)
  })
  for(const mat of trees){
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-canopy'
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.uniforms.skyCycle=skyCycle
      shader.fragmentShader='uniform vec4 skyCycle;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight*=mix(vec3(1.),vec3(1.,.71,.61),skyCycle.y);
        outgoingLight*=mix(vec3(1.),vec3(.14,.21,.33),skyCycle.x);
        #include <opaque_fragment>`)
    }
    mat.needsUpdate=true
  }
  return skyCycle.value
}
