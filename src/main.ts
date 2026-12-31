import { configureGraphics, resolution } from './graphics.ts'
import { names, type Track } from './tracks'
import { vehicleLights } from './vehicle-lights'
import { homeView, previewPitch, previewYaw, showCabin, showroomWindows } from './showroom'
import { progress, stages, type Challenge } from './progress'
import { createMenu } from './menu'
import type { createTestDrive, ReturnPage } from './test-drive'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { gridAssets, loadCar, release } from './models'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import cars, { homeIndex } from './collection.ts'
import { createPainter, palette, paintShades, savedPaint, savePaint, type Paint, type PaintZone, type Finish } from './paint'
import './style.css'
import './menu.css'
import './home.css'

const menu=createMenu()

const el = (id: string) => document.getElementById(id)!
const nav = document.querySelector('nav')!
const canvas = document.querySelector('canvas')!
function garage() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const garageLight = pmrem.fromScene(room, 0.04).texture
  showroomWindows(room)
  const homeLight = pmrem.fromScene(room, 0.025).texture
  scene.environment = homeLight
  scene.environmentIntensity = 0.83
  room.dispose()
  pmrem.dispose()

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const key = new T.DirectionalLight(0xfff4e8, 2)
  key.position.set(-4, 8, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.012
  const ground = new T.Mesh(new T.PlaneGeometry(30,30), new T.ShadowMaterial({opacity:0.19}))
  ground.rotation.x = -Math.PI/2
  ground.receiveShadow = true
  const contact = document.createElement('canvas')
  contact.width = contact.height = 128
  const ctx = contact.getContext('2d')!
  const fade = ctx.createRadialGradient(64,64,0,64,64,64)
  fade.addColorStop(0,'rgba(13,21,31,0.55)')
  fade.addColorStop(0.53,'rgba(13,21,31,0.31)')
  fade.addColorStop(1,'rgba(13,21,31,0)')
  ctx.fillStyle = fade
  ctx.fillRect(0,0,128,128)
  const shade = new T.Mesh(new T.PlaneGeometry(3.9,6.5), new T.MeshBasicMaterial({
    transparent:true, map:new T.CanvasTexture(contact), depthWrite:false
  }))
  shade.rotation.x = -Math.PI/2
  shade.position.y = 0.002
  const rim=new T.DirectionalLight(0xc8dcff,1.55)
  rim.position.set(3,4,-3)
  scene.add(key,rim,ground,shade)
  const camera = new T.PerspectiveCamera(23.5,1,0.1,80)
  const controls = new OrbitControls(camera,canvas)
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI/2 - 0.035
  controls.autoRotateSpeed = 2.1
  let current = -1
  let active: Awaited<ReturnType<typeof loadCar>> | undefined
  let restoreCabin:(()=>void) | undefined
  let selection:AbortController|undefined
  let dirty = true
  const courses={
    japan:()=>import('./japan/load').then(m=>m.loadJapan(renderer)),
    caldera:()=>import('./caldera/load').then(m=>m.loadCaldera(renderer)),
    harbor:()=>import('./harbor/load').then(m=>m.loadHarbor(renderer)),
    desert:()=>import('./desert/load').then(m=>m.loadDesert(renderer)),
    'new-york':()=>import('./nyc/load').then(m=>m.loadNewYork(renderer)),
    alpine:()=>import('./trial-course').then(m=>m.loadTrialCourse(renderer))
  }
  let showroomLamps:ReturnType<typeof vehicleLights> | undefined
  let lightsOn=true
  function switchLights(enabled:boolean){
    lightsOn=enabled
    el('lights').setAttribute('aria-pressed',String(enabled))
    el('homeLights').setAttribute('aria-pressed',String(enabled))
    showroomLamps?.update(enabled,false)
    dirty=true
  }
  el('homeLights').onclick=el('lights').onclick=()=>switchLights(!lightsOn)

  const paintPanel=el('paint') as HTMLFieldSetElement
  function showSpecs(visible:boolean){
    el('showSpecs').setAttribute('aria-pressed',String(visible))
    el('showPaint').setAttribute('aria-pressed',String(!visible))
    el('specs').inert=!visible
    paintPanel.inert=visible
  }
  el('showSpecs').onclick=()=>showSpecs(true)
  el('showPaint').onclick=()=>showSpecs(false)

  const swatches=el('swatches')
  const colorPicker=el('custom') as HTMLInputElement
  const shadePicker=el('paintShade') as HTMLInputElement
  const restore=el('restore') as HTMLButtonElement
  const finishes=el('finishes').querySelectorAll('button')
  const zones={body:el('paintBody'),accent:el('paintAccent')}
  let zone:PaintZone='body'
  let painter:ReturnType<typeof createPainter>
  let paint:Paint|null=null
  const colors=palette.map(([name,color,deep,highlight])=>{
    const button=document.createElement('button')
    button.style.setProperty('--paint',`linear-gradient(155deg,${highlight} 8%,${color} 48%,${deep} 95%)`)
    button.title=name
    button.setAttribute('aria-label',name)
    button.onclick=()=>setPaint({color,finish:paint?.finish??'gloss'})
    swatches.insertBefore(button,colorPicker.parentElement)
    return button
  })
  function selectZone(next:PaintZone){
    zone=next
    zones.body.setAttribute('aria-pressed',String(zone==='body'))
    zones.accent.setAttribute('aria-pressed',String(zone==='accent'))
    el('paintArea').textContent=zone==='body'?'Body color':painter?.accent?.label??'Accents'
    colorPicker.setAttribute('aria-label','Custom '+zone+' color')
    el('restoreLabel').textContent=zone==='body'?'Restore body':'Restore accents'
    setPaint(savedPaint(cars[current].id,zone),false)
  }
  zones.body.onclick=()=>selectZone('body')
  zones.accent.onclick=()=>selectZone('accent')
  function setPaint(value:Paint|null,save=true) {
    paint=value
    const target=zone==='body'?painter:painter?.accent
    const color=value?.color??target?.factoryColor??'#ffffff'
    zones[zone].style.setProperty('--color',color)
    const match=palette.findIndex(([,hex])=>hex===color)
    colors.forEach((button,i)=>button.setAttribute('aria-pressed',String(!!paint && i===match)))
    finishes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.finish===paint?.finish)))
    colorPicker.parentElement!.classList.toggle('selected',!!paint && match<0)
    if (colorPicker.value!==color) colorPicker.value=color
    const [deep,highlight]=paintShades(color)
    const shade=value?.shade??0
    shadePicker.value=String(shade)
    shadePicker.style.setProperty('--tones',`linear-gradient(to right,${deep},${color},${highlight})`)
    shadePicker.setAttribute('aria-valuetext',shade===0?'Base':Math.abs(shade)+(shade<0?' darker':' lighter'))
    el('colorName').textContent=!value?'Original':match<0?color.toUpperCase():palette[match][0]
    restore.disabled=!value
    target?.apply(value)
    if (save) savePaint(cars[current].id,value,zone)
    dirty=true
  }
  finishes.forEach(button=>button.onclick=()=>setPaint({
    color:paint?.color??colorPicker.value,shade:paint?.shade,finish:button.dataset.finish as Finish
  }))
  shadePicker.oninput=()=>setPaint({color:colorPicker.value,finish:paint?.finish??'gloss',shade:shadePicker.valueAsNumber})
  colorPicker.oninput=()=>setPaint({color:colorPicker.value,finish:paint?.finish??'gloss'})
  colorPicker.onchange=()=>colorPicker.blur()
  restore.onclick=()=>setPaint(null)
  const title=document.querySelector('h1')!
  const homeLabel=document.querySelector<HTMLElement>('.homeCar [data-car]')!
  function fitTitle() {
    if(menu.page==='home' && homeLabel.offsetWidth){
      const space=homeLabel.parentElement!.clientWidth*.9
      homeLabel.style.setProperty('--fit',String(Math.min(1,space/homeLabel.offsetWidth)))
    }
    const width=el('info').clientWidth
    if (width && title.offsetWidth) title.style.transform='scaleX('+Math.min(1,width*1.05/title.offsetWidth)+')'
  }
  void document.fonts.ready.then(fitTitle)

  const graphics=configureGraphics(resize)
  let driving = false
  const home=homeView(canvas,scene,camera,()=>!driving && menu.page==='home' && !!active)
  const tiles=document.querySelectorAll<HTMLButtonElement>('.homeTiles button[data-go]')
  function refreshTiles(){
    const details:Record<string,string>={
      garage:cars.length+' cars',modes:'Choose mode',maps:Object.keys(names).length+' circuits',
      career:progress.cleared+' / '+stages.length+' complete'
    }
    for(const tile of tiles)tile.querySelector('span')!.dataset.detail=details[tile.dataset.go!]
  }
  refreshTiles()
  for(const tile of tiles){
    tile.onpointermove=event=>{
      if(event.pointerType!=='mouse')return
      const rect=tile.getBoundingClientRect()
      const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height
      tile.style.setProperty('--tilt-x',(0.5-y)*6+'deg')
      tile.style.setProperty('--tilt-y',(x-0.5)*6+'deg')
      tile.style.setProperty('--glint',x*100+'% '+y*100+'%')
    }
  }
  let openingTrial = false
  const drives=new Map<Track,ReturnType<typeof createTestDrive>>()
  let track:Track='alpine'
  let test:ReturnType<typeof createTestDrive> | undefined
  const hud = el('hud')
  function changeView(on:boolean,back:ReturnPage='garage') {
    driving=on
    if(on){
      restoreCabin?.()
      restoreCabin=undefined
    }else if(active){
      restoreCabin=showCabin(active.car,cars[current].id)
    }
    renderer.toneMapping=on && track==='desert'?T.NeutralToneMapping:T.NoToneMapping
    renderer.toneMappingExposure=1
    document.body.classList.toggle('driving',on)
    hud.hidden=!on
    if(!on)menu.show(back)
    resize()
  }
  async function begin(race:boolean,selectedTrack:Track,challenge?:Challenge) {
    if(challenge?.stage!==undefined && cars[current]?.id!==progress.selected)return
    if (!active || driving || openingTrial || menu.blocked) return
    const car = active
    openingTrial = true
    menu.setBusy(true)
    menu.ready(false)
    track=selectedTrack
    el('menuStatus').textContent = 'Loading '+names[track]+'…'
    try {
      test=drives.get(track)
      if(!test){
        const [{createTestDrive},circuit]=await Promise.all([import('./test-drive'),courses[track]()])
        test=createTestDrive(scene,(enabled,back)=>{switchLights(enabled);changeView(false,back)},circuit,graphics)
        drives.set(track,test)
      }
      if (active === car) {
        el('menuStatus').textContent = ''
        void test.start(cars[current].catalogIndex,car,race?gridAssets():undefined,lightsOn,challenge)
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        changeView(true)
      }
    } catch (error) {
      console.error(error)
      if (active === car) el('menuStatus').textContent = 'Could not open the circuit. Try again.'
    } finally {
      openingTrial = false
      menu.setBusy(false)
      menu.ready(!!active)
    }
  }
  menu.onStart=begin
  menu.onCar=select
  window.addEventListener('blur',()=>{ if(driving) test?.pause() })
  window.addEventListener('keyup',event=>{ if(driving) test?.key(event) })

  function reset(side = false) {
    const height = active?.height ?? 1.4
    const longitudinal=active?.longitudinal??1
    const baseDistance=7.95, widthDistance=12.9/camera.aspect
    const distance=Math.max(baseDistance+Math.max(0,height-1.3)*1.9,widthDistance*longitudinal)
    fitTitle()
    controls.target.set(0,height*0.5,0)
    controls.minDistance = 4.2
    controls.maxDistance = distance*1.8
    if(menu.page==='home'){
      dirty=true
      return
    }
    camera.zoom=1
    camera.updateProjectionMatrix()
    const direction = side ? new T.Vector3(-1,0.055,0).normalize()
      : new T.Vector3().setFromSphericalCoords(1,Math.PI/2-previewPitch,previewYaw(cars[current]?.id))
    camera.position.copy(controls.target).addScaledVector(direction,distance)
    if (controls.enabled) controls.update()
    else camera.lookAt(controls.target)
    dirty = true
  }
  function resize() {
    controls.enabled=!driving && menu.page==='garage'
    canvas.setAttribute('aria-label',driving?names[track]:controls.enabled?
      '3D car preview. Drag to rotate or scroll to zoom.':'Drag to rotate the selected car. Press H to toggle headlights.')
    const { clientWidth:w, clientHeight:h } = canvas
    if(!w||!h)return
    const scale=resolution(w,h,graphics.quality)
    renderer.setPixelRatio(Math.min(devicePixelRatio,driving?scale:2))
    renderer.setSize(w,h,false)
    if (driving) return test?.invalidate()
    const onHome=menu.page==='home'
    scene.environment=onHome?homeLight:garageLight
    scene.environmentIntensity=onHome ? .72 : .83
    // The lit car stays stationary while the Home camera travels around it.
    key.shadow.autoUpdate=!onHome
    key.shadow.needsUpdate=true
    camera.setViewOffset(w,h,w*.025,0,w,h)
    reset()
  }
  controls.addEventListener('change',()=>{dirty=true})
  menu.onChange=()=>{
    if(menu.page==='home')refreshTiles()
    else home.hide()
    if(!menu.inStudio)return
    resize()
    const selected=nav.children[current] as HTMLElement
    if(menu.page==='garage' && selected)nav.scrollLeft=selected.offsetLeft-(nav.clientWidth-selected.clientWidth)/2
  }
  window.addEventListener('resize',resize)
  canvas.addEventListener('webglcontextrestored',resize)
  resize()

  // Finish a pending decode before starting the latest requested car.
  async function showSelected() {
    if (selection) return
    while (!active) {
      const requested = current
      selection=new AbortController()
      try {
        const model = await loadCar(cars[requested].catalogIndex,selection.signal)
        if (requested !== current) {
          release(model.car)
          continue
        }
        painter=createPainter(model.car,cars[requested].id,model.height)
        paintPanel.disabled=!painter
        el('paintZones').hidden=!painter?.accent
        if(painter?.accent){
          const accent=savedPaint(cars[requested].id,'accent')
          painter.accent.apply(accent)
          zones.accent.style.setProperty('--color',accent?.color??painter.accent.factoryColor)
        }
        selectZone('body')
        active = model
        menu.ready(!openingTrial)
        scene.add(model.car)
        restoreCabin=showCabin(model.car,cars[requested].id)
        home.setCar(model.car,model.height,cars[requested].id)
        key.shadow.needsUpdate=true
        shade.scale.y=model.longitudinal
        showroomLamps=vehicleLights(scene,cars[requested].id)
        switchLights(lightsOn)
        ground.visible = shade.visible = true
        el('menuStatus').textContent = ''
        reset()
      } catch (error) {
        if (selection.signal.aborted || requested !== current) continue
        console.error(error)
        el('menuStatus').textContent = 'Could not load this model. Select it again to retry.'
        break
      }
    }
    selection=undefined
  }

  function select(index:number) {
    const next = (index+cars.length)%cars.length
    if (current === next && active) return
    if (driving || openingTrial) return
    if(current!==next)selection?.abort()
    showroomLamps?.dispose()
    showroomLamps=undefined
    painter?.dispose()
    painter=undefined
    paintPanel.disabled=true
    home.hide()
    restoreCabin?.()
    restoreCabin=undefined
    if (active) release(active.car)
    active = undefined
    menu.ready(false)
    current = next
    const {name,role,specs} = cars[current]
    const [maker,...model]=name.split(' ')
    menu.setCar(name)
    title.textContent=model.join(' ')
    el('meta').textContent=maker
    el('homeMaker').textContent=maker
    el('homeModel').textContent=title.textContent
    el('edition').hidden=!role
    el('edition').textContent=role
    el('specSpeed').textContent=String(Math.round(specs.topSpeed))
    el('specSprint').textContent=specs.sprint.toFixed(2)
    el('specNitro').textContent=`${specs.nitroSpeed} km/h · ${specs.nitroSeconds} s`
    el('specBraking').textContent=specs.stoppingDistance.toFixed(1)+' m'
    el('specGrip').textContent=specs.grip.toFixed(2)+' g'
    el('specEngine').textContent=specs.cylinders+' cylinders'
    el('specGears').textContent=specs.gears+'-speed auto'
    selectZone('body')
    fitTitle()
    el('count').textContent = `${String(current+1).padStart(2,'0')} / ${cars.length}`
    Array.from(nav.children).forEach((button,i)=>button.setAttribute('aria-current',String(i===current)))
    const selected = nav.children[current] as HTMLElement
    nav.scrollTo({left:selected.offsetLeft-(nav.clientWidth-selected.clientWidth)/2,behavior:'smooth'})
    el('menuStatus').textContent = 'Loading model…'
    ground.visible = shade.visible = false
    dirty = true
    void showSelected()
  }

  cars.forEach(({name,thumbnail},i)=>{
    const button = document.createElement('button')
    const picture = document.createElement('span')
    picture.className = 'thumbnail'
    picture.style.backgroundPosition = thumbnail
    const label=document.createElement('span')
    label.className='vehicle'
    label.textContent=name
    button.append(picture,label)
    button.onclick = ()=>select(i)
    nav.append(button)
  })
  el('homePrev').onclick = el('prev').onclick = ()=>select(current-1)
  el('homeNext').onclick = el('next').onclick = ()=>select(current+1)
  // Pointer clicks leave race shortcuts available. Keyboard focus keeps
  // native Enter/Space activation for paint, view and collection controls.
  document.addEventListener('click',event=>{
    if (event.detail && event.target instanceof Element) event.target.closest('button')?.blur()
  })
  window.addEventListener('keydown',event=>{
    if (driving) {
      test?.key(event)
      return
    }
    if (menu.blocked || event.metaKey || event.ctrlKey || event.altKey) return
    if(!menu.inStudio && menu.page!=='modes')return
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLAnchorElement) return
    if (event.code==='Enter' && event.target instanceof HTMLButtonElement) return
    if ((event.code==='Enter' || event.code==='KeyT') && !event.repeat) {
      event.preventDefault()
      if(menu.page==='home' && event.code==='Enter')menu.show('modes')
      else menu.openMaps(event.code==='Enter'?'race':'trial')
    }
    if(!menu.inStudio)return
    if(event.code==='KeyH' && !event.repeat)switchLights(!lightsOn)
    if (event.key==='ArrowLeft') select(current-1)
    if (event.key==='ArrowRight') select(current+1)
  })
  el('rotate').onclick = ()=>{
    controls.autoRotate = !controls.autoRotate
    el('rotate').setAttribute('aria-pressed',String(controls.autoRotate))
  }
  el('reset').onclick = ()=>{
    controls.autoRotate=false
    el('rotate').setAttribute('aria-pressed','false')
    reset()
  }
  el('side').onclick = ()=>{
    controls.autoRotate = false
    el('rotate').setAttribute('aria-pressed','false')
    reset(true)
  }
  select(homeIndex)
  let previous = 0
  renderer.setAnimationLoop(time=>{
    const delta = Math.min(0.05,(time-previous)/1000)
    previous = time
    if (driving) {
      test!.frame(renderer,delta,canvas.clientWidth/canvas.clientHeight)
      return
    }
    if (!menu.inStudio)return
    if (controls.enabled && controls.autoRotate) controls.update(delta)
    if(menu.page==='home' && active){
      if(document.hidden || menu.blocked)return
      home.draw(renderer,delta,dirty,graphics.quality==='low')
    }else if(dirty)renderer.render(scene,camera)
    dirty = false
  })
}
try { garage() } catch (error) {
  document.querySelector('h1')!.textContent = 'Garage unavailable'
  el('menuStatus').textContent = 'Driving requires a WebGL 2 browser.'
  console.error(error)
}
