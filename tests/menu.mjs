import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {progress,starter} from '../src/progress.ts'
import {createMenu} from '../src/menu.ts'
import collection, {homeIndex} from '../src/collection.ts'
import catalog from '../src/catalog.ts'
import {carSpecs} from '../src/car-specs.ts'

test('menus start on the Aventador and browse all cars by increasing top speed',()=>{
  assert.equal(collection[homeIndex].id,'lamborghini-aventador')
  const expected=catalog.map(({id})=>({id,speed:carSpecs(id).topSpeed})).sort((a,b)=>a.speed-b.speed)
  assert.deepEqual(collection.map(car=>car.id),expected.map(car=>car.id))
  for(const {id,catalogIndex} of collection)assert.equal(catalog[catalogIndex].id,id)
})

function node(){
  return {
    dataset:{},attributes:{},children:[],style:{},
    focus(){},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},
    append(child){this.children.push(child)},replaceChildren(){this.children=[]},
    showModal(){this.open=true},close(){this.open=false}
  }
}

test('the offline menu navigates all pages and keeps previews separate from playable modes',()=>{
  const source=readFileSync('Zero Gravity.html','utf8')
  assert.ok(source.includes('<title>Zero Gravity</title>'))
  assert.ok(source.includes('rel="icon" type="image/svg+xml" href="data:image/svg+xml'))
  assert.ok(source.includes('aria-label="Zero Gravity home"><img src="data:image/svg+xml'))
  assert.ok(source.includes('aria-label="Zero Gravity home"'))
  assert.ok(source.includes('id="eventLabel">ZERO GRAVITY</b>'))
  const html=source.slice(source.lastIndexOf('<body'),source.indexOf('<template id=notices>'))
  assert.ok(!source.includes(readFileSync('ui/light-showroom-menu.png','base64')))
  assert.ok(source.includes(readFileSync('ui/waterfront-showroom.png','base64')))
  assert.ok(!source.includes(readFileSync('src/home-driver-standing.webp','base64')))
  assert.doesNotMatch(html,/id="skipEntry"/)
  const tiles=html.slice(html.indexOf('<section class="homeTiles"'),html.indexOf('<div id="studio"'))
  assert.match(tiles,/<button id="homeKeys"[^>]*aria-controls="controls"/)
  assert.deepEqual([...tiles.matchAll(/<button data-go="(\w+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)].map(m=>m.slice(1)),
    [['modes','Play'],['garage','Garage'],['maps','Maps'],['career','Career']])
  for(const id of ['garageDetail','mapsDetail','careerDetail','homeBalance','carIndex']){
    assert.ok(html.includes('id="'+id+'"'))
  }
  assert.doesNotMatch(html,/Featured track/)
  assert.match(html,/id="homeModel"/)
  const shortcuts=html.slice(html.indexOf('<div class="bindings"'),html.lastIndexOf('</section>'))
  assert.match(shortcuts,/<kbd>N<\/kbd> Nitro/)
  assert.match(shortcuts,/<kbd>V<\/kbd> Map/)
  assert.doesNotMatch(shortcuts,/<kbd>[RG]<\/kbd>/)
  assert.match(shortcuts,/<kbd>Esc<\/kbd> Pause/)
  const fields=new Map(Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>[m[1],node()]))
  const buttons=Array.from(html.matchAll(/<button[^>]*data-(go|play)="(\w+)"/g),m=>{
    const b=node()
    b.dataset[m[1]]=m[2]
    return b
  })
  const targets=buttons.filter(b=>b.dataset.go)
  const events=buttons.filter(b=>b.dataset.play)
  const maps=Array.from(html.matchAll(/<button data-map="([^"]+)" data-region="([^"]+)" data-detail="([^"]+)">([^<]+)<\/button>/g),([,map,region,detail,textContent])=>{
    return {...node(),dataset:{map,region,detail},textContent}
  })
  assert.deepEqual(maps.map(b=>b.dataset.map),['harbor','alpine','new-york','desert','caldera','japan','london','paris','dubai','rio'])
  const css=source.slice(source.indexOf('<style>'),source.indexOf('</style>'))
  const covers={harbor:'harbor-day',japan:'japan-sakura'}
  for(const {dataset:{map}} of maps){
    const path=map==='alpine'?'src/trial-assets/Textures/alps.jpg':'src/map-previews/'+(covers[map]??map)+'.jpg'
    assert.ok(css.includes(readFileSync(path,'base64')),map+' must be embedded in the offline menu')
  }
  assert.deepEqual(events.map(b=>b.dataset.play),['race','trial'])
  const tabs=targets.slice(1,6)
  const labels=Array.from(html.matchAll(/\bdata-car\b/g),()=>node())
  assert.ok(labels.length>0)
  const body={dataset:{page:'home'},classList:{contains:()=>false}}
  const query={'[data-go]':targets,'.tabs button':tabs,'[data-play]':events,'[data-car]':labels,'.mapGrid button':maps}
  globalThis.document={body,createElement:node,getElementById:id=>fields.get(id),querySelectorAll:s=>query[s],querySelector:node}
  let key
  globalThis.window={scrollTo(){},addEventListener:(type,handler)=>{if(type==='keydown')key=handler}}
  const esc=()=>key({key:'Escape',preventDefault(){}})
  const menu=createMenu()
  const launches=[]
  menu.onStart=(race,city,challenge)=>launches.push(challenge?[race,city,challenge]:[race,city])
  const start=fields.get('startEvent')
  const go=page=>targets.find(b=>b.dataset.go===page).onclick()
  menu.ready(false)
  assert.ok(events.every(b=>b.disabled))
  go('maps')
  assert.equal(menu.page,'maps')
  assert.equal(tabs[3].attributes['aria-current'],'page')
  assert.ok(start.disabled)
  esc()
  menu.ready(true)
  assert.ok(events.every(b=>!b.disabled))
  assert.equal(menu.page,'home')
  for(const [index,button] of maps.entries()){
    go('maps')
    button.onclick()
    assert.equal(fields.get('mapPoster').dataset.map,button.dataset.map)
    assert.equal(fields.get('mapSwitch').hidden,false)
    assert.equal(fields.get('mapRace').attributes['aria-pressed'],'true')
    assert.equal('hidden' in fields.get('mapOutline').attributes,index>=6)
    if(index<6)assert.match(fields.get('outlineRoad').attributes.d,/^M.+Z/)
    fields.get('mapTrial').onclick()
    assert.equal(fields.get('mapTrial').attributes['aria-pressed'],'true')
    assert.equal(fields.get('startLabel').textContent,'Start time trial')
    const before=launches.length
    start.onclick()
    if(index<6)assert.deepEqual(launches.at(-1),[false,button.dataset.map])
    else assert.equal(launches.length,before)
    esc()
    assert.equal(menu.page,'home')
  }
  for(const button of ['mapRace','mapTrial']){
    go('maps')
    fields.get(button).onclick()
    assert.equal(menu.page,'maps')
    start.onclick()
    assert.deepEqual(launches.at(-1),[button==='mapRace','alpine'])
    fields.get('mapBack').onclick()
    assert.equal(menu.page,'home')
  }
  menu.setCar('Test car')
  go('garage')
  assert.equal(body.dataset.page,'garage')
  go('modes')
  assert.ok(!menu.inStudio && !fields.get('modes').hidden)
  assert.ok(labels.every(l=>l.textContent==='Test car'))
  const tracks=maps.slice(0,6)
  assert.deepEqual(maps.filter(item=>item.dataset.preview),maps.slice(tracks.length))
  for(const button of events){
    const race=button.dataset.play==='race'
    button.onclick()
    assert.equal(menu.page,'maps')
    assert.equal(fields.get('mapMode').textContent,race?'Quick Play':'Time Trial')
    assert.equal(fields.get('mapPoster').dataset.map,'alpine')
    assert.deepEqual(maps.filter(m=>m.attributes['aria-pressed']==='true').map(m=>m.dataset.map),['alpine'])
    assert.ok(maps.every(map=>!map.hidden))
    const before=launches.length
    for(const track of tracks){
      track.onclick()
      assert.ok(!start.hidden && !start.disabled)
      start.onclick()
      assert.deepEqual(launches.at(-1),[race,track.dataset.map])
    }
    for(const city of maps.slice(tracks.length)){
      city.onclick()
      assert.equal(fields.get('mapPoster').dataset.map,city.dataset.map)
      assert.equal(fields.get('mapName').textContent,city.textContent)
      assert.equal(fields.get('mapRegion').textContent,city.dataset.region)
      assert.deepEqual(maps.filter(m=>m.attributes['aria-pressed']==='true'),[city])
      assert.ok(start.hidden && start.disabled)
      start.onclick()
    }
    tracks[1].onclick()
    menu.ready(false)
    start.onclick()
    assert.equal(launches.length,before+tracks.length)
    menu.ready(true)
    start.onclick()
    assert.equal(launches.length,before+tracks.length+1)
    assert.deepEqual(launches.at(-1),[race,'alpine'])
    esc()
    assert.equal(menu.page,'modes')
  }
  for(const id of ['multiplayer','elimination','speed','drift']){
    go(id)
    assert.equal(menu.page,id)
    assert.ok(fields.get('modes').hidden && !fields.get('preview').hidden)
    const choices=fields.get('options').children
    assert.equal(choices.length,4)
    for(const [i,choice] of choices.entries()){
      choice.onclick()
      assert.equal(choice.attributes['aria-pressed'],'true')
      assert.equal(fields.get('summaryTitle').textContent,choice.textContent)
      if(id==='drift'){
        const target=[30000,35000,45000,55000][i]
        const format=n=>n.toLocaleString('en-US')
        assert.equal(choice.textContent,format(target)+' points')
        assert.equal(fields.get('summaryText').textContent,
          'Bronze '+format(target)+'  ·  Silver '+format(target*1.25)+'  ·  Gold '+format(target*1.5))
      }
      if(id==='multiplayer'){
        assert.equal(choice.textContent,['2–5','5–8','8–10','10–12'][i]+' players')
        assert.equal(fields.get('seats').children.filter(c=>c.className==='available').length,[5,8,10,12][i])
      }else assert.equal(fields.get('seats').hidden,true)
    }
    fields.get('browseMaps').onclick()
    assert.equal(menu.page,'maps')
    assert.equal(fields.get('mapSwitch').hidden,true)
    assert.equal(fields.get('mapSetup').textContent,choices[3].textContent)
    const before=launches.length
    const visible=maps.filter(b=>!b.hidden)
    assert.deepEqual(visible,maps)
    assert.equal(fields.get('mapPoster').dataset.map,'alpine')
    if(id==='elimination'){
      assert.equal(fields.get('startLabel').textContent,'Start Elimination')
    }
    for(const [index,map] of visible.entries()){
      map.onclick()
      const playable=(id==='elimination' || id==='drift') && index<tracks.length
      assert.equal(start.hidden,!playable)
      assert.equal(start.disabled,!playable)
      start.onclick()
      if(playable && id==='elimination')assert.deepEqual(launches.at(-1),[true,map.dataset.map,{interval:30}])
      else if(playable)assert.deepEqual(launches.at(-1),[false,map.dataset.map,{target:55000}])
    }
    assert.equal(launches.length,before+(id==='elimination'||id==='drift'?tracks.length:0))
    esc()
    assert.equal(menu.page,id)
    assert.equal(fields.get('options').children[3].attributes['aria-pressed'],'true')
    esc()
    assert.equal(menu.page,'modes')
  }
  let chosen
  menu.onCar=i=>{chosen=i}
  go('career')
  assert.equal(tabs[4].attributes['aria-current'],'page')
  const rounds=fields.get('rounds'),fleet=fields.get('fleet')
  assert.equal(collection[chosen].id,starter)
  assert.equal(rounds.children.length,6)
  assert.deepEqual(rounds.children.map(b=>b.disabled),[false,true,true,true,true,true])
  fields.get('careerStart').onclick()
  assert.deepEqual(launches.at(-1),[true,'alpine',{stage:0,target:undefined}])
  progress.finish(0,starter,4,0)
  go('career')
  assert.equal(rounds.children[1].attributes['aria-pressed'],'true')
  fields.get('careerStart').onclick()
  assert.deepEqual(launches.at(-1),[false,'alpine',{stage:1,target:2500}])
  fields.get('fleetToggle').onclick()
  assert.equal(fleet.children.length,12)
  assert.ok(fleet.children.at(-1).disabled)
  assert.equal(collection[0].id,'toyota-supra')
  fleet.children[0].onclick()
  assert.equal(collection[chosen].id,'toyota-supra')
  assert.equal(fields.get('balance').textContent,'1,000 CR')
  assert.equal(fleet.hidden,true)
  esc()
  fields.get('keys').onclick()
  esc()
  assert.ok(menu.blocked && menu.page==='modes')
  fields.get('controls').close()
  esc()
  assert.equal(menu.page,'home')
  fields.get('homeKeys').onclick()
  assert.ok(fields.get('controls').open && menu.blocked)
  fields.get('controls').close()
  assert.ok(!menu.blocked && menu.page==='home')
  menu.ready(true)
  menu.setBusy(true)
  assert.ok(events.every(b=>b.disabled))
  go('garage')
  assert.equal(menu.page,'home')
  menu.setBusy(false)
  assert.ok(events.every(b=>!b.disabled))
})
