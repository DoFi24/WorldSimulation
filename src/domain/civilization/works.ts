import { Grid } from '../life/Grid'
import type { Land, Point } from '../life/Land'
import type { Settlement } from './Civilization'
import { findRoute } from './routes'
import { forgeOf, graveGround, kilnOf, penOf } from './layout'

export interface Piece extends Point {
  heading: number
  length: number
  gate?: boolean
}

const WALLED = 10
export const PIECE = 6
const BINS = 48
const MARGIN = 12
const SMALLEST = 30
const BORDER = 3
const PIT = 2.5
const PIT_REACH = 14
const STEEP = 0.45
const GATE = 7
const GATEWAY = 18
const CLEAR = 7
const BERTH = 13
const HEADWATERS = 30
export const HALLOWED = 15
const NARROW = 8
const BLOCK = 16
const SHARED = 24
const PADDOCK = 14
const WORKSHOP = 8
const CARTWAY = 5
const FENCED = 60
const LIT = 35
const LINKED = 10
const SCRAP = 3
const SAG = 6

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export const crowdOf = (houses: readonly Point[]): Grid<Point> => new Grid(houses, BLOCK)

export const centresOf = (town: Settlement): Point[] => [town, ...(town.quarters ?? [])]

export const reachTo = (town: Settlement, point: Point): number => Math.min(...centresOf(town).map(centre => gap(centre, point)))

export const foreign = (point: Point, town: Settlement, towns: readonly Settlement[], margin = 0): boolean => {
  const own = reachTo(town, point)
  return towns.some(other => other.id !== town.id && reachTo(other, point) < own + margin)
}

export function groundsOf(towns: readonly Settlement[]): (point: Point) => boolean {
  const pens = crowdOf(towns.map(penOf))
  const workshops = crowdOf(towns.flatMap(town => [forgeOf(town), kilnOf(town)]))
  const graves = crowdOf(towns.filter(town => town.graves).map(graveGround))
  return point => pens.any(point, PADDOCK) || workshops.any(point, WORKSHOP) || graves.any(point, HALLOWED)
}

export const sanctuaries = (towns: readonly Settlement[], night: boolean): (Point & { radius: number })[] =>
  towns
    .filter(town => town.palisade || night)
    .map(town => ({ x: town.x, z: town.z, radius: Math.max(town.palisade ? FENCED : LIT, ...town.houses.map(house => gap(town, house) + MARGIN)) }))

export function unfit(point: Point, land: Land): boolean {
  const spot = land.sample(point.x, point.z)
  if (spot.water > 0.1 || spot.lava > 0.05) {
    return true
  }
  const around = [[PIT_REACH, 0], [-PIT_REACH, 0], [0, PIT_REACH], [0, -PIT_REACH], [PIT_REACH * 2, 0], [-PIT_REACH * 2, 0], [0, PIT_REACH * 2], [0, -PIT_REACH * 2]].map(([dx, dz]) => land.sample(point.x + dx, point.z + dz).height)
  const rim = [...around].sort((a, b) => b - a)[2]
  const near = Math.max(...around.slice(0, 4).map(height => Math.abs(height - spot.height)))
  return rim - spot.height > PIT || near / PIT_REACH > STEEP
}

function outline(town: Settlement, centre: Point, houses: readonly Point[]): Point[] {
  const reach = new Array<number>(BINS).fill(SMALLEST)
  for (const house of houses) {
    const away = gap(centre, house)
    const bin = Math.floor(((Math.atan2(house.z - centre.z, house.x - centre.x) + Math.PI) / (Math.PI * 2)) * BINS) % BINS
    for (let aside = -2; aside <= 2; aside++) {
      const at = (bin + aside + BINS) % BINS
      reach[at] = Math.max(reach[at], (away + MARGIN) * (Math.abs(aside) === 2 ? 0.93 : 1))
    }
  }
  return reach.map((radius, bin) => {
    const angle = ((bin + 0.5) / BINS) * Math.PI * 2 - Math.PI
    return { x: centre.x + Math.cos(angle) * radius, z: centre.z + Math.sin(angle) * radius }
  })
}

function quartersOf(town: Settlement): { centre: Point; houses: Point[] }[] {
  const centres = centresOf(town)
  return centres.map(centre => ({ centre, houses: town.houses.filter(house => centres.reduce((best, other) => (gap(other, house) < gap(best, house) ? other : best)) === centre) }))
}

export function wallPlan(town: Settlement, towns: readonly Settlement[], land: Land): Piece[] {
  const pieces: Piece[] = []
  const homes = crowdOf(town.houses)
  const shared = crowdOf(towns.filter(other => other.id !== town.id).flatMap(other => other.wall ?? []))
  const grounds = groundsOf(towns)
  const roads = crowdOf(towns.flatMap(other => (other.route?.path ? walked(other.route.path, 3) : [])))
  const quarters = quartersOf(town)
  const rings = quarters.filter(({ centre, houses }) => centre === town || houses.length >= WALLED).map(({ centre, houses }) => ({ centre, ring: outline(town, centre, houses) }))
  for (const { centre, ring } of rings) {
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length]
      const length = gap(from, to)
      const count = Math.max(1, Math.round(length / PIECE))
      for (let step = 0; step < count; step++) {
        const along = (step + 0.5) / count
        const point = { x: from.x + (to.x - from.x) * along, z: from.z + (to.z - from.z) * along }
        const inside = rings.some(other => other.centre !== centre && gap(other.centre, point) < Math.min(...other.ring.map(corner => gap(other.centre, corner))))
        const crowded = homes.any(point, CLEAR)
        const gate = i % (BINS / 4) === 0 && Math.abs(along - 0.5) * length < GATE
        if (inside || crowded || gate || shared.any(point, SHARED) || grounds(point) || roads.any(point, CARTWAY) || foreign(point, town, towns, BORDER) || unfit(point, land) || pieces.some(other => gap(other, point) < PIECE * 0.6)) {
          continue
        }
        pieces.push({ ...point, heading: Math.atan2(to.z - from.z, to.x - from.x), length: length / count })
      }
    })
  }
  const doors = rings.flatMap(({ ring }) => ring.filter((_, i) => i % (BINS / 4) === 0).map((from): Point => {
    const to = ring[(ring.indexOf(from) + 1) % ring.length]
    return { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
  }))
  return hung(solid(pieces), doors)
}

function hung(pieces: Piece[], doors: readonly Point[]): Piece[] {
  const posts = new Set(doors.flatMap(door => pieces.filter(piece => gap(piece, door) < GATEWAY).sort((a, b) => gap(a, door) - gap(b, door)).slice(0, 2)))
  return pieces.map(piece => (posts.has(piece) ? { ...piece, gate: true } : piece))
}

function solid(pieces: readonly Piece[]): Piece[] {
  const loose = new Set(pieces)
  const kept: Piece[] = []
  for (const first of pieces) {
    if (!loose.delete(first)) {
      continue
    }
    const stretch = [first]
    for (const piece of stretch) {
      for (const other of loose) {
        if (gap(piece, other) < LINKED) {
          loose.delete(other)
          stretch.push(other)
        }
      }
    }
    if (stretch.length >= SCRAP) {
      kept.push(...stretch)
    }
  }
  return kept
}

export function trimmed(wall: readonly Piece[], town: Settlement, towns: readonly Settlement[], homes: Grid<Point>): Piece[] {
  return solid(wall.filter(piece => !homes.any(piece, CLEAR) && !foreign(piece, town, towns)))
}

export const obstructed = (path: readonly Point[], homes: Grid<Point>): boolean => walked(path, 4).some(point => homes.any(point, CLEAR - 2))

export function aqueductPath(town: Settlement, towns: readonly Settlement[], source: Point, land: Land): Point[] | null {
  const homes = crowdOf(towns.flatMap(other => other.houses))
  const others = crowdOf(towns.filter(other => other.id !== town.id).flatMap(other => (other.channel ? walked(other.channel, 4) : [])).filter(point => gap(point, source) > HEADWATERS))
  const bearing = Math.atan2(source.z - town.z, source.x - town.x)
  const facing = town.houses.filter(house => Math.cos(Math.atan2(house.z - town.z, house.x - town.x) - bearing) > 0.8)
  const edge = Math.max(SMALLEST, ...facing.map(house => gap(town, house))) + MARGIN
  const end = { x: town.x + Math.cos(bearing) * edge, z: town.z + Math.sin(bearing) * edge }
  for (const room of [BERTH, CLEAR]) {
    const blocked = (point: Point) => homes.any(point, room) || others.any(point, CLEAR)
    const path = findRoute(source, end, land, [], false, { cell: NARROW, blocked, overWater: true })
    if (path) {
      return taut(path, land, blocked)
    }
  }
  return null
}

function taut(path: readonly Point[], land: Land, blocked: (point: Point) => boolean): Point[] {
  const open = (from: Point, to: Point) => {
    const start = land.sample(from.x, from.z).height
    const end = land.sample(to.x, to.z).height
    const steps = walked([from, to], 4)
    return steps.every((point, i) => !blocked(point) && Math.abs(land.sample(point.x, point.z).height - (start + ((end - start) * i) / steps.length)) < SAG)
  }
  const kept = [path[0]]
  for (let at = 0; at < path.length - 1; ) {
    let next = path.length - 1
    while (next > at + 1 && !open(path[at], path[next])) {
      next--
    }
    kept.push(path[next])
    at = next
  }
  return kept
}

export const walked = (path: readonly Point[], stride: number): Point[] =>
  path.slice(1).flatMap((end, i) => {
    const start = path[i]
    const count = Math.max(1, Math.ceil(gap(start, end) / stride))
    return Array.from({ length: count }, (_, step) => ({ x: start.x + ((end.x - start.x) * step) / count, z: start.z + ((end.z - start.z) * step) / count }))
  })
