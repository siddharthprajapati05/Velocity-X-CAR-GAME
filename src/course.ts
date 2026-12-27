import * as T from 'three'
import { reflectionLayer } from './winter-pavement.ts'

export const sunshine=new T.Vector3(-34,24,29)

export function lightCourse(scene:T.Scene) {
  const sky=new T.HemisphereLight(0xc9dfff,0x9baec8,1.5)
  const sun=new T.DirectionalLight(0xffe4c8,3.05)
  sun.position.copy(sunshine)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.camera.left=-36
  sun.shadow.camera.right=36
  sun.shadow.camera.top=36
  sun.shadow.camera.bottom=-36
  sun.shadow.camera.far=110
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=0.026
  sun.shadow.bias=-0.00014
  sun.shadow.radius=2
  sky.layers.enable(reflectionLayer)
  sun.layers.enable(reflectionLayer)
  scene.add(sky,sun,sun.target)
  return {sun,sky}
}
