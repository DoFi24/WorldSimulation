import type { Land, Point } from '../life/Land'

export interface Lot extends Point {
  heading: number
}

export type Terrain = 'meadow' | 'river' | 'forest' | 'steppe' | 'swamp'

export interface Plan extends Point {
  terrain?: Terrain
  axis?: number
  houses?: readonly Point[]
  penSite?: Point
  quarters?: readonly { x: number; z: number; axis: number }[]
}

export type Street = [Point, Point]

const SIDE = 9
const STEP = 12
const SQUARE = 17
const BACK = 34
const MAIN = 100
const BACKLANE = 76
const APART = 11.5
const CORE = 56
const FIELD_REACH = 180
const CITY_REACH = 330
const FIRST_RING = 22
const RING_GAP = 15
const RINGS = 12
const YURT_ROOM = 13
const SPOKE = 200
const JITTER = 1.6
const ROLLING = 10

const frame = ({ x, z, axis = 0 }: Plan) => {
  const cos = Math.cos(axis)
  const sin = Math.sin(axis)
  return (u: number, v: number): Point => ({ x: x + u * cos - v * sin, z: z + u * sin + v * cos })
}

const LINES: { along: boolean; offset: number; reach: number }[] = [
  { along: true, offset: 0, reach: MAIN },
  { along: false, offset: 0, reach: BACK },
  { along: true, offset: BACK, reach: BACKLANE },
  { along: true, offset: -BACK, reach: BACKLANE },
  { along: false, offset: 52, reach: BACK },
  { along: false, offset: -52, reach: BACK },
]

const OUTSKIRTS: { along: boolean; offset: number; reach: number }[] = [
  { along: true, offset: 68, reach: 130 },
  { along: true, offset: -68, reach: 130 },
  { along: true, offset: 102, reach: 118 },
  { along: true, offset: -102, reach: 118 },
  { along: false, offset: 104, reach: 112 },
  { along: false, offset: -104, reach: 112 },
  { along: true, offset: 136, reach: 96 },
  { along: true, offset: -136, reach: 96 },
  { along: false, offset: 140, reach: 80 },
  { along: false, offset: -140, reach: 80 },
]

const RESERVED = [[-66, -58], [66, -58], [-66, 58], [66, 58], [-84, 60], [-112, -18], [112, 8], [121, 16], [130, 24]]

export const wellOf = (town: Plan): Point => {
  const turn = (town.axis ?? 0) + Math.PI / 4
  return { x: town.x + Math.cos(turn) * 8, z: town.z + Math.sin(turn) * 8 }
}

export const yardOf = (town: Plan): Point => {
  const turn = (town.axis ?? 0) - Math.PI / 4
  return { x: town.x + Math.cos(turn) * 13, z: town.z + Math.sin(turn) * 13 }
}

const ROOM = 14
const STRIDE = 8

const settled = new WeakMap<object, Map<string, Point>>()

function outskirts(town: Plan, u: number, v: number): Point {
  const houses = town.houses
  if (!houses) {
    return beyond(town, u, v)
  }
  const known = settled.get(houses) ?? new Map<string, Point>()
  settled.set(houses, known)
  const key = `${u}:${v}:${houses.length}:${town.x}:${town.z}:${town.axis ?? 0}`
  const spot = known.get(key) ?? beyond(town, u, v)
  known.set(key, spot)
  return spot
}

function beyond(town: Plan, u: number, v: number): Point {
  const at = frame(town)
  const base = Math.hypot(u, v)
  for (let far = base; far < base + 360; far += STRIDE) {
    const point = at((u / base) * far, (v / base) * far)
    if ((town.houses ?? []).every(house => Math.abs(house.x - point.x) >= ROOM || Math.abs(house.z - point.z) >= ROOM)) {
      return point
    }
  }
  return at(u, v)
}

export const forgeOf = (town: Plan): Point => outskirts(town, -66, -58)
export const kilnOf = (town: Plan): Point => outskirts(town, 66, -58)
export const penOf = (town: Plan): Point => town.penSite ?? outskirts(town, -112, -18)
export const barracksOf = (town: Plan): Point => outskirts(town, -66, 58)
export const workshopOf = (town: Plan): Point => outskirts(town, 66, 58)
export const drillOf = (town: Plan): Point => {
  const axis = town.axis ?? 0
  const barracks = barracksOf(town)
  return { x: barracks.x - Math.cos(axis) * 18, z: barracks.z - Math.sin(axis) * 18 }
}
export const graveyardOf = (town: Plan): Point => outskirts(town, 112, 8)

export function graveGround(town: Plan): Point {
  const yard = graveyardOf(town)
  const axis = town.axis ?? 0
  return { x: yard.x + 9 * Math.cos(axis) - 7 * Math.sin(axis), z: yard.z + 9 * Math.sin(axis) + 7 * Math.cos(axis) }
}

export const isCity = (town: Plan): boolean => (town.houses?.length ?? 0) > CORE

function grid(plan: Plan, lines: typeof LINES): Street[] {
  const at = frame(plan)
  return lines.map(({ along, offset, reach }) => (along ? [at(-reach, offset), at(reach, offset)] : [at(offset, -reach), at(offset, reach)]))
}

export function terrainAt(site: Point, land: Land): Terrain {
  const around = [40, 70, 100].flatMap(radius => Array.from({ length: 16 }, (_, i) => land.sample(site.x + Math.cos((i * Math.PI) / 8 + radius) * radius, site.z + Math.sin((i * Math.PI) / 8 + radius) * radius)))
  const share = (fits: (spot: ReturnType<Land['sample']>) => boolean) => around.filter(fits).length / around.length
  if (share(spot => spot.water > 0.05 && spot.water < 1.2) > 0.1) {
    return 'swamp'
  }
  if (share(spot => spot.water > 0.3) > 0.06) {
    return 'river'
  }
  if (share(spot => spot.trees > 0.2) > 0.6) {
    return 'forest'
  }
  const level = land.sample(site.x, site.z).height
  return share(spot => spot.grass < 0.6 && spot.trees < 0.12 && Math.abs(spot.height - level) < ROLLING) > 0.5 ? 'steppe' : 'meadow'
}

export function streetsOf(town: Plan): Street[] {
  if (town.terrain === 'steppe') {
    const at = frame(town)
    return [at(SPOKE, 0), at(-SPOKE, 0), at(0, SPOKE), at(0, -SPOKE)].map((end): Street => [at(0, 0), end])
  }
  return [...grid(town, isCity(town) ? [...LINES, ...OUTSKIRTS] : LINES), ...(town.quarters ?? []).flatMap(quarter => grid(quarter, LINES))]
}

interface Slot {
  u: number
  v: number
  du: number
  dv: number
  rank: number
}

function slots(lines: typeof LINES, taken: Slot[], penalty: number): Slot[] {
  const found: Slot[] = []
  const streets = penalty > 0 ? [...LINES, ...OUTSKIRTS] : LINES
  const clearOfStreets = (u: number, v: number) => streets.every(({ along, offset, reach }) => {
    const [run, across] = along ? [u, v] : [v, u]
    return Math.abs(run) > reach + 4 || Math.abs(across - offset) >= SIDE - 1
  })
  lines.forEach(({ along, offset, reach }, line) => {
    for (let run = -reach + 4; run <= reach - 4; run += STEP / 2) {
      for (const side of [1, -1]) {
        const u = along ? run : offset + side * SIDE
        const v = along ? offset + side * SIDE : run
        const reserved = penalty > 0 && RESERVED.some(([ru, rv]) => Math.hypot(ru - u, rv - v) < 15)
        const free = !reserved && Math.hypot(u, v) >= SQUARE && clearOfStreets(u, v) && [...taken, ...found].every(other => Math.hypot(other.u - u, other.v - v) >= APART)
        if (free) {
          found.push({ u, v, du: along ? 0 : -side, dv: along ? -side : 0, rank: penalty + Math.hypot(u, v) + line * 9 })
        }
      }
    }
  })
  return found.sort((a, b) => a.rank - b.rank)
}

const HEART = slots(LINES, [], 0)
const SLOTS = [...HEART, ...slots(OUTSKIRTS, HEART, 10_000)]

function plots(plan: Plan, places: Slot[]): Lot[] {
  const at = frame(plan)
  const axis = plan.axis ?? 0
  return places.map(({ u, v, du, dv }) => ({ ...at(u, v), heading: axis + Math.atan2(dv, du) }))
}

function rings(town: Plan): Lot[] {
  const at = frame(town)
  const axis = town.axis ?? 0
  return Array.from({ length: RINGS }, (_, ring) => {
    const radius = FIRST_RING + ring * RING_GAP
    const count = Math.floor((Math.PI * 2 * radius) / YURT_ROOM)
    return Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * Math.PI * 2)
      .filter(angle => Math.abs(Math.sin(angle * 2)) * (radius / 2) > 5)
      .map(angle => ({ ...at(Math.cos(angle) * radius, Math.sin(angle) * radius), heading: axis + angle + Math.PI }))
  }).flat()
}

const stray = (x: number, z: number, salt: number): number => {
  const value = Math.sin(x * 12.9898 + z * 78.233 + salt) * 43758.5453
  return value - Math.floor(value)
}

const scattered = (lots: Lot[]): Lot[] =>
  lots
    .filter(lot => stray(lot.x, lot.z, 1) > 0.22)
    .map(lot => ({ x: lot.x + (stray(lot.x, lot.z, 2) - 0.5) * JITTER * 2, z: lot.z + (stray(lot.x, lot.z, 3) - 0.5) * JITTER * 2, heading: lot.heading + (stray(lot.x, lot.z, 4) - 0.5) * 0.9 }))

export function lotsOf(town: Plan): Lot[] {
  const districts = (town.quarters ?? []).flatMap(quarter => plots(quarter, HEART))
  if (town.terrain === 'steppe') {
    return [...rings(town), ...districts]
  }
  const rows = [...plots(town, SLOTS), ...districts]
  return town.terrain === 'forest' ? scattered(rows) : rows
}

function fieldOffsets(span: number, reach: number): Point[] {
  const found: (Point & { rank: number })[] = []
  for (let u = -span; u <= span; u += 14) {
    for (let v = -span; v <= span; v += 14) {
      const inside = Math.abs(u) < MAIN - 14 && Math.abs(v) < BACK + 22
      if (!inside && Math.hypot(u, v) <= reach) {
        found.push({ x: u, z: v, rank: Math.hypot(u, v * 1.4) })
      }
    }
  }
  return found.sort((a, b) => a.rank - b.rank)
}

const VILLAGE_FIELDS = fieldOffsets(168, FIELD_REACH)
const CITY_FIELDS = fieldOffsets(322, CITY_REACH)

export function fieldSitesOf(town: Plan): Point[] {
  const at = frame(town)
  return (isCity(town) ? CITY_FIELDS : VILLAGE_FIELDS).map(({ x, z }) => at(x, z))
}

export const gardenSitesOf = (town: Plan): Point[] => {
  const at = frame(town)
  return [-1, 1].flatMap(side => [21, 30, -21, -30, 39, -39].map(u => at(u, side * 21)))
}

export function orient(site: Point, land: Land): number {
  let downX = 0
  let downZ = 0
  let wetX = 0
  let wetZ = 0
  const here = land.sample(site.x, site.z).height
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    const near = land.sample(site.x + dx * 40, site.z + dz * 40)
    downX += dx * (here - near.height)
    downZ += dz * (here - near.height)
    for (const reach of [45, 90]) {
      if (land.sample(site.x + dx * reach, site.z + dz * reach).water > 0.2) {
        wetX += dx / reach
        wetZ += dz / reach
      }
    }
  }
  const shore = Math.hypot(wetX, wetZ)
  const [x, z] = shore > 0.02 ? [wetX, wetZ] : [downX, downZ]
  return Math.hypot(x, z) < 0.001 ? 0 : Math.atan2(z, x) + Math.PI / 2
}
