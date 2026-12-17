import type { Land, Point } from '../life/Land'
import { YEAR_SECONDS } from '../time/Calendar'
import { areaShare } from '../world/WorldSize'

export type Mineral = 'ore' | 'clay' | 'salt'

export interface Deposit extends Point {
  kind: Mineral
  stock: number
  reserve: number
}

export const MINERALS: Record<Mineral, string> = { ore: 'руда', clay: 'глина', salt: 'соль' }
export const DEPOSIT_REACH = 260

const KINDS: Mineral[] = ['ore', 'clay', 'salt']
const MARGIN = 60
const STEP = 32
const APART = 220
const FEWEST = 2
const PER_SQUARE = 3
const RICHNESS = 40_000 * YEAR_SECONDS

const flatness = (point: Point, land: Land): number => {
  const here = land.sample(point.x, point.z).height
  return Math.max(...[[8, 0], [-8, 0], [0, 8], [0, -8]].map(([dx, dz]) => Math.abs(land.sample(point.x + dx, point.z + dz).height - here)))
}
const wetWithin = (point: Point, land: Land, reach: number): boolean =>
  Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some(angle => land.sample(point.x + Math.cos(angle) * reach, point.z + Math.sin(angle) * reach).water > 0.3)

const fits: Record<Mineral, (point: Point, land: Land) => boolean> = {
  ore: (point, land) => flatness(point, land) > 3,
  clay: (point, land) => flatness(point, land) < 1.5 && wetWithin(point, land, 28),
  salt: (point, land) => {
    const spot = land.sample(point.x, point.z)
    return spot.grass < 0.45 && spot.trees < 0.05 && flatness(point, land) < 1.5 && !wetWithin(point, land, 60)
  },
}

const luck = (x: number, z: number, kind: number): number => {
  const value = Math.sin(x * 12.9898 + z * 78.233 + kind * 37.719) * 43758.5453
  return value - Math.floor(value)
}

export function seedDeposits(land: Land): Deposit[] {
  const quota = Math.max(FEWEST, Math.round(PER_SQUARE * areaShare(land.plotMeters)))
  const found: Deposit[] = []
  KINDS.forEach((kind, order) => {
    const spots: (Point & { luck: number })[] = []
    for (let z = MARGIN; z < land.plotMeters - MARGIN; z += STEP) {
      for (let x = MARGIN; x < land.plotMeters - MARGIN; x += STEP) {
        const spot = land.sample(x, z)
        if (spot.water < 0.05 && spot.lava === 0 && fits[kind]({ x, z }, land)) {
          spots.push({ x, z, luck: luck(x, z, order) })
        }
      }
    }
    const taken: Point[] = []
    for (const { x, z } of spots.sort((a, b) => a.luck - b.luck)) {
      if (taken.length >= quota) {
        break
      }
      if (taken.every(other => Math.hypot(other.x - x, other.z - z) >= APART)) {
        taken.push({ x, z })
        found.push({ kind, x, z, stock: RICHNESS, reserve: RICHNESS })
      }
    }
  })
  return found
}

export const nearestSource = (deposits: readonly Deposit[], kind: Mineral, from: Point, workable: (deposit: Deposit) => boolean = () => true): Deposit | undefined =>
  deposits
    .filter(deposit => deposit.kind === kind && deposit.stock > 0 && Math.hypot(deposit.x - from.x, deposit.z - from.z) <= DEPOSIT_REACH && workable(deposit))
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0]
