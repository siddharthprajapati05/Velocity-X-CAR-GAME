import { MAX_KMH, corneringGrip, driftIntensity, type Run } from './driving.ts'

type Section={
  start:number, size:number, radius:number, turn:number,
  x:number, z:number, tx:number, tz:number
}
// Closed, axis-aligned streets with tangent circular fillets, starting along +Z.
export function createPath(corners:number[][],radii:number[]) {
  const sections:Section[]=[]
  let length=0
  let lastX=0,lastZ=0
  function straight(x:number,z:number) {
    const size=Math.hypot(x-lastX,z-lastZ)
    const tx=(x-lastX)/size,tz=(z-lastZ)/size
    sections.push({start:length,size,radius:0,turn:0,x:lastX,z:lastZ,tx,tz})
    length+=size
  }
  for(const [i,[x,z]] of corners.entries()) {
    const radius=radii[i]
    const [nextX,nextZ]=corners[(i+1)%corners.length]
    const tx=Math.sign(x-lastX),tz=Math.sign(z-lastZ)
    const exitX=Math.sign(nextX-x),exitZ=Math.sign(nextZ-z)
    const turn=tz*exitX-tx*exitZ
    const entryX=x-tx*radius,entryZ=z-tz*radius
    straight(entryX,entryZ)
    const size=radius*Math.PI/2
    // The arc origin is its centre, with (tx,tz) tangent at entry.
    sections.push({start:length,size,radius,turn,x:entryX+exitX*radius,z:entryZ+exitZ*radius,tx,tz})
    length+=size
    lastX=x+exitX*radius
    lastZ=z+exitZ*radius
  }
  straight(0,0)
  const bends=sections.filter(part=>part.radius>0)
  function lapMeters(progress:number) {
    return ((progress%length)+length)%length
  }

  function circuitPoint(progress:number,offset=0) {
    const meters=lapMeters(progress)
    const section=sections.find(s=>meters<s.start+s.size)??sections[0]
    const {x,z,tx,tz,radius,turn}=section
    const along=meters-section.start
    if (!radius) return {x:x+tx*along+tz*offset,z:z+tz*along-tx*offset,tangentX:tx,tangentZ:tz}
    const angle=turn*along/radius
    const sin=Math.sin(angle), cos=Math.cos(angle)
    const tangentX=tx*cos+tz*sin, tangentZ=tz*cos-tx*sin
    const lateral=offset-turn*radius
    return {x:x+tangentZ*lateral,z:z-tangentX*lateral,tangentX,tangentZ}
  }

  // Project onto the analytic centreline. Outside an arc's quadrant, the
  // adjacent straights already include its endpoints.
  function projectOntoTrial(x:number,z:number) {
    let nearestX=0,nearestZ=0,distanceSquared=Infinity,meters=0
    for (const part of sections) {
      const {tx,tz,radius,turn}=part
      const dx=x-part.x,dz=z-part.z
      const forward=dx*tx+dz*tz
      let px:number,pz:number,along:number
      if (radius) {
        const radial=turn*(dz*tx-dx*tz)
        if (forward<=0 || radial<=0) continue
        const factor=radius/Math.sqrt(dx*dx+dz*dz)
        px=part.x+dx*factor
        pz=part.z+dz*factor
        along=radius*Math.atan2(forward,radial)
      } else {
        along=Math.max(0,Math.min(part.size,forward))
        px=part.x+along*tx
        pz=part.z+along*tz
      }
      const d=(x-px)**2+(z-pz)**2
      if (d<distanceSquared) {
        nearestX=px
        nearestZ=pz
        distanceSquared=d
        meters=part.start+along
      }
    }
    return {x:nearestX,z:nearestZ,distanceSquared,meters}
  }

  // Arcade grip determines lateral acceleration (v²/r). Work backwards from
  // each corner using v² = vCorner² + 2ad to brake only as far as needed.
  function assistedSpeed(progress:number,run:Run,boosting=run.boosting) {
    const topSpeed=MAX_KMH/3.6
    if(boosting)return topSpeed
    const position=lapMeters(progress)
    const grip=corneringGrip(run)
    const braking=run.braking*0.72
    let targetSquared=topSpeed**2
    for (const bend of bends) {
      const ahead=position>=bend.start && position<=bend.start+bend.size
        ? 0 : lapMeters(bend.start-position)
      targetSquared=Math.min(targetSquared,grip*bend.radius+2*braking*ahead)
    }
    return Math.sqrt(targetSquared)
  }

  // Keyboard input is binary. With the key held into a bend, use the local
  // curvature for full lock and gently correct for understeer or oversteer.
  // The player still chooses when to turn, straighten or countersteer.
  function cornerRate(run:Run,progress:number,normal:number) {
    if (run.speed<10 || Math.abs(run.steer)<0.7) return normal
    const position=lapMeters(progress)
    const curve=bends.find(b=>b.turn*run.steer>0 && position>=b.start-6 && position<=b.start+b.size+5)
    if (!curve) return normal
    const line=circuitPoint(position)
    const lateral=(run.x-line.x)*line.tangentZ-(run.distance-line.z)*line.tangentX
    const angle=Math.atan2(line.tangentX,line.tangentZ)-run.heading
    const error=Math.atan2(Math.sin(angle),Math.cos(angle))
    const rate=run.speed/curve.radius
    const remaining=curve.start+curve.size-position
    const taper=Math.min(1,Math.max(0,remaining/(run.speed*(0.30+0.13*driftIntensity(run)))))
    const correction=3*error-0.05*lateral
    const guided=curve.turn*Math.max(0,Math.min(rate*1.8,rate*taper+curve.turn*correction))
    const blend=Math.min(1,(Math.abs(run.steer)-0.7)/0.25)
    return normal+(guided-normal)*blend
  }

  return {length,sections,bends,circuitPoint,projectOntoTrial,lapMeters,assistedSpeed,cornerRate}
}
export type Path=ReturnType<typeof createPath>

// Racing and collision coordinates stay continuous while each half of a
// straight fans out into its own carriageway and returns to the main road.
export function dividedRoad<F extends {start:number,end:number,spread:number,ease:number}>(path:Path,forks:F[]){
  const smooth=(x:number)=>x<0?0:x>1?1:x*x*(3-2*x)
  const forkAt=(m:number)=>forks.find(f=>m>=f.start && m<f.end)
  function separation(m:number){
    const f=forkAt(m)
    return f?f.spread*smooth(Math.min(m-f.start,f.end-m)/f.ease):0
  }
  function forkYaw(m:number,deck:number){
    return deck?Math.atan(deck*(separation(m+.5)-separation(m-.5))):0
  }
  function forkPoint(m:number,side:number,deck:number){
    return path.circuitPoint(m,side+deck*separation(m))
  }
  return {forkAt,separation,forkYaw,forkPoint}
}
