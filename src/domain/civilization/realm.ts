import { knows } from '../knowledge/learning'
import type { Point } from '../life/Land'
import type { Highway, Relic, Settlement } from './settlement'

export type Layer = 'none' | 'people' | 'hunger' | 'disease' | 'war' | 'trade' | 'realms'
export const LAYERS: Layer[] = ['none', 'people', 'hunger', 'disease', 'war', 'trade', 'realms']

export interface RealmInput {
  towns: readonly Settlement[]
  roads: readonly Highway[]
  fields: readonly Point[]
  relics: readonly Relic[]
  plot: number
  size: number
  layer: Layer
}

export interface RealmSheets {
  tint: Uint8Array
  marks: Uint8Array
  extra: Uint8Array
  scars: Uint8Array
}

const FRIEND = 0.35
const BASE_REACH = 70
const REACH_PER_ROOT = 14
const MIN_PEOPLE_FOR_STATE = 6
const WOBBLE = 0.24

const ripple = (x: number, y: number, seed: number): number => (Math.sin(x * 0.09 + seed * 1.7) * Math.sin(y * 0.11 + seed * 0.9) + 0.5 * Math.sin(x * 0.21 + y * 0.17 + seed)) / 1.5

export const reachOf = (town: Settlement): number => BASE_REACH + REACH_PER_ROOT * Math.sqrt(Math.max(0, town.people))

export function statesOf(towns: readonly Settlement[]): Map<number, number> {
  const parent = new Map<number, number>(towns.map(town => [town.id, town.id]))
  const find = (id: number): number => {
    let root = id
    while (parent.get(root) !== root) {
      root = parent.get(root)!
    }
    parent.set(id, root)
    return root
  }
  const join = (a: number, b: number) => {
    const [x, y] = [find(a), find(b)]
    if (x !== y) {
      parent.set(Math.max(x, y), Math.min(x, y))
    }
  }
  for (const town of towns) {
    if (town.parent !== null && parent.has(town.parent)) {
      join(town.id, town.parent)
    }
    for (const other of towns) {
      if (other.id > town.id && Math.max(town.ties?.[other.id] ?? 0, other.ties?.[town.id] ?? 0) > FRIEND) {
        join(town.id, other.id)
      }
    }
  }
  return new Map(towns.map(town => [town.id, find(town.id)]))
}

export function stateColor(state: number): [number, number, number] {
  const hue = ((state * 0.61803398875) % 1 + 1) % 1
  const k = (n: number) => (n + hue * 6) % 6
  const channel = (n: number) => 0.62 - 0.38 * Math.max(0, Math.min(k(n), 4 - k(n), 1))
  return [Math.round(channel(5) * 255), Math.round(channel(3) * 255), Math.round(channel(1) * 255)]
}

function dab(sheet: Uint8Array, size: number, channel: number, x: number, y: number, radius: number, strength: number): void {
  for (let row = Math.max(0, Math.floor(y - radius)); row <= Math.min(size - 1, Math.ceil(y + radius)); row++) {
    for (let column = Math.max(0, Math.floor(x - radius)); column <= Math.min(size - 1, Math.ceil(x + radius)); column++) {
      const fade = Math.min(1, Math.max(0, 2 - (2 * Math.hypot(column - x, row - y)) / Math.max(0.5, radius)))
      const at = (row * size + column) * 4 + channel
      sheet[at] = Math.max(sheet[at], Math.round(strength * fade))
    }
  }
}

function stroke(sheet: Uint8Array, size: number, channel: number, a: Point, b: Point, radius: number, strength: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)))
  for (let i = 0; i <= steps; i++) {
    dab(sheet, size, channel, a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, radius, strength)
  }
}

const TINT = 0
const MARK_ROAD = 0
const MARK_WAR = 1
const MARK_FIELD = 2
const MARK_BORDER = 3
const EXTRA_LIGHT = 0
const EXTRA_RUIN = 1
const EXTRA_CLEARED = 2
const EXTRA_LAYER = 3
const SCAR_BURN = 0
const SCAR_SICK = 1
const SCAR_STARVE = 2

export function paintRealm({ towns, roads, fields, relics, plot, size, layer }: RealmInput): RealmSheets {
  const tint = new Uint8Array(size * size * 4)
  const marks = new Uint8Array(size * size * 4)
  const extra = new Uint8Array(size * size * 4)
  const scars = new Uint8Array(size * size * 4)
  const scale = size / plot
  const px = (point: Point) => ({ x: point.x * scale, z: point.z * scale })
  const living = towns.filter(town => town.houses.length > 0 && town.people >= MIN_PEOPLE_FOR_STATE)
  const states = statesOf(living)
  const owner = new Int32Array(size * size).fill(-1)
  const near = new Float32Array(size * size).fill(1)
  for (const town of living) {
    const reach = reachOf(town) * scale
    const at = px(town)
    const state = states.get(town.id)!
    for (let row = Math.max(0, Math.floor(at.z - reach)); row <= Math.min(size - 1, Math.ceil(at.z + reach)); row++) {
      for (let column = Math.max(0, Math.floor(at.x - reach)); column <= Math.min(size - 1, Math.ceil(at.x + reach)); column++) {
        const gap = (Math.hypot(column - at.x, row - at.z) / reach) * (1 - WOBBLE * ripple(column, row, town.id))
        const cell = row * size + column
        if (gap < near[cell]) {
          near[cell] = gap
          owner[cell] = state
        }
      }
    }
  }
  const sick = new Set(living.filter(town => town.plague).map(town => states.get(town.id)))
  for (let cell = 0; cell < size * size; cell++) {
    if (owner[cell] < 0) {
      continue
    }
    const [r, g, b] = stateColor(owner[cell])
    const weak = sick.has(owner[cell]) ? 0.5 : 0
    tint[cell * 4 + TINT] = Math.round(r * (1 - weak) + 150 * weak)
    tint[cell * 4 + 1] = Math.round(g * (1 - weak) + 190 * weak)
    tint[cell * 4 + 2] = Math.round(b * (1 - weak) + 60 * weak)
    tint[cell * 4 + 3] = Math.round(255 * Math.min(1, Math.sqrt(1 - near[cell]) * 1.1))
    const column = cell % size
    const row = Math.floor(cell / size)
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
      const nx = column + dx
      const nz = row + dz
      return nx < 0 || nz < 0 || nx >= size || nz >= size || owner[nz * size + nx] !== owner[cell]
    })
    if (edge && near[cell] > 0.15) {
      marks[cell * 4 + MARK_BORDER] = 255
    }
  }
  for (const road of roads) {
    const paved = knows(road.from as Settlement, 'paving') || knows(road.to as Settlement, 'paving')
    const traffic = Math.min(8, (road.to as Settlement).traffic ?? 0)
    const width = 1.4 + traffic * 0.18
    for (let k = 1; k < road.path.length; k++) {
      stroke(marks, size, MARK_ROAD, px(road.path[k - 1]), px(road.path[k]), width, paved ? 255 : 160)
    }
  }
  for (const field of fields) {
    const at = px(field)
    dab(marks, size, MARK_FIELD, at.x, at.z, Math.max(2, 11 * scale), 230)
  }
  for (const town of living) {
    const at = px(town)
    const lit = Math.min(255, 110 + town.people * 1.2)
    dab(extra, size, EXTRA_LIGHT, at.x, at.z, Math.max(2, (22 + 3 * Math.sqrt(town.people)) * scale), lit)
    dab(extra, size, EXTRA_CLEARED, at.x, at.z, Math.max(3, (38 + 7 * Math.sqrt(town.people)) * scale), 170)
    town.houses.forEach(house => dab(extra, size, EXTRA_LIGHT, house.x * scale, house.z * scale, Math.max(1, 6 * scale), 200))
    if (town.wall && town.wall.length > 0 || town.palisade) {
      const radius = (30 + 3.2 * Math.sqrt(town.people)) * scale
      for (let step = 0; step < 48; step++) {
        const angle = (step / 48) * Math.PI * 2
        dab(marks, size, MARK_BORDER, at.x + Math.cos(angle) * radius, at.z + Math.sin(angle) * radius, 1.1, 255)
      }
    }
    if (town.raid) {
      const target = towns.find(other => other.id === town.raid!.target)
      if (target) {
        stroke(marks, size, MARK_WAR, at, px(target), 1.6, 255)
      }
    }
    const scar = Math.max(3, (30 + 5 * Math.sqrt(town.people)) * scale)
    if ((town.burnt ?? 0) > 0.1) {
      dab(scars, size, SCAR_BURN, at.x, at.z, scar, Math.min(255, 90 + (town.burnt ?? 0) * 120))
    }
    if (town.plague || (town.ailing ?? 0) > 2) {
      dab(scars, size, SCAR_SICK, at.x, at.z, scar, town.plague ? 220 : 120)
    }
    if (town.hungry) {
      dab(scars, size, SCAR_STARVE, at.x, at.z, scar * 1.3, 200)
    }
    if ((town.burnt ?? 0) > 0.3 || (town.losses ?? 0) > 3) {
      dab(marks, size, MARK_WAR, at.x, at.z, Math.max(3, 40 * scale), Math.min(255, 110 + (town.burnt ?? 0) * 60))
    }
  }
  const victims = new Set(living.flatMap(town => (town.raid ? [town.raid.target] : [])))
  for (const town of living.filter(candidate => victims.has(candidate.id))) {
    const at = px(town)
    const reach = reachOf(town) * scale
    for (let row = Math.max(0, Math.floor(at.z - reach)); row <= Math.min(size - 1, Math.ceil(at.z + reach)); row++) {
      for (let column = Math.max(0, Math.floor(at.x - reach)); column <= Math.min(size - 1, Math.ceil(at.x + reach)); column++) {
        const cell = (row * size + column) * 4
        if (marks[cell + MARK_BORDER] > 0 && Math.hypot(column - at.x, row - at.z) < reach * 1.05) {
          marks[cell + MARK_WAR] = Math.max(marks[cell + MARK_WAR], 230)
        }
      }
    }
  }
  for (const relic of relics) {
    const at = px(relic)
    dab(extra, size, EXTRA_RUIN, at.x, at.z, Math.max(2, 20 * scale), Math.min(255, 120 + relic.age / 8))
  }
  const biggest = Math.max(1, ...living.map(town => town.people))
  for (const town of living) {
    const at = px(town)
    const reach = Math.max(3, reachOf(town) * 0.7 * scale)
    const value = layerValue(layer, town, biggest)
    if (value > 0) {
      dab(extra, size, EXTRA_LAYER, at.x, at.z, reach, value)
    }
  }
  return { tint, marks, extra, scars }
}

export function layerValue(layer: Layer, town: Settlement, biggest: number): number {
  switch (layer) {
    case 'people': return Math.min(255, 40 + (town.people / biggest) * 215)
    case 'hunger': return town.hungry ? 255 : Math.max(0, Math.min(255, 255 * (1 - town.food / Math.max(1, town.people * 8))))
    case 'disease': return town.plague ? 255 : Math.min(200, (town.ailing ?? 0) * 25)
    case 'war': return town.raid ? 255 : town.quarrel > town.age ? 180 : 0
    case 'trade': return Math.min(255, (town.traffic ?? 0) * 40)
    default: return 0
  }
}
