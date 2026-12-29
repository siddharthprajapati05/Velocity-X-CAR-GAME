import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loft,part } from './driver-mesh.ts'
import type { racingFabric } from './driver-fabric.ts'

type Kit=ReturnType<typeof racingFabric>

export function boot(root:T.Group,kit:Kit,side:number){
  const foot=new T.Group()
  foot.name=(side>0?'Left':'Right')+' boot'
  root.add(foot)
  const upper=loft([
    [-.073,.056,.143,.059],[-.061,.059,.145,.061],[-.038,.058,.141,.06],
    [-.024,.057,.124,.044],[-.014,.054,.097,.021],[.012,.051,.081,.008],
    [.037,.052,.071],[.087,.056,.067],[.093,.05,.061]
  ],side)
  part(foot,upper,kit.boot)
  const outsole=loft([[-.09,.051,.133,.058],[-.086,.058,.144,.059],[-.076,.06,.147,.06],
    [-.069,.061,.147,.06],[-.064,.055,.14,.06]],side)
  part(foot,outsole,new T.MeshStandardMaterial({color:0x15151a,roughness:.86}))
  return foot
}

export function glove(root:T.Group,kit:Kit,side:number){
  const hand=new T.Group()
  hand.name=(side>0?'Left':'Right')+' glove'
  part(hand,loft([[-.092,.013,.037],[-.082,.021,.044],[-.048,.025,.048],
    [-.024,.024,.042],[.006,.028,.039],[.016,.042,.045],[.059,.045,.049]],side),kit.glove)
  // Three flexion joints per finger, with the thumb offset and opposed to the
  // grip. Bind in wrist space so all five digits share a single draw call.
  const bones:T.Bone[]=[],digits:T.BufferGeometry[]=[]
  const lengths=[.063,.078,.085,.079,.062]
  for(let i=0;i<5;i++){
    const thumb=i===4
    const base=new T.Bone(),middle=new T.Bone(),tip=new T.Bone()
    const length=lengths[i],radius=thumb ? .014 : .0107
    const first=bones.length
    bones.push(base,middle,tip)
    hand.add(base)
    base.add(middle)
    middle.add(tip)
    base.position.set(thumb?-side*.012:0,thumb?-.027:-.078,thumb ? .037 : (i-1.5)*.021)
    middle.position.y=-length*.43
    tip.position.y=-length*.31
    const finger=loft([[-length,0,0],[-length+.004,radius*.85,radius*.8],
      [-length*.74,radius*.95,radius*.91],[-length*.59,radius*.9,radius*.88],
      [-length*.43,radius,radius],[-length*.24,radius*.95,radius*.96],[0,radius,radius],[.009,radius*.8,radius*.8]],side,undefined,10)
    const indices:number[]=[],weights:number[]=[]
    const positions=finger.getAttribute('position')
    for(let j=0;j<positions.count;j++){
      const t=-positions.getY(j)/length
      const a=1-T.MathUtils.smoothstep(t,.26,.59),b=T.MathUtils.smoothstep(t,.59,.89)
      indices.push(first,first+1,first+2,0)
      weights.push(a,1-a-b,b,0)
    }
    finger.translate(...base.position.toArray())
    finger.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    finger.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    digits.push(finger)
  }
  const mesh=new T.SkinnedMesh(mergeGeometries(digits),new T.MeshStandardMaterial({color:0x171921,roughness:.68}))
  for(const finger of digits)finger.dispose()
  // Bind in an identity frame, independent of the car's previous grid pose.
  hand.add(mesh)
  hand.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled=false
  root.add(hand)
  function flex(grip:number){
    for(let i=0;i<5;i++){
      const thumb=i===4
      const curl=.18+.055*(3-i)+grip*.79
      const base=bones[i*3]
      base.rotation.x=thumb?-.99+grip*.6:(1.5-i)*.052
      base.rotation.z=-side*(thumb ? .65 : curl*.76)
      bones[i*3+1].rotation.z=-side*(thumb ? .34 : curl*1.14)
      bones[i*3+2].rotation.z=-side*curl*.68
    }
  }
  return {hand,flex}
}
