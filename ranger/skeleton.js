// Dawn Mage's bones. In a file of its own, because the open world needs them for everybody, and beside her motion data they would bring 6 MB along to the start of the game.
import {skeleton as stock} from '../src/fighter/sable/skeleton.js'

// The calibration includes its 1.05 scale. Fallback poses use the same limb lengths.
const ratio=1.05/stock.size
export const skeleton={...stock,size:1,sole:0,ankle:(stock.ankle-stock.sole)*ratio+.005,
  bones:stock.bones.map(b=>({...b,at:b.at.map(x=>x*ratio)}))}
skeleton.bones[0].at[1]=(stock.bones[0].at[1]-stock.sole)*ratio+.026
