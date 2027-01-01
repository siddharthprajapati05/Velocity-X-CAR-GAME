import * as T from 'three'
import { HALF_CAR, lengthScale } from './driving.ts'
import { rigWheels, wheelParts } from './wheels.ts'
import { prepareMaterials } from './paint.ts'
import { prepareSupra } from './supra.ts'

// The source GLBs use different units, pivots and local axes. Work in metres
// after orienting each car, keeping the lower body and tyre contact unchanged.
export function fitCar(car:T.Group, yaw:number, id:string) {
  car.rotation.y = T.MathUtils.degToRad(yaw)
  const bounds = new T.Box3().setFromObject(car,true)
  const size = bounds.getSize(new T.Vector3())
  const center = bounds.getCenter(new T.Vector3())
  // One scale for the entire assembly keeps the roofline, wheels and arches in proportion.
  const longitudinal = lengthScale(id)
  const scale = 2*HALF_CAR*longitudinal / size.z
  car.scale.setScalar(scale)
  car.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale)
  car.updateMatrixWorld(true)

  const parts = wheelParts(id)
  const meshes:T.Mesh[] = []
  car.traverse(mesh=>{
    if(mesh!==car)mesh.matrixAutoUpdate=false
    if (!(mesh instanceof T.Mesh)) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    meshes.push(mesh)
  })
  if (id==='toyota-supra') prepareSupra(car,meshes)
  prepareMaterials(meshes,id,parts.tyres)
  const wheels = rigWheels(car,meshes,parts)
  return {car,height:size.y*scale,wheels,longitudinal}
}
