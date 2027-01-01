import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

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
    switch(mat.name){
      case 'TOYOTA_SUPRA_CAR_PAINT':
        // An opposite-winding pair lies over a complete face below the lock.
        omit(mesh.geometry,[[12343,12345]])
        // The export mixes the normals of deep panel gaps into the broad
        // outer faces. Weight by triangle area, retaining the split seams.
        // Rebuild in floating point. The quantized source normals cannot
        // accumulate the small, unnormalized triangle areas.
        mesh.geometry.deleteAttribute('normal')
        mesh.geometry.computeVertexNormals()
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
  const cabin=coupeInterior()
  cabin.matrixAutoUpdate=false
  cabin.matrix.copy(car.matrixWorld).invert()
  car.add(cabin)
}

// Batch the cabin into one mesh with vertex colours.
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
export function coupeInterior(fixedDoors=false){
  const {pad,add,finish}=upholstery()
  pad(carpet,0,.23,0,1.44,.08,1.78)
  pad(carpet,0,.51,-.842,1.44,.56,.434,.062)
  if(fixedDoors){
    // Close off the boot below the higher rear windows of the Mustang and GT-R.
    pad(leather,0,.775,-.946,1.36,.35,.17,.053,-.24)
    pad(carpet,0,.9,-1.215,1.25,.051,.46,.02)
  }else pad(carpet,0,.69,-1.09,1.31,.06,.73)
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
  const lift=fixedDoors?.14:0
  for(const x of [-.342,.342]){
    if(fixedDoors){
      pad(carpet,x,.33,-.064,.39,.16,.43,.02)
      pad(insert,x,.902+lift,-.301,.175,.13,.018,.009,-.18)
      for(const side of [-1,1])pad(0x96282b,x+side*.082,.902+lift,-.29,.006,.112,.005,0,-.18)
    }
    pad(leather,x,.319+lift,-.064,.454,.12,.493,.052)
    pad(insert,x,.57+lift,-.274,.357,.52,.102,.047,-.28)
    pad(leather,x,.902+lift,-.364,.254,.189,.137,.064,-.18)
    for(const y of [.45,.51,.57,.63,.69]){
      pad(leather,x,y+lift,-.22-(y-.57)*.287,.262,.005,.006)
    }
    for(const s of [-1,1]){
      pad(leather,x+s*.181,.584+lift,-.226,.103,.505,.169,.05,-.28)
      pad(leather,x+s*.185,.373+lift,-.062,.087,.1,.426,.043)
      pad(0x96282b,x+s*.125,.61+lift,-.226,.009,.36,.012,0,-.28)
    }
  }
  pad(leather,0,.345,.01,.21,.188,.96,.04)
  pad(insert,0,.463,-.206,.187,.092,.36,.036)
  pad(alloy,0,.447,.106,.141,.018,.174,.009)
  pad(carpet,0,.49,.106,.078,.101,.08,.03)
  pad(insert,0,.559,.106,.066,.064,.066,.03)
  // Steering wheel and column.
  add(new T.TorusGeometry(.153,.017,8,32).rotateX(-.32).translate(.353,.636,.231),carpet)
  pad(insert,.353,.627,.231,.294,.035,.033,.013)
  pad(leather,.353,.628,.244,.128,.108,.099,.04)
  pad(alloy,.353,.628,.192,.037,.016,.004)
  pad(insert,.353,.54,.255,.043,.127,.027,.013,-.32)
  pad(0xb11b19,.353,.782,.182,.019,.031,.035,.009)
  for(const side of [-1,1])pad(alloy,.353+side*.092,.636,.211,.06,.006,.006)
  pad(carpet,.353,.625,.344,.092,.093,.185)
  // Return the inner tub to the door opening at the front and rear.
  for(const side of fixedDoors?[-1,1]:[-1]){
    pad(carpet,side*.691,.542,0,.075,.616,1.31)
    pad(leather,side*.652,.634,0,.056,.282,1.105,.028)
    pad(insert,side*.622,.569,-.04,.085,.079,.778,.032)
    pad(alloy,side*.615,.666,.19,.029,.025,.162,.012)
  }
  if(fixedDoors)return finish('Coupe cockpit')
  pad(carpet,.668,.568,-.718,.105,.594,.196,.042)
  pad(leather,.644,.688,-.678,.073,.329,.156,.036)
  pad(carpet,.678,.525,.534,.14,.454,.177)
  pad(leather,.713,.29,.012,.242,.079,1.147,.015)
  pad(insert,.725,.332,.012,.066,.008,.804)
  pad(alloy,.725,.336,.012,.041,.003,.744)
  return finish('Supra cockpit')
}
