import type { Terrain } from '../../domain/civilization/layout'
import type { Settlement } from '../../domain/civilization/settlement'
import { centresOf } from '../../domain/civilization/works'
import type { Point } from '../../domain/life/Land'

export type HouseStyle = 'izba' | 'hut' | 'barn' | 'long' | 'stone' | 'terem' | 'manor' | 'yurt' | 'townhouse' | 'tenement'
export type Stage = 'frame' | 'walls' | 'done'

export const HOUSE_STYLES: HouseStyle[] = ['izba', 'hut', 'barn', 'long', 'stone', 'terem', 'manor', 'yurt', 'townhouse', 'tenement']

const HAMLET: HouseStyle[] = ['izba', 'hut', 'izba', 'barn']
const VILLAGE: HouseStyle[] = ['izba', 'long', 'izba', 'hut', 'izba', 'barn', 'long']
const GRAND: HouseStyle[] = ['terem']
const CABINS: HouseStyle[] = ['izba', 'izba', 'barn', 'hut']
const TOWNHOUSES: HouseStyle[] = ['townhouse', 'tenement', 'townhouse']

export const DOWNTOWN = 62

export const isDowntown = (town: Settlement, point: Point): boolean => town.hall === true && centresOf(town).some(centre => Math.hypot(centre.x - point.x, centre.z - point.z) < DOWNTOWN)

export const seedOf = (x: number, z: number): number => {
  const value = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return value - Math.floor(value)
}

export function houseStyle(house: { x: number; z: number; grand: boolean; stone?: boolean }, rank: number, carpentry = true, terrain?: Terrain, urban = false): HouseStyle {
  if (urban) {
    return TOWNHOUSES[Math.floor(seedOf(house.x, house.z) * TOWNHOUSES.length)]
  }
  if (terrain === 'steppe' && !house.stone && !house.grand) {
    return 'yurt'
  }
  if (!carpentry && !house.stone) {
    return 'hut'
  }
  const masonry: HouseStyle[] = house.grand ? ['manor'] : ['stone']
  const common = terrain === 'forest' ? CABINS : rank > 0 ? VILLAGE : HAMLET
  const pool = house.stone ? masonry : house.grand ? GRAND : common
  return pool[Math.floor(seedOf(house.x, house.z) * pool.length)]
}

export const stageOf = (built: number): Stage => (built < 0.35 ? 'frame' : built < 0.75 ? 'walls' : 'done')
