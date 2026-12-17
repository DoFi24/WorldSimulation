import { fbm, ridged } from './noise'
import { base, hill, lineDistance, smooth, wander, type Point } from './presetKit'
import type { Column, Preset } from './presets'

const course = (points: Point[], amount: number, seed: number) => wander(points, amount, seed, (x, y, s) => fbm(x, y, s, 3))

const ground = (height: number, extra: Partial<Column> = {}): Column => ({ ...base, height, ...extra })

const steppe: Preset = {
  id: 'steppe',
  title: 'Степь',
  drains: true,
  climate: { baseTemperature: 7, rainfall: 0.55, seaLevel: 0, wind: 0.8 },
  column: (u, v, seed, extent) => {
    const river = course([[0, 0.3], [0.3, 0.42], [0.5, 0.55], [0.75, 0.5], [1, 0.66]], 0.12, seed)
    const dr = lineDistance(u, v, river)
    const bed = 1 - smooth(0.006, 0.018, dr)
    const mound = hill(u, v, 0.28, 0.72, 0.05, 14) + hill(u, v, 0.72, 0.22, 0.04, 11)
    const height = 30 - u * 8 + fbm(u * 3 * extent, v * 3 * extent, seed + 2) * 16 + fbm(u * 10 * extent, v * 10 * extent, seed + 5) * 3 + mound - bed * 2.5
    return ground(height, { loose: 7, sand: 0.1, clay: 0.3, soil: 0.9, moisture: 0.3 + (1 - smooth(0.02, 0.12, dr)) * 0.4, vegetation: 0.55, pond: bed * 0.9 })
  },
  springs: [{ u: 0.02, v: 0.3, strength: 1.0 }],
}

const tundra: Preset = {
  id: 'tundra',
  title: 'Тундра',
  drains: true,
  climate: { baseTemperature: -6, rainfall: 0.6, seaLevel: 0, wind: 0.7 },
  column: (u, v, seed, extent) => {
    const lake = smooth(0.54, 0.62, fbm(u * 7 * extent, v * 7 * extent, seed + 30))
    const patch = fbm(u * 9 * extent, v * 9 * extent, seed + 8)
    const height = 24 + fbm(u * 3 * extent, v * 3 * extent, seed) * 12 + patch * 3 - lake * 2
    return ground(height, { loose: 2, soil: 0.3, clay: 0.25, moisture: 0.6, vegetation: 0.28, snow: patch > 0.52 ? 0.6 : 0, pond: lake * 1.5 })
  },
  springs: [],
}

const jungle: Preset = {
  id: 'jungle',
  title: 'Джунгли',
  drains: true,
  climate: { baseTemperature: 27, rainfall: 2, seaLevel: 0, wind: 0.3 },
  column: (u, v, seed, extent) => {
    const first = course([[0.15, 0], [0.3, 0.3], [0.2, 0.6], [0.4, 1]], 0.14, seed + 1)
    const second = course([[0.9, 0.1], [0.7, 0.4], [0.75, 0.7], [0.6, 1]], 0.14, seed + 2)
    const dr = Math.min(lineDistance(u, v, first), lineDistance(u, v, second))
    const bed = 1 - smooth(0.007, 0.02, dr)
    const height = 34 - v * 10 + ridged(u * 3 * extent, v * 3 * extent, seed) * 48 + fbm(u * 8 * extent, v * 8 * extent, seed + 4) * 8 - bed * 4
    return ground(height, { loose: 8, soil: 0.85, clay: 0.3, moisture: 0.95, vegetation: 0.98, pond: bed * 1.1 })
  },
  springs: [{ u: 0.15, v: 0.01, strength: 1.3 }, { u: 0.9, v: 0.1, strength: 1.1 }],
}

const archipelago: Preset = {
  id: 'archipelago',
  title: 'Архипелаг',
  climate: { baseTemperature: 24, rainfall: 1.3, seaLevel: 22, wind: 0.6 },
  column: (u, v, seed, extent) => {
    const land = smooth(0.5, 0.6, fbm(u * 4.5 * extent, v * 4.5 * extent, seed + 7))
    const height = 10 + land * (15 + ridged(u * 6 * extent, v * 6 * extent, seed) * 38 * land + fbm(u * 12 * extent, v * 12 * extent, seed + 3) * 3)
    const beach = 1 - smooth(23, 28, height)
    return ground(height, { loose: 5, sand: 0.1 + beach * 0.85, soil: 0.6 * (1 - beach), clay: 0.15, moisture: 0.75, vegetation: 0.85 * (1 - beach) })
  },
  springs: [],
}

const delta: Preset = {
  id: 'delta',
  title: 'Дельта реки',
  climate: { baseTemperature: 22, rainfall: 1, seaLevel: 22, wind: 0.5 },
  column: (u, v, seed, extent) => {
    const trunk = course([[0.5, 0], [0.5, 0.45]], 0.04, seed)
    const arms: Point[][] = [
      course([[0.5, 0.45], [0.35, 0.65], [0.22, 0.85]], 0.05, seed + 1),
      course([[0.5, 0.45], [0.5, 0.65], [0.52, 0.88]], 0.04, seed + 2),
      course([[0.5, 0.45], [0.66, 0.65], [0.8, 0.84]], 0.05, seed + 3),
    ]
    const dr = Math.min(lineDistance(u, v, trunk), ...arms.map(arm => lineDistance(u, v, arm)))
    const bed = 1 - smooth(0.008, 0.022, dr)
    const shore = 0.74 + (fbm(u * 5 * extent, 2.2, seed + 6) - 0.5) * 0.14
    const level = v < shore ? 23 + (shore - v) * 10 : 23 - (v - shore) * 36
    const height = level + fbm(u * 12 * extent, v * 12 * extent, seed + 9) * 1.2 - bed * 1.8
    const wet = height < 24.2 && v < shore ? 1 : 0
    return ground(height, { loose: 6, sand: 0.2, clay: 0.4, soil: 0.8, moisture: 0.85, vegetation: 0.75, marsh: wet * 0.25, pond: v < shore ? bed * 1.4 : 0 })
  },
  springs: [{ u: 0.5, v: 0.02, strength: 2 }],
}

const fjords: Preset = {
  id: 'fjords',
  title: 'Фьорды',
  climate: { baseTemperature: 6, rainfall: 1.6, seaLevel: 22, wind: 0.7 },
  column: (u, v, seed, extent) => {
    const cuts = [
      course([[0.22, 1], [0.25, 0.6], [0.3, 0.25]], 0.05, seed + 1),
      course([[0.55, 1], [0.5, 0.55], [0.58, 0.15]], 0.05, seed + 2),
      course([[0.85, 1], [0.8, 0.65], [0.72, 0.4]], 0.05, seed + 3),
    ]
    const dr = Math.min(...cuts.map(cut => lineDistance(u, v, cut)))
    const coast = smooth(0.8, 0.52, v + (fbm(u * 5 * extent, 4.1, seed + 5) - 0.5) * 0.14)
    const mass = 30 + ridged(u * 3 * extent, v * 3 * extent, seed) * 170
    const gorge = 1 - smooth(0.012, 0.04, dr)
    const height = 6 + coast * mass * (1 - gorge * 0.96) + fbm(u * 10 * extent, v * 10 * extent, seed + 6) * 4 * coast
    return ground(height, { loose: height > 60 ? 1.2 : 3.5, soil: 0.4, moisture: 0.7, vegetation: height < 70 ? 0.55 : 0.05, snow: height > 125 ? 3 : 0 })
  },
  springs: [],
}

const lakes: Preset = {
  id: 'lakes',
  title: 'Край озёр',
  drains: true,
  zones: true,
  climate: { baseTemperature: 9, rainfall: 1.1, seaLevel: 0, wind: 0.4 },
  column: (u, v, seed, extent) => {
    const lake = smooth(0.4, 0.34, fbm(u * 5 * extent, v * 5 * extent, seed + 21))
    const height = 30 + fbm(u * 3 * extent, v * 3 * extent, seed + 1) * 14 + ridged(u * 4 * extent, v * 4 * extent, seed) * 16 - lake * 4
    return ground(height, { loose: 6, moisture: 0.65, vegetation: 0.7, pond: lake * 2.8 })
  },
  springs: [{ u: 0.5, v: 0.3, strength: 0.5 }],
}

const highlands: Preset = {
  id: 'highlands',
  title: 'Нагорье',
  drains: true,
  zones: true,
  climate: { baseTemperature: 8, rainfall: 1, seaLevel: 0, wind: 0.7 },
  column: (u, v, seed, extent) => {
    const mesa = smooth(0.46, 0.56, fbm(u * 2 * extent, v * 2 * extent, seed + 12))
    const height = 60 + mesa * 40 + ridged(u * 3 * extent, v * 3 * extent, seed) * 34 + fbm(u * 9 * extent, v * 9 * extent, seed + 4) * 8
    return ground(height, { loose: mesa > 0.5 ? 1.5 : 4, soil: 0.45, moisture: 0.5, vegetation: 0.5, snow: height > 118 ? 1.5 : 0 })
  },
  springs: [{ u: 0.3, v: 0.2, strength: 0.9 }, { u: 0.7, v: 0.6, strength: 0.7 }],
}

const oasis: Preset = {
  id: 'oasis',
  title: 'Оазис',
  climate: { baseTemperature: 35, rainfall: 0.08, seaLevel: 0, wind: 0.6 },
  column: (u, v, seed, extent) => {
    const distance = Math.hypot(u - 0.5, v - 0.5)
    const warp = fbm(u * 3 * extent, v * 3 * extent, seed + 1) * 3
    const dunes = Math.pow(1 - Math.abs(Math.sin(((u * 12 + v * 6) * extent + warp) * Math.PI * 0.5)), 1.5) * 12
    const green = 1 - smooth(0.1, 0.24, distance + (fbm(u * 8 * extent, v * 8 * extent, seed + 4) - 0.5) * 0.06)
    const lake = 1 - smooth(0.04, 0.075, distance)
    const height = 26 + dunes * (1 - green * 0.85) + fbm(u * 8 * extent, v * 8 * extent, seed) * 4 - lake * 2.5
    return ground(height, { loose: 8, sand: 0.95 - green * 0.6, clay: 0.05, soil: 0.02 + green * 0.7, moisture: 0.04 + green * 0.8, vegetation: 0.02 + green * 0.8, pond: lake * 2.2 })
  },
  springs: [{ u: 0.5, v: 0.5, strength: 0.15 }],
}

export const MORE_PRESETS: Preset[] = [steppe, tundra, jungle, archipelago, delta, fjords, lakes, highlands, oasis]
