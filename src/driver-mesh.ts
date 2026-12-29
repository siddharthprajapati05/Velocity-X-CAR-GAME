import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// [height, half breadth, half depth, forward offset]. The last two parameters
// let a section change from a heel to a toe box or from a chin to a crown.
export type Section=[number,number,number,number?]
const V=T.Vector3
const {smoothstep,lerp}=T.MathUtils

export function surface(cols:number,rows:number,point:(u:number,v:number,p:T.Vector3,uv:T.Vector2)=>number){
  const positions:number[]=[],indices:number[]=[],uvs:number[]=[],colors:number[]=[]
  const p=new V(),uv=new T.Vector2()
  for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
    const u=x/cols,v=y/rows
    const shade=point(u,v,p,uv.set(u,v))
    positions.push(p.x,p.y,p.z)
    uvs.push(uv.x,uv.y)
    colors.push(shade,shade,shade)
    if(x<cols && y<rows){
      const i=y*(cols+1)+x
      indices.push(i,i+1,i+cols+2,i,i+cols+2,i+cols+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function loft(profile:Section[],side=1,cloth?:'jacket'|'arm'|'leg',columns=24){
  const bottom=profile[0][0],top=profile.at(-1)![0]
  const subdivisions=cloth?3:1
  const rows=(profile.length-1)*subdivisions
  const folds=cloth==='arm'?[-.53,-.405,-.366,-.324,-.302,-.27,-.183,-.08]:
    cloth==='leg'?[-.787,-.753,-.72,-.631,-.51,-.472,-.42,-.365,-.22,-.158,-.122]:
    [.035,.074,.131,.177,.205,.266,.316,.384,.472]
  const g=surface(columns,rows,(u,v,p,uv)=>{
    const row=v*rows/subdivisions
    const i=Math.min(profile.length-2,Math.floor(row))
    const a=profile[i],b=profile[i+1]
    const y=lerp(a[0],b[0],row-i)
    const angle=(u-.5)*Math.PI*2
    const x=Math.sin(angle),z=Math.cos(angle)
    const height=(y-bottom)/(top-bottom)
    uv.set(side<0?1-u:u,height)
    let bump=0,shade=1
    if(cloth){
      const taper=smoothstep(height,0,.075)*smoothstep(1-height,0,.08)
      // Stagger diagonal tension ridges and their softer compression valleys.
      for(let k=0;k<folds.length;k++){
        const delta=y-folds[k]
        if(Math.abs(delta)>.075)continue
        const d=(delta+.026*Math.sin(angle+2.4*k)+.009*Math.sin(3*angle+k))/.012
        const strength=taper*(.56+.44*Math.cos(angle*2+k*2.7))
        bump+=strength*(.009*Math.exp(-d*d)-.006*Math.exp(-.8*(d-1.2)**2))
      }
      bump+=taper*(.0016*Math.sin(8*angle+y*26)+.0013*Math.cos(11*angle-y*19))
      shade=T.MathUtils.clamp(.89+bump*27,.48,1)
      if(cloth==='arm')shade*=1-.32*Math.max(0,-side*x)
      if(cloth==='leg')shade*=1-.48*Math.max(0,-side*x)*height
    }
    p.set((lerp(a[1],b[1],row-i)+bump)*x,y,(lerp(a[2],b[2],row-i)+bump)*z+lerp(a[3]??0,b[3]??0,row-i))
    return shade
  })
  // Match the two normals along the otherwise visible UV seam.
  const n=g.getAttribute('normal'),normal=new V(),other=new V()
  for(let row=0;row<=rows;row++){
    const a=row*(columns+1),b=a+columns
    normal.fromBufferAttribute(n,a).add(other.fromBufferAttribute(n,b)).normalize()
    for(const j of [a,b])n.setXYZ(j,normal.x,normal.y,normal.z)
  }
  return g
}

export function part(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material){
  const mesh=new T.Mesh(geometry,material)
  parent.add(mesh)
  return mesh
}

export function combine(parent:T.Object3D,parts:T.BufferGeometry[],material:T.Material){
  const geometry=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  return part(parent,geometry,material)
}

const sleeves:Section[]=[
  [-.621,.043,.042],[-.597,.047,.046],[-.571,.049,.047],[-.53,.052,.051],
  [-.46,.057,.061],[-.412,.064,.069],[-.36,.059,.062],[-.331,.056,.06],
  [-.287,.061,.064],[-.242,.066,.067],[-.194,.071,.074],[-.136,.073,.078],
  [-.078,.078,.088],[-.02,.082,.095],[.02,.078,.088],[.052,.061,.07],[.069,.033,.04],[.075,.001,.001]
]
const trousers:Section[]=[
  [-.862,.051,.053],[-.826,.056,.061],[-.76,.06,.066],[-.711,.064,.071],
  [-.64,.071,.083,-.006],[-.59,.076,.087,-.009],[-.54,.073,.078],
  [-.485,.066,.073,.006],[-.43,.073,.083,.009],[-.384,.075,.082,.007],
  [-.32,.081,.091,.006],[-.21,.091,.104,.005],[-.14,.096,.109],
  [-.069,.098,.119],[.01,.096,.122],[.066,.077,.081],[.081,.001,.001]
]

// A third ring of weights follows the bisector of the joint. This preserves
// knee and elbow volume even when the driver folds into the cockpit.
export function limb(root:T.Group,side:number,arm:boolean,material:T.Material){
  const length=arm ? .333 : .436
  const lowerLength=arm ? .283 : .43
  const radius=arm ? .069 : .084
  const g=loft(arm?sleeves:trousers,side,arm?'arm':'leg')
  const position=g.getAttribute('position')
  const indices:number[]=[],weights:number[]=[]
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)+length
    const a=smoothstep(y,0,radius),b=smoothstep(-y,0,radius)
    indices.push(0,1,2,0)
    weights.push(a,1-a-b,b,0)
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const mesh=new T.SkinnedMesh(g,material)
  mesh.name=(side>0?'Left ':'Right ')+(arm?'sleeve':'trousers')
  const upper=new T.Bone(),joint=new T.Bone(),lower=new T.Bone()
  joint.position.y=lower.position.y=-length
  mesh.add(upper,joint,lower)
  mesh.bind(new T.Skeleton([upper,joint,lower]))
  mesh.frustumCulled=false
  root.add(mesh)
  const down=new V(0,-1,0)
  const axis=new V(),end=new V(),direction=new V()
  return {
    reach:length+lowerLength,lower,
    bend(from:T.Vector3,to:T.Vector3,pole:T.Vector3){
      axis.subVectors(to,from)
      const d=T.MathUtils.clamp(axis.length(),Math.abs(length-lowerLength)+.001,length+lowerLength-.0001)
      axis.normalize()
      const along=(d*d+length*length-lowerLength*lowerLength)/(2*d)
      pole.addScaledVector(axis,-pole.dot(axis)).normalize()
      joint.position.copy(from).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,length*length-along*along)))
      end.copy(from).addScaledVector(axis,d)
      upper.position.copy(from)
      lower.position.copy(joint.position)
      upper.quaternion.setFromUnitVectors(down,direction.subVectors(joint.position,from).normalize())
      lower.quaternion.setFromUnitVectors(down,direction.subVectors(end,joint.position).normalize())
      joint.quaternion.slerpQuaternions(upper.quaternion,lower.quaternion,.5)
      return end
    }
  }
}
