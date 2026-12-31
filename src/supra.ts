import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Half-open triangle ranges in the bundled A80. These islands share a
// material with the opposite door, rear quarter, and fixed window frames.
// Paint indices refer to the repaired mesh (two duplicate faces removed).
const skin:[number,number]=[11793,12603]
const moving:Record<string,[number,number][]>={
  TOYOTA_SUPRA_CAR_PAINT:[skin,[28473,30007], // skin and complete mirror housing
    [0,354],[661,1007],[13166,13260],[13345,13409]], // handle
  'TOYOTA_SUPRA_MIRROR.002':[[0,68]],
  'TOYOTA_SUPRA_WINDOWS.002':[[0,194]],
  'TOYOTA_SUPRA_TEXTURES.002':[[532,688],[7468,7782], // lock and mirror surround
    [803,823],[6440,6524],[6983,6997],[7001,7009],[7032,7049],[7199,7205]] // belt moulding
}

function omit(geometry:T.BufferGeometry,ranges:[number,number][]){
  const indices=geometry.index!.array
  const keep:number[]=[]
  for(let i=0;i<indices.length;i+=3){
    if(!ranges.some(([a,b])=>i>=a*3 && i<b*3))keep.push(indices[i],indices[i+1],indices[i+2])
  }
  geometry.setIndex(keep)
}

export function prepareSupra(car:T.Group,meshes:T.Mesh[]){
  for(const mesh of meshes){
    const mat=mesh.material as T.MeshPhysicalMaterial
    // Persist the binding through custom paint swaps.
    mesh.geometry.name=mat.name
    switch(mat.name){
      case 'TOYOTA_SUPRA_CAR_PAINT':
        // An opposite-winding pair lies over a complete face below the lock.
        omit(mesh.geometry,[[12343,12345]])
        // The export mixes the normals of deep panel gaps into the broad
        // outer faces. Weight by triangle area, retaining the split seams.
        mesh.geometry.computeVertexNormals()
        mat.metalness=.53
        mat.roughness=.29
        mat.clearcoat=.77
        mat.clearcoatRoughness=.19
        break
      case 'TOYOTA_SUPRA_WINDOWS.002':
        mat.color.setHex(0x536575)
        mat.roughness=.1
        mat.opacity=.54
        break
      case 'TOYOTA_SUPRA_SHADOW.002':
        // Remove the opaque shelf across the cabin, the dummy steering wheel,
        // seat silhouettes and the wall across the driver's opening.
        omit(mesh.geometry,[[261,267],[1038,1081],[1085,1091],[1139,2017]])
        break
      case 'TOYOTA_SUPRA_RIM':
        mat.roughness=.26
        mat.metalness=.78
        break
    }
  }
  const cabin=interior()
  cabin.matrixAutoUpdate=false
  cabin.matrix.copy(car.matrixWorld).invert()
  car.add(cabin)
}

const parts=new WeakMap<T.BufferGeometry,{body:T.BufferGeometry,door:T.BufferGeometry}>()
function split(source:T.BufferGeometry,ranges:[number,number][],local:T.Matrix4){
  const cached=parts.get(source)
  if(cached)return cached
  const indices=source.index!.array
  const fixed:number[]=[],opening:number[]=[]
  for(let i=0;i<indices.length;i+=3){
    const target=ranges.some(([a,b])=>i>=a*3 && i<b*3)?opening:fixed
    target.push(indices[i],indices[i+1],indices[i+2])
  }
  const body=new T.BufferGeometry().setIndex(fixed)
  let door=new T.BufferGeometry().setIndex(opening)
  body.attributes=door.attributes=source.attributes
  // The rubber strip shares a few long triangles with the rear quarter
  // window. Terminate its moving end at the trailing edge of the glass.
  if(source.name==='TOYOTA_SUPRA_TEXTURES.002'){
    door=door.toNonIndexed()
    const pos=door.attributes.position
    const inverse=local.clone().invert(),p=new T.Vector3()
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(local)
      if(p.z>=-.61)continue
      p.z=-.61
      p.applyMatrix4(inverse)
      pos.setXYZ(i,p.x,p.y,p.z)
    }
  }
  parts.set(source,{body,door})
  source.addEventListener('dispose',()=>{
    body.dispose()
    door.dispose()
    parts.delete(source)
  })
  return {body,door}
}

export function mountSupraDoor(rig:T.Group,car:T.Group,panel:T.Group,inverse:T.Matrix4){
  const originals=new Map<T.Mesh,T.BufferGeometry>()
  car.traverseVisible(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    const source=mesh.geometry as T.BufferGeometry
    const ranges=moving[source.name]
    if(!ranges)return
    const local=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
    const {body,door}=split(source,ranges,local)
    originals.set(mesh,source)
    mesh.geometry=body
    const part=new T.Mesh(door,mesh.material)
    part.matrixAutoUpdate=false
    part.matrix.copy(local)
    panel.add(part)
    if(ranges===moving.TOYOTA_SUPRA_CAR_PAINT){
      const {lining,jamb}=doorTrim(source,part.matrix)
      panel.add(lining)
      rig.add(jamb)
    }
  })
  return {
    innerGrip:new T.Vector3(.619,.661,.19),
    clip:undefined,
    dispose(){
      for(const [mesh,source] of originals){
        mesh.geometry=source
        const trim=trims.get(source)
        trim?.jamb.removeFromParent()
        trim?.lining.removeFromParent()
      }
    }
  }
}

// Batch the cabin and the movable trim separately. Each has one material,
// vertex colours and no texture downloads.
function upholstery(){
  const parts:T.BufferGeometry[]=[]
  function add(geometry:T.BufferGeometry,hex:number){
    const g=geometry.index?geometry.toNonIndexed():geometry
    g.deleteAttribute('uv')
    const color=new T.Color(hex)
    const rgb=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,color.r,color.g,color.b)
    g.setAttribute('color',rgb)
    parts.push(g)
  }
  function pad(color:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0,tilt=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
    add(g.rotateX(tilt).translate(x,y,z),color)
  }
  function finish(name:string){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
      vertexColors:true,side:T.DoubleSide,roughness:.72,envMapIntensity:.34
    }))
    mesh.name=name
    return mesh
  }
  return {add,pad,finish}
}

const carpet=0x101115,leather=0x20232b,insert=0x343942,alloy=0x969ba1
function interior(){
  const {pad,add,finish}=upholstery()
  pad(carpet,0,.23,0,1.44,.08,1.78)
  pad(carpet,0,.51,-.842,1.44,.56,.434,.062)
  pad(carpet,0,.69,-1.09,1.31,.06,.73)
  pad(carpet,0,.48,.651,1.4,.49,.2)
  pad(leather,0,.707,.543,1.32,.205,.31,.06)
  pad(leather,.35,.748,.453,.403,.157,.225,.074)
  pad(carpet,.35,.74,.352,.345,.119,.052,.025)
  for(const x of [.247,.35,.453]){
    const r=x===.35?.049:.038
    add(new T.TorusGeometry(r,.003,4,22).translate(x,.744,.324),alloy)
    add(new T.BoxGeometry(.004,r*.83,.003).rotateZ(2.17).translate(x+.013,.734,.321),0xef382a)
  }
  pad(leather,0,.55,.409,.22,.32,.165,.03,-.24)
  pad(carpet,0,.574,.317,.174,.086,.016,.006,-.24)
  pad(0x57767c,0,.588,.311,.115,.025,.013)
  for(const x of [-.065,0,.065]){
    add(new T.CylinderGeometry(.02,.02,.021,12).rotateX(Math.PI/2).translate(x,.507,.302),insert)
  }
  // Twin bucket seats, bolsters, transmission tunnel and gear lever.
  for(const x of [-.342,.342]){
    pad(leather,x,.319,-.064,.454,.12,.493,.052)
    pad(insert,x,.57,-.274,.357,.52,.102,.047,-.28)
    pad(leather,x,.902,-.364,.254,.189,.137,.064,-.18)
    for(const y of [.45,.51,.57,.63,.69]){
      pad(leather,x,y,-.22-(y-.57)*.287,.262,.005,.006)
    }
    for(const s of [-1,1]){
      pad(leather,x+s*.181,.584,-.226,.103,.505,.169,.05,-.28)
      pad(leather,x+s*.185,.373,-.062,.087,.1,.426,.043)
      pad(0x96282b,x+s*.125,.61,-.226,.009,.36,.012,0,-.28)
    }
  }
  pad(leather,0,.345,.01,.21,.188,.96,.04)
  pad(insert,0,.463,-.206,.187,.092,.36,.036)
  pad(alloy,0,.447,.106,.141,.018,.174,.009)
  pad(carpet,0,.49,.106,.078,.101,.08,.03)
  pad(insert,0,.559,.106,.066,.064,.066,.03)
  // Match the driver's hand targets at the end of the entry animation.
  add(new T.TorusGeometry(.153,.017,8,32).rotateX(-.32).translate(.353,.636,.231),carpet)
  pad(insert,.353,.627,.231,.294,.035,.033,.013)
  pad(leather,.353,.628,.244,.128,.108,.099,.04)
  pad(alloy,.353,.628,.192,.037,.016,.004)
  pad(insert,.353,.54,.255,.043,.127,.027,.013,-.32)
  pad(0xb11b19,.353,.782,.182,.019,.031,.035,.009)
  for(const side of [-1,1])pad(alloy,.353+side*.092,.636,.211,.06,.006,.006)
  pad(carpet,.353,.625,.344,.092,.093,.185)
  // Return the inner tub to the door opening at the front and rear.
  pad(carpet,-.691,.542,0,.075,.616,1.31)
  pad(leather,-.652,.634,0,.056,.282,1.105,.028)
  pad(insert,-.622,.569,-.04,.085,.079,.778,.032)
  pad(alloy,-.615,.666,.19,.029,.025,.162,.012)
  pad(carpet,.668,.568,-.718,.105,.594,.196,.042)
  pad(leather,.644,.688,-.678,.073,.329,.156,.036)
  pad(carpet,.678,.525,.534,.14,.454,.177)
  pad(leather,.713,.29,.012,.242,.079,1.147,.015)
  pad(insert,.725,.332,.012,.066,.008,.804)
  pad(alloy,.725,.336,.012,.041,.003,.744)
  return finish('Supra cockpit')
}

// Follow the actual perimeter of the skin, including the curved rear edge
// around the intake. Interior edges cancel in pairs, leaving the outline.
function perimeter(source:T.BufferGeometry,local:T.Matrix4){
  const edges=new Set<number>()
  const index=source.index!.array
  const count=source.attributes.position.count
  for(let i=skin[0]*3;i<skin[1]*3;i+=3)for(let j=0;j<3;j++){
    const a=index[i+j],b=index[i+(j+1)%3]
    if(!edges.delete(b*count+a))edges.add(a*count+b)
  }
  return Array.from(edges.keys(),key=>[Math.floor(key/count),key%count].map(i=>
    new T.Vector3().fromBufferAttribute(source.attributes.position,i).applyMatrix4(local)))
}

type TrimMesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
const trims=new WeakMap<T.BufferGeometry,{lining:TrimMesh,jamb:TrimMesh}>()
function doorTrim(source:T.BufferGeometry,local:T.Matrix4){
  const existing=trims.get(source)
  if(existing)return existing
  const card=upholstery(),frame=upholstery()
  const lip:number[]=[],back:number[]=[],reveal:number[]=[]
  function face(vertices:number[],...points:T.Vector3[]){
    for(const p of points)vertices.push(p.x,p.y,p.z)
  }
  function surface(vertices:number[]){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.computeVertexNormals()
    return g
  }
  const inside=(v:T.Vector3)=>new T.Vector3(.674,.58+(v.y-.58)*.934,v.z*.948)
  const seal=(v:T.Vector3)=>new T.Vector3(.619,.58+(v.y-.58)*.89,v.z*.91)
  const center=new T.Vector3(.674,.58,0)
  for(const [a,b] of perimeter(source,local)){
    const u=inside(a),v=inside(b)
    face(lip,a,b,v,a,v,u)
    face(back,center,u,v)
    // The upper edge under the frameless glass belongs to the door alone.
    if(a.y>.81 && b.y>.81)continue
    const p=seal(a),q=seal(b)
    face(reveal,a,p,q,a,q,b)
  }
  frame.add(surface(reveal),carpet)
  card.add(surface(lip),carpet)
  card.add(surface(back),leather)
  // Belt seal and padded shoulder, rising toward the trailing edge.
  card.pad(carpet,.702,.856,-.083,.041,.047,1.052,.013,.041)
  card.pad(leather,.671,.796,-.031,.045,.063,1.031,.022,.041)
  card.pad(insert,.67,.665,-.015,.039,.204,.959,.019)
  card.pad(0x922129,.648,.744,-.02,.006,.005,.891,0,.032)
  card.pad(carpet,.644,.56,-.045,.089,.093,.805,.038)
  card.pad(leather,.63,.596,-.045,.106,.058,.745,.027)
  card.pad(carpet,.64,.677,.186,.028,.078,.242,.014)
  card.pad(alloy,.621,.663,.19,.026,.024,.175,.011)
  card.pad(0x911f27,.65,.44,-.415,.019,.032,.108,.008)
  card.add(new T.CylinderGeometry(.081,.081,.031,24).rotateZ(Math.PI/2).translate(.663,.443,.36),carpet)
  card.add(new T.TorusGeometry(.079,.005,4,24).rotateY(Math.PI/2).translate(.647,.443,.36),insert)
  card.pad(carpet,.648,.428,-.024,.054,.071,.499,.023)
  card.pad(insert,.618,.456,-.024,.014,.017,.494,.007)
  const lining=card.finish('Supra door trim'),jamb=frame.finish('Supra door jamb')
  source.addEventListener('dispose',()=>{
    for(const mesh of [lining,jamb]){
      mesh.material.dispose()
      mesh.geometry.dispose()
    }
    trims.delete(source)
  })
  trims.set(source,{lining,jamb})
  return {lining,jamb}
}
