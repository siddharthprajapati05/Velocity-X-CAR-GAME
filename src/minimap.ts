import { setText, setHidden } from './hud.ts'
import { japan,crossings,crossingAt,forkPoint as fujiPoint } from './japan/route.ts'
import { caldera,gate,exit,forks as calderaForks,forkPoint,forkAt } from './caldera/route.ts'
import { harbor } from './harbor/route.ts'
import { desert,roadPoint,splits,span as desertSpan,tunnelStart,tunnelEnd } from './desert/route.ts'
import type { Track } from './tracks.ts'
import type { Run } from './driving.ts'
import { laneCenter, manhattan, tunnels, forks, span, type Deck } from './nyc/route.ts'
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

type Pickup={position:{x:number,z:number},color:number}
type Navigation={progress:number,yaw:number,overview:boolean,looping?:boolean,taken:ReadonlySet<number>}
const degrees=180/Math.PI

// Draw the road once in world metres. Move the entire layer under the player
// and project marker centres separately so the lightning bolts stay upright.
function createGPS(track:Track,items:Pickup[]){
  const dunes=track==='desert',city=track==='new-york'
  const path=track==='japan'?japan:track==='caldera'?caldera:track==='harbor'?harbor:dunes?desert:city?manhattan:alpine
  const divided=track==='japan'?fujiPoint:track==='caldera'?forkPoint:undefined
  const branches=track==='japan'?crossings:track==='caldera'?calderaForks:(dunes?splits:city?forks:[])
    .map(start=>({start,end:start+(dunes?desertSpan:span)}))
  const length=Math.round(path.length)
  function segment(start:number,end:number,deck:Deck){
    const coords=[]
    for(let m=start;m<=end;m+=5){
      const p=divided?divided(m,deck*5.8,deck):dunes?roadPoint(m,deck*5.8,deck):path.circuitPoint(m,city?laneCenter(m,deck):0)
      coords.push((-p.x).toFixed(2)+','+(-p.z).toFixed(2))
    }
    return 'M'+coords.join('L')
  }
  let road='',decks='',from=0
  for(const {start,end} of branches){
    road+=segment(from,start,0)
    from=end
    decks+=segment(start,end,-1)+segment(start,end,1)
  }
  element('gpsRoad').setAttribute('d',road+segment(from,length,0))
  element('gpsBranches').setAttribute('d',decks)
  const world=element('gpsWorld'),player=element('gpsHeading')
  const panel=element('mapWindow'),mode=element('mapModeLabel'),percent=element('mapPercent')
  panel.setAttribute('data-track',track)
  const label=element('turnLabel'),distance=element('turnDistance'),icon=element('turnIcon')
  const holder=element('gpsNitro')
  holder.replaceChildren?.()
  const bolts=items.map(({position,color})=>{
    const bolt=document.createElementNS('http://www.w3.org/2000/svg','path')
    bolt.setAttribute('d','M0 -8H5L1 -1H5L-4 8L-1 2H-5Z')
    bolt.setAttribute('stroke','#081325')
    bolt.setAttribute('stroke-width','1.5')
    bolt.setAttribute('stroke-linejoin','round')
    bolt.setAttribute('fill','#'+color.toString(16).padStart(6,'0'))
    holder.appendChild(bolt)
    return {position,bolt}
  })
  let lastMode:boolean|undefined,lastCue=''
  return (run:Run,rivals:{run:Run}[],markers:{gps:SVGCircleElement}[],nav:Navigation)=>{
    const {overview,yaw,taken}=nav
    if(lastMode!==overview){
      panel.className=overview?'mapWindow overview':'mapWindow'
      setText(mode,overview?'Circuit':'GPS')
      lastMode=overview
    }
    const m=run.result && !nav.looping?length:nav.progress
    setText(percent,Math.floor(Math.max(0,Math.min(1,m/length))*100)+'%')
    const upcoming=path.bends.find(b=>m<b.start+b.size)
    const next=upcoming??(nav.looping?path.bends[0]:undefined)
    const split=divided && branches.find(f=>m>=f.start-145 && m<f.start+12)
    const cue=split?'Split':next?(next.turn>0?'Left':'Right'):'Finish'
    if(lastCue!==cue){
      lastCue=cue
      setText(label,cue)
      icon.setAttribute('d',split?'M16 28V18L5 6M5 15V6H14M16 18L27 6M18 6H27V15':
        next?'M7 27V15Q7 10 12 10H27M20 3L27 10L20 17':'M6 28V5H26V19H6M16 5V19M6 12H26')
      icon.setAttribute('transform',cue==='Left'?'translate(32 0) scale(-1 1)':'')
    }
    const ahead=split?split.start-m:(next?.start??length)+(next && !upcoming?length:0)-m
    setText(distance,ahead<=0?(next?'Now':'0 m'):Math.ceil(ahead)+' m')
    if(overview)return

    const scale=.72,sin=Math.sin(yaw)*scale,cos=Math.cos(yaw)*scale
    world.setAttribute('transform',`translate(84 126) rotate(${yaw*degrees}) scale(${scale}) translate(${run.x} ${run.distance})`)
    player.setAttribute('transform',`rotate(${(yaw-run.yaw)*degrees})`)
    function place(node:SVGElement,x:number,z:number,removed=false){
      const dx=run.x-x,dz=run.distance-z
      const u=84+cos*dx-sin*dz,v=126+sin*dx+cos*dz
      const visible=!removed && u>=-8 && u<=176 && v>=-8 && v<=184
      const display=visible?'':'none'
      if(node.style.display!==display)node.style.display=display
      if(visible)move(node,u,v)
    }
    bolts.forEach(({position,bolt},i)=>place(bolt,position.x,position.z,taken.has(i)))
    rivals.forEach(({run:r},i)=>place(markers[i].gps,r.x,r.distance))
  }
}

// The selector and the live HUD share the same scale, finish line and alternate routes.
export function circuitOutline(track:Track){
  const city=track==='new-york'
  const dunes=track==='desert'
  const port=track==='harbor'
  const volcanic=track==='caldera'
  const fuji=track==='japan'
  const path=fuji?japan:volcanic?caldera:port?harbor:city?manhattan:dunes?desert:alpine
  const {point,mapPoint,route}=track==='alpine'?mountain:projection(dunes?{length:desert.length,circuitPoint:m=>roadPoint(m)}:path)
  const branches=fuji?crossings:volcanic?calderaForks:[]
  const splitPoint=fuji?fujiPoint:volcanic?forkPoint:roadPoint
  const curve=(a:number,b:number,deck:-1|0|1)=>{
    const coords=[]
    for(let m=a;m<=b;m+=4){
      const p=splitPoint(m,deck*5.8,deck)
      coords.push(point(p.x,p.z))
    }
    return 'M'+coords.join('L')
  }
  const road='M'+route.map((base,i)=>{
    const split=fuji?crossingAt(i*4):volcanic && forkAt(i*4)
    const p=split?splitPoint(i*4,5.8,1):base
    return point(p.x,p.z)
  }).join('L')+'Z'+(dunes?splits.map(a=>curve(a,a+1000,-1)).join(''):
    branches.map(f=>curve(f.start,f.end,-1)).join(''))
  const ranges=volcanic?[[gate,exit]]:port||fuji?[]:city?[...tunnels,...forks.map(a=>[a,a+span])]:[[TUNNEL_START,TUNNEL_START+TUNNEL_LENGTH]]
  const tunnel=dunes?curve(tunnelStart,tunnelEnd,0):ranges.map(([a,b])=>{
    const start=path.circuitPoint(a),end=path.circuitPoint(b)
    return 'M'+point(start.x,start.z)+'L'+point(end.x,end.z)
  }).join('')
  return {mapPoint,road,tunnel,finish:mapPoint(0,0)}
}

export function createMinimap(track:Track='alpine',items:Pickup[]=[]) {
  element('mapRivals').replaceChildren?.()
  element('nearRivals').replaceChildren?.()
  element('gpsRivals').replaceChildren?.()
  const gps=createGPS(track,items)
  const {mapPoint,road,tunnel,finish}=circuitOutline(track)
  element('mapRoute').setAttribute('d',road)
  element('mapTunnel').setAttribute('d',tunnel)
  move(element('mapLine'),finish.x,finish.y)

  const player=element('mapPlayer'), heading=element('mapHeading')
  const nearby=element('nearby'), rangeLabel=element('nearRange')
  function dot(parent:Element,radius:number) {
    const marker=document.createElementNS('http://www.w3.org/2000/svg','circle')
    marker.setAttribute('r',String(radius))
    parent.appendChild(marker)
    return marker
  }
  const markers:{lap:SVGCircleElement,close:SVGCircleElement,gps:SVGCircleElement}[]=[]
  return (run:Run,rivals:{run:Run}[]=[],nav?:Navigation)=>{
    const p=mapPoint(run.x,run.distance)
    move(player,p.x,p.y)
    heading.setAttribute('transform','rotate('+(-run.yaw*180/Math.PI)+')')
    while(markers.length<rivals.length){
      markers.push({lap:dot(element('mapRivals'),4.4),close:dot(element('nearRivals'),3.9),gps:dot(element('gpsRivals'),3.7)})
    }
    while(markers.length>rivals.length){
      const marker=markers.pop()!
      marker.lap.remove()
      marker.close.remove()
      marker.gps.remove()
    }
    if(nav)gps(run,rivals,markers,nav)

    // Preserve exact world positions even across the lap seam, while
    // reversing or sliding laterally. Never spread dots to separate them.
    let nearest=Infinity
    for(const [i,{run:other}] of rivals.entries()){
      const pos=mapPoint(other.x,other.distance)
      move(markers[i].lap,pos.x,pos.y)
      nearest=Math.min(nearest,Math.hypot(other.x-run.x,other.distance-run.distance))
    }
    setHidden(nearby,nearest>90)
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
