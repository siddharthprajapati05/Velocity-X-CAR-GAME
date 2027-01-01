import { names,type Track } from './tracks.ts'
import { circuitOutline } from './minimap.ts'
import { createCareer } from './career.ts'
import { stages, numberText, type Challenge } from './progress.ts'

const previews={
  multiplayer:{
    name:'Multiplayer',setting:'Lobby size',unit:'players',
    rule:'Choose how many drivers can join the race.',
    choices:['2–5','5–8','8–10','10–12'],
    detail:(choice:string)=>'Minimum '+choice.split('–')[0]+' drivers. Up to '+choice.split('–')[1]+' can join.',
  },
  drift:{
    name:'Drift Rush',setting:'Score target',unit:'points',
    rule:'Hold Space and steer above 30 km/h. Link slides within 3 seconds for up to ×5. A barrier hit breaks your combo.',
    choices:['30,000','35,000','45,000','55,000'],
    detail:(choice:string)=>{
      const target=Number(choice.replace(',',''))
      return 'Bronze '+choice+'  ·  Silver '+numberText(target*1.25)+'  ·  Gold '+numberText(target*1.5)
    }
  },
  elimination:{
    name:'Elimination',setting:'Elimination interval',unit:'seconds',
    rule:'Six drivers start together. The last remaining driver wins.',
    choices:['15','20','25','30'],
    detail:(choice:string)=>'Every '+choice+' seconds, the driver in last place is eliminated.'
  },
  speed:{
    name:'Speed Trap',setting:'Checkpoint count',unit:'checkpoints',
    rule:'Save your nitro for the speed cameras. Highest combined speed wins.',
    choices:['3','5','7','9'],
    detail:(choice:string)=>'Your speeds at all '+choice+' checkpoints count towards your total.'
  }
}
type Preview=keyof typeof previews
type EventMode='race'|'trial'|Preview
type Page='career'|'home'|'garage'|'modes'|'maps'|Preview
const el=(id:string)=>document.getElementById(id)!
const buttons=(selector:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector))

export function createMenu(){
  let page:Page='home'
  let busy=false
  const choices=new Map<Preview,number>()
  const dialog=el('controls') as HTMLDialogElement
  const maps=buttons('.mapGrid button')
  const playButtons=buttons('[data-play]')
  const defaultMap=maps.find(button=>button.dataset.map==='alpine')??maps[0]
  const poster=el('mapPoster')
  const outline=el('mapOutline')
  const motion=window.matchMedia?.('(prefers-reduced-motion: no-preference)')
  const start=el('startEvent') as HTMLButtonElement
  let mode:EventMode='race'
  let mapParent:Page='modes'
  let carReady=false

  const career=createCareer(index=>menu.onCar(index),index=>{
    if(page!=='career' || dialog.open || busy || !carReady)return
    const stage=stages[index]
    menu.onStart(!stage.target,stage.city?'new-york':'alpine',{stage:index,target:stage.target})
  })
  function updateStart(){
    const ready=carReady && !busy
    career.ready(ready)
    for(const button of playButtons)button.disabled=!ready
    const available=Object.hasOwn(names,poster.dataset.map??'')
    const playable=available && (mode==='race'||mode==='trial'||mode==='drift'||mode==='elimination')
    start.hidden=!playable
    start.disabled=!playable || !ready
    el('mapNote').hidden=playable
    el('mapNote').textContent=available?'Mode preview only':'Map preview only'
  }
  function selectMap(button:HTMLButtonElement){
    if(busy || button.hidden)return
    for(const item of maps)item.setAttribute('aria-pressed',String(item===button))
    const track=button.dataset.map!
    const changed=track!==poster.dataset.map
    poster.dataset.map=track
    el('mapRegion').textContent=button.dataset.region!
    el('mapName').textContent=button.textContent
    el('mapDetail').textContent=button.dataset.detail!
    if(button.dataset.preview)outline.setAttribute('hidden','')
    else if(changed){
      const {road,finish}=circuitOutline(track as Track)
      outline.removeAttribute('hidden')
      el('outlineRoad').setAttribute('d',road)
      el('outlineStart').setAttribute('cx',String(finish.x))
      el('outlineStart').setAttribute('cy',String(finish.y))
    }
    if(changed && motion?.matches){
      el('posterScene').animate([{transform:'scale(1.06)',opacity:.6},{transform:'none',opacity:1}],{duration:450,easing:'ease-out'})
      if(!button.dataset.preview)el('outlineRoad').animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:650,easing:'ease-out'})
    }
    updateStart()
  }
  function setMode(id:EventMode){
    if(busy)return
    mode=id
    const standard=id==='race'||id==='trial'
    el('mapSwitch').hidden=!standard
    el('mapEvent').hidden=standard
    el('mapRace').setAttribute('aria-pressed',String(id==='race'))
    el('mapTrial').setAttribute('aria-pressed',String(id==='trial'))
    el('mapMode').textContent=standard?(id==='race'?'Quick Play':'Time Trial'):previews[id].name
    el('mapSetup').textContent=standard?(id==='race'?'5 opponents':'Solo lap'):el('summaryTitle').textContent
    el('startLabel').textContent=id==='race'?'Start race':id==='drift'?'Start Drift Rush':id==='elimination'?'Start Elimination':'Start time trial'
    updateStart()
  }
  el('mapRace').onclick=()=>setMode('race')
  el('mapTrial').onclick=()=>setMode('trial')
  function openMaps(id:EventMode){
    if(busy || dialog.open || page==='maps' || document.body.classList.contains('driving'))return
    mapParent=page
    el('mapReturn').textContent=page==='home'?'Home':page==='garage'?'Garage':page==='modes'?'Game modes':page==='career'?'Career':previews[page].name
    setMode(id)
    selectMap(defaultMap)
    show('maps')
  }
  for(const item of maps){
    if(!Object.hasOwn(names,item.dataset.map!)){
      item.dataset.preview='true'
      item.setAttribute('aria-label',item.textContent+' (map preview only)')
    }else item.dataset.distance=item.dataset.detail!.split(' · ')[0]
    item.onclick=()=>selectMap(item)
  }
  for(const button of playButtons)button.onclick=()=>openMaps(button.dataset.play as EventMode)
  el('browseMaps').onclick=()=>openMaps(page as Preview)
  el('mapBack').onclick=()=>show(mapParent)
  start.onclick=()=>{
    if(page!=='maps' || start.disabled || dialog.open)return
    const challenge=mode==='drift'?{target:Number(previews.drift.choices[choices.get('drift')??0].replace(',',''))}:
      mode==='elimination'?{interval:Number(previews.elimination.choices[choices.get('elimination')??0])}:undefined
    menu.onStart(mode==='race'||mode==='elimination',poster.dataset.map as Track,challenge)
  }
  function configure(id:Preview){
    const mode=previews[id]
    const multiplayer=id==='multiplayer'
    el('modeName').textContent=mode.name
    el('settingTitle').textContent=mode.setting
    el('modeRule').textContent=mode.rule
    el('modeBadge').textContent=id==='drift'?'Solo lap':id==='elimination'?'6 drivers':'Preview'
    el('previewNote').textContent=id==='elimination'?'Keep racing across the lap line. Only the countdown decides who goes out.':id==='drift'?'Finish the lap to earn a medal. Your best score is saved for each car and track.':multiplayer?'Lobby preview only. Online matchmaking is unavailable.':'Setup preview only. This event is not playable yet.'
    const options=el('options')
    const seats=el('seats')
    seats.hidden=!multiplayer
    function choose(index:number){
      choices.set(id,index)
      const choice=mode.choices[index]
      const maximum=multiplayer?Number(choice.split('–')[1]):0
      Array.from(options.children).forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)))
      el('summaryTitle').textContent=choice+' '+mode.unit
      el('summaryText').textContent=mode.detail(choice)
      seats.replaceChildren()
      if(multiplayer)for(let i=0;i<12;i++){
        const seat=document.createElement('span')
        seat.className=i<maximum?'available':''
        seat.textContent=String(i+1).padStart(2,'0')
        seats.append(seat)
      }
    }
    options.replaceChildren()
    mode.choices.forEach((choice,i)=>{
      const button=document.createElement('button')
      button.textContent=choice+' '+mode.unit
      button.onclick=()=>choose(i)
      options.append(button)
    })
    choose(choices.get(id)??0)
  }
  function show(next:Page){
    if(busy || document.body.classList.contains('driving'))return
    page=next
    el('career').hidden=next!=='career'
    if(next==='career')career.open()
    const preview=next!=='career' && next!=='home' && next!=='garage' && next!=='modes' && next!=='maps'
    if(preview)configure(next)
    document.body.dataset.page=next
    el('modes').hidden=next!=='modes'
    el('maps').hidden=next!=='maps'
    el('preview').hidden=!preview
    for(const tab of buttons('.tabs button')){
      if(tab.dataset.go===(preview?'modes':next))tab.setAttribute('aria-current','page')
      else tab.removeAttribute('aria-current')
    }
    window.scrollTo(0,0)
    const heading=document.querySelector<HTMLElement>(preview?'#modeName':next==='home'?'.homeHero h2':next==='garage'?'#info h1':'#'+next+' h2')!
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
    menu.onChange()
  }
  for(const button of buttons('[data-go]'))button.onclick=()=>button.dataset.go==='maps'?openMaps('race'):show(button.dataset.go as Page)
  el('homeKeys').onclick=el('keys').onclick=()=>{if(!busy)dialog.showModal()}
  dialog.onclick=event=>{if(event.target===dialog)dialog.close()}
  window.addEventListener('keydown',event=>{
    if(document.body.classList.contains('driving') || dialog.open || event.repeat || busy)return
    if(event.key==='Escape' && page!=='home'){
      event.preventDefault()
      if(page==='career' && !el('fleet').hidden){
        el('fleetToggle').click()
        return
      }
      show(page==='maps'?mapParent:page==='modes'||page==='garage'?'home':'modes')
    }else if((page==='maps' || page==='career') && event.key==='Enter' && !(event.target instanceof HTMLButtonElement)){
      event.preventDefault()
      if(page==='maps')start.click()
      else if(el('fleet').hidden)el('careerStart').click()
    }
  })
  const menu={
    show,openMaps,
    get page(){return page},
    get inStudio(){return page==='home'||page==='garage'},
    get blocked(){return busy||dialog.open},
    onChange:()=>{},
    onCar:(_index:number)=>{},
    onStart:(_race:boolean,_track:Track,_challenge?:Challenge)=>{},
    setBusy(value:boolean){busy=value;el('career').inert=value;updateStart()},
    setCar(name:string){
      for(const label of document.querySelectorAll('[data-car]'))label.textContent=name
    },
    ready(enabled:boolean){carReady=enabled;updateStart()}
  }
  return menu
}
