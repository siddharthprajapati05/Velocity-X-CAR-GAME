import cars from './cars.json' with {type:'json'}
import { stages, progress, numberText, objective, prices, starter, prize } from './progress.ts'

const el=(id:string)=>document.getElementById(id)!
const credits=(value:number)=>numberText(value)+' CR'

export function createCareer(changeCar:(index:number)=>void,launch:(index:number)=>void){
  const start=el('careerStart') as HTMLButtonElement
  const stagesPanel=el('season')
  const collection=el('fleet')
  const toggle=el('fleetToggle')
  let current=0
  const roster=[starter,...Object.keys(prices).sort((a,b)=>prices[a]-prices[b]),prize]

  function showFleet(open:boolean){
    stagesPanel.hidden=open
    collection.hidden=!open
    toggle.textContent=open?'Back to events':'Career cars'
    toggle.setAttribute('aria-expanded',String(open))
    if(!open)return
    collection.replaceChildren()
    for(const id of roster){
      const index=cars.findIndex(car=>car.id===id)
      const owned=progress.owns(id)
      const selected=progress.selected===id
      const button=document.createElement('button')
      button.disabled=selected || (!owned && (id===prize || prices[id]>progress.credits))
      button.setAttribute('aria-pressed',String(selected))
      const thumb=document.createElement('span')
      thumb.className='thumbnail'
      thumb.style.backgroundPosition=(index%3)*50+'% '+(Math.floor(index/3)*640/2110*100)+'%'
      const name=document.createElement('strong')
      name.textContent=cars[index].name
      const action=document.createElement('span')
      action.textContent=selected?'Selected':owned?'Select':id===prize?'Win the finale':
        (button.disabled?'':'Buy for ')+credits(prices[id])
      button.append(thumb,name,action)
      button.onclick=()=>{
        if(button.disabled || !progress.select(id))return
        update()
        showFleet(false)
        toggle.focus()
      }
      collection.append(button)
    }
  }
  function choose(index:number){
    current=index
    const stage=stages[index]
    const replay=index<progress.cleared
    Array.from(el('rounds').children).forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)))
    el('eventArt').dataset.map=stage.city?'new-york':'alpine'
    el('eventType').textContent=(stage.city?'New York':'Alpine Circuit')+'  /  '+(stage.target?'Drift Rush':'Race')
    el('eventTitle').textContent=stage.name
    el('eventGoal').textContent=objective(index)+'  ·  '+credits(progress.payout(index))
    el('eventHint').textContent=stage.target?'Hold Space while steering. Link slides within 3 seconds.':
      index===stages.length-1?'Champion reward  ·  Koenigsegg Jesko':'One lap  ·  Five rivals'
    el('careerAction').textContent=replay?'Replay event':'Start event'
  }
  function update(){
    const selected=cars.findIndex(car=>car.id===progress.selected)
    el('careerModel').textContent=cars[selected].name
    el('balance').textContent=credits(progress.credits)
    el('collectionCount').textContent=progress.count+' / '+cars.length+' cars'
    el('saveWarning').hidden=progress.saved
    changeCar(selected)
  }
  toggle.onclick=()=>showFleet(collection.hidden)
  start.onclick=()=>{if(!start.disabled && !stagesPanel.hidden)launch(current)}

  return {
    ready(enabled:boolean){start.disabled=!enabled},
    open(){
      update()
      showFleet(false)
      const rounds=el('rounds')
      rounds.replaceChildren()
      el('seasonStatus').textContent=progress.cleared===stages.length?'Champion  ·  Jesko unlocked':
        progress.cleared+' of '+stages.length+' events cleared'
      stages.forEach((stage,i)=>{
        const button=document.createElement('button')
        button.disabled=i>progress.cleared
        const order=document.createElement('b')
        order.textContent=String(i+1).padStart(2,'0')
        const title=document.createElement('strong')
        title.textContent=stage.name
        const goal=document.createElement('span')
        goal.textContent=(stage.city?'New York':'Alpine')+'  ·  '+objective(i)
        const state=document.createElement('small')
        state.textContent=button.disabled?'Locked':i<progress.cleared?'Cleared':'Next'
        button.append(order,title,goal,state)
        button.onclick=()=>choose(i)
        rounds.append(button)
      })
      choose(Math.min(progress.cleared,stages.length-1))
    }
  }
}
