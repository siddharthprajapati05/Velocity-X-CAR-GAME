import { desert,roadPoint,splits,tunnelStart,tunnelEnd } from './desert/route.ts'
import type { Track } from './tracks.ts'
import type { Run } from './driving.ts'
import { manhattan, tunnels, forks, span } from './nyc/route.ts'
import { alpine, TUNNEL_LENGTH, TUNNEL_START } from './trial-route.ts'

// A fixed, uniformly scaled overhead view. At the start +Z is ahead and
// +X is to the driver's left. Sample the same curve used to build the road.
function projection(path:Pick<typeof alpine,'length'|'circuitPoint'>){
  const route=Array.from({length:path.length/4},(_,i)=>path.circuitPoint(i*4))
  const xs=route.map(p=>p.x), zs=route.map(p=>p.z)
  const left=Math.max(...xs),right=Math.min(...xs)
  const top=Math.max(...zs),bottom=Math.min(...zs)
  const scale=Math.min(100/(left-right),182/(top-bottom))

  function mapPoint(x:number,z:number) {
    return {x:66+((left+right)/2-x)*scale,y:107+((top+bottom)/2-z)*scale}
  }

  function point(x:number,z:number) {
    const p=mapPoint(x,z)
    return p.x+','+p.y
  }

  return {point,mapPoint,route}
}
const mountain=projection(alpine)
export const mapPoint=mountain.mapPoint
const element=(id:string)=>document.getElementById(id)!
function move(node:Element,x:number,y:number) {
  node.setAttribute('transform','translate('+x+' '+y+')')
}

export function createMinimap(track:Track='alpine') {
  const city=track==='new-york'
  const dunes=track==='desert'
  const {circuitPoint}=city?manhattan:dunes?desert:alpine
  const {point,mapPoint,route}=city?projection(manhattan):dunes?projection({length:8000,circuitPoint:m=>roadPoint(m)}):mountain
  element('mapRivals').replaceChildren?.()
  element('nearRivals').replaceChildren?.()
  const curve=(a:number,b:number,deck:-1|0|1)=>{
    const coords=[]
    for(let m=a;m<=b;m+=4){
      const p=roadPoint(m,deck*5.8,deck)
      coords.push(point(p.x,p.z))
    }
    return 'M'+coords.join('L')
  }
  element('mapRoute').setAttribute('d','M'+route.map(p=>point(p.x,p.z)).join('L')+'Z'+
    (dunes?splits.map(a=>curve(a,a+1000,-1)).join(''):''))
  const ranges=city?[...tunnels,...forks.map(a=>[a,a+span])]:[[TUNNEL_START,TUNNEL_START+TUNNEL_LENGTH]]
  element('mapTunnel').setAttribute('d',dunes?curve(tunnelStart,tunnelEnd,0):ranges.map(([a,b])=>{
    const start=circuitPoint(a),end=circuitPoint(b)
    return 'M'+point(start.x,start.z)+'L'+point(end.x,end.z)
  }).join(''))
  const finish=mapPoint(0,0)
  move(element('mapLine'),finish.x,finish.y)

  const player=element('mapPlayer'), heading=element('mapHeading')
  const nearby=element('nearby'), rangeLabel=element('nearRange')
  function dot(parent:Element,radius:number) {
    const marker=document.createElementNS('http://www.w3.org/2000/svg','circle')
    marker.setAttribute('r',String(radius))
    parent.appendChild(marker)
    return marker
  }
  const markers:{lap:SVGCircleElement,close:SVGCircleElement}[]=[]
  return (run:Run,rivals:{run:Run}[]=[])=>{
    const p=mapPoint(run.x,run.distance)
    move(player,p.x,p.y)
    heading.setAttribute('transform','rotate('+(-run.yaw*180/Math.PI)+')')
    while(markers.length<rivals.length){
      markers.push({lap:dot(element('mapRivals'),4.4),close:dot(element('nearRivals'),3.9)})
    }
    while(markers.length>rivals.length){
      const marker=markers.pop()!
      marker.lap.remove()
      marker.close.remove()
    }

    // Preserve exact world positions even across the lap seam, while
    // reversing or sliding laterally. Never spread dots to separate them.
    let nearest=Infinity
    for(const [i,{run:other}] of rivals.entries()){
      const pos=mapPoint(other.x,other.distance)
      move(markers[i].lap,pos.x,pos.y)
      nearest=Math.min(nearest,Math.hypot(other.x-run.x,other.distance-run.distance))
    }
    nearby.hidden=nearest>90
    if(nearby.hidden)return

    // The close-up faces forward with the player's car. Scale both axes
    // identically and keep the radius visible as the field spreads out.
    const range=Math.min(100,Math.max(20,nearest*1.6))
    const label=Math.round(range)+' m'
    if(rangeLabel.textContent!==label)rangeLabel.textContent=label
    const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
    for(const [i,{run:other}] of rivals.entries()){
      const dx=other.x-run.x,dz=other.distance-run.distance
      const marker=markers[i].close
      const inside=dx*dx+dz*dz<=range*range
      marker.style.display=inside?'':'none'
      if(inside)move(marker,(dz*sin-dx*cos)*50/range,-(dx*sin+dz*cos)*50/range)
    }
  }
}
