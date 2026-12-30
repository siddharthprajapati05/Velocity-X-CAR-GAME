import { names,type Track } from './tracks.ts'
import cars from './catalog.ts'

export const stages=[
  {name:'First tracks',city:false,place:4,reward:2000},
  {name:'Alpine slide',city:false,target:2500,reward:3000},
  {name:'Midtown sprint',city:true,place:3,reward:4000},
  {name:'Skyway drift',city:true,target:10000,reward:5000},
  {name:'Summit duel',city:false,place:2,reward:6000},
  {name:'Manhattan final',city:true,place:1,reward:8000}
]
export type Challenge={stage?:number,target?:number,interval?:number}
export const places=['1st','2nd','3rd','4th','5th','6th']
const format=new Intl.NumberFormat('en-US')
export const numberText=(n:number)=>format.format(Math.floor(n))
export function objective(index:number){
  const stage=stages[index]
  return stage.target?'Score '+numberText(stage.target)+' pts':stage.place===1?'Win the race':'Finish '+places[stage.place!-1]+' or better'
}
export const starter='bmw-m3', prize='koenigsegg-jesko'
export const prices:Record<string,number>={
  'toyota-supra':1000,'ford-mustang':1200,'audi-r8':1600,'nissan-gt-r-r35':1800,
  'porsche-911-gt3-rs':2200,'lamborghini-aventador':2600,'pagani-huayra':3000,
  'mclaren-p1':3500,'ferrari-laferrari':4000,'bugatti-chiron':5000
}
const storageKey='zero-gravity.progress.v1'
const scoreKey=(car:string,track:Track)=>car+({alpine:'-alps','new-york':'-ny',desert:'-desert',harbor:'-harbor',caldera:'-caldera',japan:'-japan'})[track]
const valid=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0

type SaveStore=Pick<Storage,'getItem'|'setItem'>
export function createProgress(storage?:SaveStore){
  const data={credits:0,cleared:0,owned:[starter],selected:starter,bests:{} as Record<string,number>}
  let saved=true
  try{
    storage??=window.localStorage
    const raw=storage.getItem(storageKey)??storage.getItem('velocity-x.progress.v1')
    if(raw){
      const value=JSON.parse(raw)
      if(valid(value.credits))data.credits=value.credits
      if(valid(value.cleared))data.cleared=Math.min(stages.length,value.cleared)
      for(const {id} of cars){
        if((prices[id] && Array.isArray(value.owned) && value.owned.includes(id)) ||
            (id===prize && data.cleared===stages.length))data.owned.push(id)
        for(const track of Object.keys(names) as Track[]){
          const key=scoreKey(id,track)
          // The M3 takes over the previous starter's track records.
          const best=value.bests?.[key] ?? (id==='bmw-m3' ? value.bests?.[scoreKey('bmw-m4',track)] : undefined)
          if(valid(best))data.bests[key]=best
        }
      }
      if(data.owned.includes(value.selected))data.selected=value.selected
    }
  }catch{saved=false}

  function save(){
    try{
      if(!storage)return
      storage.setItem(storageKey,JSON.stringify(data))
      saved=true
    }catch{saved=false}
  }
  function payout(index:number){
    const reward=stages[index].reward
    return index<data.cleared?reward/4:reward
  }
  return {
    get saved(){return saved},
    get selected(){return data.selected},
    get credits(){return data.credits},
    get cleared(){return data.cleared},
    get count(){return data.owned.length},
    owns:(id:string)=>data.owned.includes(id),
    select(id:string){
      if(!data.owned.includes(id)){
        const price=prices[id]
        if(!Number.isFinite(price) || price>data.credits)return false
        data.credits-=price
        data.owned.push(id)
      }
      data.selected=id
      save()
      return true
    },
    payout,
    finish(index:number,car:string,place:number,points:number){
      const stage=stages[index]
      if(!stage || index>data.cleared || !data.owned.includes(car))return
      const passed=stage.target?points>=stage.target:place>=1 && place<=stage.place!
      const earned=passed?payout(index):0
      const unlocked=passed && index===data.cleared
      data.credits+=earned
      if(unlocked){
        data.cleared++
        if(data.cleared===stages.length)data.owned.push(prize)
      }
      if(earned)save()
      return {passed,earned,unlocked}
    },
    best:(car:string,track:Track)=>data.bests[scoreKey(car,track)]??0,
    record(car:string,track:Track,points:number){
      const key=scoreKey(car,track)
      if(!valid(points) || points<=(data.bests[key]??0))return false
      data.bests[key]=points
      save()
      return true
    }
  }
}
export const progress=createProgress()
