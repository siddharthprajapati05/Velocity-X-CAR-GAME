import type { Track } from './tracks.ts'

export const presets={
  low:{pixels:820000,dpr:1,particles:.28,ao:0,blur:0},
  medium:{pixels:1280000,dpr:1.15,particles:.55,ao:0,blur:3},
  high:{pixels:1920000,dpr:1.35,particles:.8,ao:6,blur:5},
  ultra:{pixels:3600000,dpr:2,particles:1,ao:10,blur:7}
}
export type Graphics={
  quality:keyof typeof presets
  lighting:'day'|'sunset'|'night'|'cycle'
  weather:'clear'|'dynamic'|'storm'
  motion:boolean
}

const key='zero-gravity.graphics.v1'
export function readGraphics(storage?:Pick<Storage,'getItem'>,reduced=false):Graphics{
  const output:Graphics={quality:'high',lighting:'cycle',weather:'dynamic',motion:!reduced}
  try{
    const cfg=JSON.parse(storage?.getItem(key)??storage?.getItem('velocity-x.graphics.v1')??'{}')
    if(typeof cfg.quality==='string' && Object.hasOwn(presets,cfg.quality))output.quality=cfg.quality
    if(['day','sunset','night','cycle'].includes(cfg.lighting))output.lighting=cfg.lighting
    if(['clear','dynamic','storm'].includes(cfg.weather))output.weather=cfg.weather
    if(typeof cfg.motion==='boolean')output.motion=cfg.motion
  }catch{ /* Storage may be restricted for local files. */ }
  return output
}

export function configureGraphics(resize:()=>void){
  let storage:Storage|undefined
  try{storage=window.localStorage}catch{}
  const settings=readGraphics(storage,window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const motion=document.getElementById('motionBlur') as HTMLInputElement
  function save(){
    try{storage?.setItem(key,JSON.stringify(settings))}catch{}
    motion.disabled=settings.quality==='low'
    motion.checked=settings.motion && !motion.disabled
  }
  for(const field of ['quality','lighting','weather'] as const){
    const input=document.getElementById(field) as HTMLSelectElement
    input.value=settings[field]
    input.onchange=()=>{
      Object.assign(settings,{[field]:input.value})
      save()
      if(field==='quality')resize()
    }
  }
  motion.onchange=()=>{settings.motion=motion.checked;save()}
  motion.disabled=settings.quality==='low'
  motion.checked=settings.motion && !motion.disabled
  return settings
}

export function resolution(width:number,height:number,quality:Graphics['quality'],intro:boolean){
  const {pixels,dpr}=presets[quality]
  return Math.min(dpr,Math.sqrt((intro?Math.min(pixels,1280000):pixels)/(width*height)))
}

const climate:Record<Track,{kind:'rain'|'snow'|'sand'|'ash',start:number,tint:number}>={
  alpine:{kind:'snow',start:.08,tint:0xc1ddff},
  harbor:{kind:'rain',start:.13,tint:0x96beda},
  'new-york':{kind:'rain',start:.34,tint:0xaabbdc},
  desert:{kind:'sand',start:.15,tint:0xf4ad63},
  japan:{kind:'rain',start:.04,tint:0xa5c8d3},
  caldera:{kind:'ash',start:.32,tint:0xd27251}
}
function smooth(a:number,b:number,v:number){
  const f=Math.min(1,Math.max(0,(v-a)/(b-a)))
  return f*f*(3-2*f)
}
export function conditions(map:Track,cfg:Graphics,seconds:number,shelter:number){
  const {kind,start,tint}=climate[map]
  const phase=start+seconds/145
  const light=cfg.lighting==='cycle'?Math.cos(phase*Math.PI*2):
    cfg.lighting==='night'?-1:cfg.lighting==='sunset'?-.34:1
  const night=1-smooth(-.94,-.26,light)
  const dusk=smooth(-.94,-.38,light)*(1-smooth(-.38,.36,light))
  const front=Math.cos(2*Math.PI*(seconds/55+start-.48))*.5+.5
  const storm=cfg.weather==='clear'?0:cfg.weather==='storm'?1:
    (.13+.87*smooth(.16,.97,front))*(kind==='rain' && map==='japan'?.74:1)
  const open=1-Math.min(1,Math.max(0,shelter))
  return {kind,tint,night,dusk,open,storm:storm*open,wet:kind==='rain'?storm*open:0}
}
export type Conditions=ReturnType<typeof conditions>
