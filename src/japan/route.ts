import { createPath } from '../path.ts'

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

// Smooth grades between the lakeshore, the ridge road and the village.
const grades=[[0,0],[1850,0],[3260,38],[4090,18],[5400,68],[6050,68],
  [7650,4],[8390,4],[9320,26],[10600,0],[12000,0]]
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
