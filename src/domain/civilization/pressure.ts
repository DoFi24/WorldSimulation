import { knows } from '../knowledge/learning'
import type { Land, Point } from '../life/Land'
import type { Settlement } from './Civilization'

export const FAILED = 0.25
export const LEAN = 0.6
export const RICH_YEAR = 1.25

const BLIGHTED = 0.07
const THIN = 0.22
const BOUNTIFUL = 0.85
const STREAK = 0.18
const WOOD_RINGS = [60, 120, 190, 260]
const CROWD = 300
const CHOKED = 1500

export function harvestOf(previous: number, roll: number): number {
  const chance = previous < 1 ? roll - STREAK : roll
  return chance < BLIGHTED ? FAILED : chance < THIN ? LEAN : chance > BOUNTIFUL ? RICH_YEAR : 1
}

export const woodPoints = (town: Point): Point[] => WOOD_RINGS.flatMap(radius => Array.from({ length: 12 }, (_, i) => ({ x: town.x + Math.cos((i * Math.PI) / 6 + radius) * radius, z: town.z + Math.sin((i * Math.PI) / 6 + radius) * radius })))

export const woodlandAround = (town: Point, land: Land): number => {
  const points = woodPoints(town)
  return Math.min(1, points.filter(point => land.sample(point.x, point.z).trees > 0.2).length / (points.length / 4))
}

