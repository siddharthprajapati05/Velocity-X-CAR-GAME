import * as T from 'three'

type WheelParts = { tyres: number[], rolling: number[], brakes?: number[] }
const through = (first: number, last: number) =>
  Array.from({length: last - first + 1}, (_, i) => first + i)

// Mesh order in the bundled GLBs. Several exports combine both axles
// into one primitive, even when the node name refers to a single tyre.
const partsByModel: Record<string, WheelParts> = {
  'lamborghini-aventador': {tyres: through(31, 34), rolling: [...through(19, 30), ...through(35, 38), ...through(55, 58)], brakes: through(39, 54)},
  'bugatti-chiron': {tyres: [23], rolling: [21, 22, 25], brakes: [8, 9, 10]},
  'mclaren-p1': {tyres: [2], rolling: [1, 7], brakes: [3]},
  'ferrari-laferrari': {
    tyres: [0, 17, 330, 347],
    rolling: [
      ...through(1, 7), ...through(13, 16), ...through(18, 24), ...through(30, 33),
      ...through(331, 337), ...through(343, 346), ...through(348, 354), ...through(360, 363)
    ],
    brakes: [...through(8, 12), ...through(25, 29), ...through(338, 342), ...through(355, 359)]
  },
  'porsche-911-gt3-rs': {
    tyres: [265, 272, 279, 286],
    rolling: [75, 76, 268, 270, 271, 275, 277, 278, 282, 284, 285, 289],
    brakes: [266, 267, 269, 273, 274, 276, 280, 281, 283, 287, 288, 290]
  },
  'nissan-gt-r-r35': {tyres: through(75, 78), rolling: [74, 81], brakes: [79, 80]},
  'bmw-m4': {tyres: [32, 38], rolling: [...through(25, 28), ...through(33, 37), 41], brakes: [22, 23, 24]},
  'koenigsegg-jesko': {tyres: [47], rolling: [19, 24, 46], brakes: [20, 21, 22, 27, 28]},
  'toyota-supra': {tyres: [15], rolling: [16], brakes: [14]},
  'ford-mustang': {tyres: through(32, 35), rolling: [0, 1, 3, 11], brakes: [4]},
  'audi-r8': {tyres: [27], rolling: [25]},
  'pagani-huayra': {tyres: through(48, 51), rolling: [55, 60], brakes: [44, 46, 47, 54, 56]}
}

export type Wheel = { pivot: T.Group, axle: T.Group, radius: number, front: boolean }

export function wheelParts(id: string) {
  return partsByModel[id]
}

function quadrant(x: number, z: number) {
  return (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1)
}

type Chunk = { source: T.Mesh, indices: number[], wheel: number }

export function rigWheels(car: T.Group, meshes: T.Mesh[], parts: WheelParts): Wheel[] {
  const tyreBounds = Array.from({length: 4}, () => new T.Box3())
  const rolling: Chunk[] = []
  const brakes: Chunk[] = []
  const point = new T.Vector3()
  const tyres = new Set(parts.tyres)
  for (const meshIndex of [...parts.tyres, ...parts.rolling, ...(parts.brakes ?? [])]) {
    const mesh = meshes[meshIndex]
    if (!mesh || Array.isArray(mesh.material)) return []
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const count = index?.count ?? position.count
    const corners = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      corners[i] = quadrant(point.x, point.z)
    }

    const buckets: number[][] = [[], [], [], [], []]
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i
      const b = index ? index.getX(i + 1) : i + 1
      const c = index ? index.getX(i + 2) : i + 2
      const wheel = corners[a] === corners[b] && corners[a] === corners[c] ? corners[a] : 4
      buckets[wheel].push(a, b, c)
      if (tyres.has(meshIndex) && wheel < 4) {
        for (const vertex of [a, b, c]) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld)
          tyreBounds[wheel].expandByPoint(point)
        }
      }
    }

    const chunks = parts.brakes?.includes(meshIndex) ? brakes : rolling
    for (const [wheel, indices] of buckets.entries()) {
      if (indices.length > 0) chunks.push({source: mesh, indices, wheel})
    }
  }

  if (tyreBounds.some(box => {
    const center = box.getCenter(point)
    const width = box.max.x - box.min.x
    const diameter = box.max.z - box.min.z
    return box.isEmpty() || Math.abs(center.x) < 0.55 || Math.abs(center.z) < 0.7
      || width > 0.53 || diameter < 0.4 || diameter > 0.9
  })) return []

  // Cancel the imported model transform so the pivots use normalised car
  // coordinates. Wheel yaw and spin then work for any source axis or scale.
  const root = new T.Group()
  root.name = 'Wheel pivots'
  root.matrixAutoUpdate = false
  root.matrix.copy(car.matrixWorld).invert()
  car.add(root)
  const wheels = tyreBounds.map((box, i) => {
    const pivot = new T.Group()
    pivot.name = i < 2 ? 'Front steering pivot' : 'Rear wheel pivot'
    box.getCenter(pivot.position)
    const axle = new T.Group()
    pivot.add(axle)
    root.add(pivot)
    return {pivot, axle, front: i < 2, radius: (box.max.z - box.min.z) / 2}
  })
  car.updateMatrixWorld(true)

  const originals = new Set<T.Mesh>()
  function mount(chunk: Chunk, spin: boolean) {
    const {source, indices, wheel} = chunk
    const target = wheel === 4 ? root : spin ? wheels[wheel].axle : wheels[wheel].pivot
    const geometry = new T.BufferGeometry()
    for (const [name, attribute] of Object.entries(source.geometry.attributes)) geometry.setAttribute(name, attribute)
    geometry.setIndex(indices)
    const part = new T.Mesh(geometry, source.material)
    part.name = source.name
    part.castShadow = source.castShadow
    part.receiveShadow = source.receiveShadow
    part.visible = source.visible
    part.matrixAutoUpdate = false
    part.matrix.copy(target.matrixWorld).invert().multiply(source.matrixWorld)
    target.add(part)
    originals.add(source)
  }
  rolling.forEach(chunk => mount(chunk, true))
  brakes.forEach(chunk => mount(chunk, false))
  for (const mesh of originals) mesh.removeFromParent()
  car.updateMatrixWorld(true)
  return wheels
}

export function poseWheels(wheels: readonly Wheel[] | undefined, steer: number, travelled: number) {
  if (!wheels) return
  for (const wheel of wheels) {
    // The inside front tyre turns slightly further than the outside tyre.
    const inside = Math.sign(steer) === Math.sign(wheel.pivot.position.x)
    wheel.pivot.rotation.y = wheel.front ? steer * (inside ? 1.08 : 0.93) : 0
    wheel.axle.rotation.x = (travelled / wheel.radius) % (2 * Math.PI)
  }
}
