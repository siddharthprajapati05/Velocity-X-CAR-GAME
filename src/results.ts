import { names,type Track } from './tracks.ts'
import { progress, stages, objective, numberText, places, type Challenge } from './progress.ts'
import { medal } from './rush.ts'

const el=(id:string)=>document.getElementById(id)!

export function showResult(challenge:Challenge,car:string,map:Track,time:number,points:number,peak:number,place:number){
  if(challenge.interval){
    const won=place===1
    el('resultEvent').textContent='Elimination  /  '+names[map]
    el('resultTitle').textContent=won?'Victory':'Eliminated'
    el('resultTitle').className=won?'Gold':''
    el('resultValue').textContent=places[place-1]+' place'
    el('resultDetail').textContent='Time survived  ·  '+time.toFixed(1)+' s'
    el('resultReward').textContent=won?'Last driver standing':(6-place)+' of 5 eliminations survived'
    el('resultNote').textContent=challenge.interval+' seconds per round'
    el('continueLabel').textContent='Elimination'
    el('finish').hidden=false
    return
  }
  const {stage,target}=challenge
  const track=names[map]
  const record=target && progress.record(car,map,points)
  const award=target?medal(points,target):''
  const outcome=stage===undefined?undefined:progress.finish(stage,car,place,points)
  const champion=outcome?.unlocked && progress.cleared===stages.length
  const name=stage===undefined?'Drift Rush':stages[stage].name
  el('resultEvent').textContent=name+'  /  '+track
  el('resultTitle').textContent=champion?'Champion':target?(award?award+' medal':'Target missed'):
    outcome?.passed?'Event cleared':'Try again'
  el('resultTitle').className=champion?'Gold':award
  el('resultValue').textContent=target?numberText(points)+' pts':places[place-1]+' place'
  el('resultDetail').textContent=target?'Target '+numberText(target)+'  ·  Peak ×'+peak+'  ·  '+time.toFixed(3)+' s':
    objective(stage!)+'  ·  '+time.toFixed(3)+' s'
  const news=[]
  if(target)news.push((record?'New personal best':'Personal best')+'  '+numberText(progress.best(car,map))+' pts')
  if(outcome?.earned)news.push('+'+numberText(outcome.earned)+' CR')
  el('resultReward').textContent=news.join('  /  ')
  const note=champion?'Koenigsegg Jesko unlocked':outcome?.unlocked?'Next up  ·  '+stages[progress.cleared].name:
    outcome?'Balance  ·  '+numberText(progress.credits)+' CR':''
  el('resultNote').textContent=note+(progress.saved?'':'  ·  Session only, browser storage unavailable')
  el('continueLabel').textContent=outcome?'Career':'Drift Rush'
  el('finish').hidden=false
}
