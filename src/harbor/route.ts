import { createPath } from '../path.ts'

// Round off the eight corners of the two piers, preserving a 3.2 km lap.
const radii=[112,97,86,83,112,96,88,92]
const cut=radii.reduce((total,r)=>total+r*(2-Math.PI/2),0)
const south=360+660+235-(3200+cut)/2
export const harbor=createPath([
  [0,360],[-415,360],[-415,52],[-660,52],
  [-660,south],[235,south],[235,-220],[0,-220]
],radii)
