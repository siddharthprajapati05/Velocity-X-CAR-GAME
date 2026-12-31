import catalog, { homeCarId } from './catalog.ts'
import { carSpecs } from './car-specs.ts'

// The model loader, race grid and thumbnail sheet use the original catalog order.
// Sort only the menus, using the same unboosted speeds shown in the garage.
const collection = catalog.map(({id,name,role},catalogIndex)=>({
  id,name,role,catalogIndex,
  specs:carSpecs(id),
  thumbnail:(catalogIndex%3)*50+'% '+(Math.floor(catalogIndex/3)*640/2110*100)+'%'
})).sort((a,b)=>a.specs.topSpeed-b.specs.topSpeed)

export const homeIndex = collection.findIndex(car=>car.id===homeCarId)
export default collection
