import { createPath, dividedRoad } from '../path.ts'

// Account for the straight road removed by the sixteen tangent arcs.
const radii=[210,156,135,190,118,160,125,150,238,152,135,215,128,145,196,180]
const cut=radii.reduce((sum,r)=>sum+r*(2-Math.PI/2),0)
const south=800+3100-(12000+cut)/2
export const japan=createPath([
  [0,800],[-700,800],[-700,120],[-1300,120],
  [-1300,-600],[-850,-600],[-850,-1140],[-1600,-1140],
  [-1600,south],[-400,south],[-400,south+550],[600,south+550],
  [600,-1300],[1050,-1300],[1050,-500],[0,-500]
],radii)

export const crossings=[
  {start:260,end:560,spread:13,ease:108,name:'Kawaguchi',style:'arch',lake:true},
  {start:2720,end:3040,spread:16,ease:116,name:'Cedar Valley',style:'viaduct'},
  {start:4180,end:4580,spread:21,ease:140,name:'Oshino',style:'truss'},
  {start:5100,end:5840,spread:34,ease:208,name:'North Ridge',style:'stays'},
  {start:7960,end:8440,spread:24,ease:148,name:'Yamanaka',style:'suspension',lake:true},
  {start:10000,end:10380,spread:18,ease:128,name:'Fuji Pass',style:'arch'}
]
export const {forkAt:crossingAt,separation,forkYaw,forkPoint}=dividedRoad(japan,crossings)

// Heights above the lakeside grid. The second ascent opens onto the
// summit bridge before a long downhill run through the final switchbacks.
const grades=[[0,0],[105,0],[350,7],[490,7],[850,0],[1850,0],[3260,48],
  [4090,22],[5350,110],[6050,110],[7800,5],[8480,5],[10140,185],
  [10420,185],[11760,0],[12000,0]]
export function heightAt(m:number){
  const station=japan.lapMeters(m)
  const i=grades.findIndex(([end])=>end>station)
  const [a,y]=grades[i-1], [b,h]=grades[i]
  const t=(station-a)/(b-a)
  return y+(h-y)*t*t*(3-2*t)
}

export function pitchAt(m:number){
  return Math.atan2(heightAt(m-1)-heightAt(m+1),2)
}
