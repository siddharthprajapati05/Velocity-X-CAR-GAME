import { STEP } from './driving.ts'

export const linkTime=3
export function newRush(){
  return {score:0,chain:0,multiplier:1,peak:1,remaining:0,notice:'',noticeTime:0}
}
export type Rush=ReturnType<typeof newRush>

export function scoreRush(state:Rush,base:number,barrier:boolean){
  state.noticeTime=Math.max(0,state.noticeTime-STEP)
  state.remaining=Math.max(0,state.remaining-STEP)
  if(barrier || !state.remaining){
    if(barrier && state.chain>0){
      state.notice='Combo lost'
      state.noticeTime=1.2
    }
    state.chain=0
    state.multiplier=1
    if(barrier){
      state.remaining=0
      return
    }
  }
  if(base<=0)return
  state.remaining=linkTime
  state.score+=base*state.multiplier
  state.chain+=base
  const level=Math.min(5,1+Math.floor(state.chain/700))
  if(level>state.multiplier){
    state.multiplier=level
    state.peak=Math.max(level,state.peak)
    state.notice=level===5?'Insane Drift':level>=3?'Perfect Drift':'Great Drift'
    state.noticeTime=1.5
  }
}

export function medal(points:number,target:number){
  return points>=target*1.5?'Gold':points>=target*1.25?'Silver':points>=target?'Bronze':''
}
