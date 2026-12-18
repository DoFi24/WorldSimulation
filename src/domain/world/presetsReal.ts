import { fbm } from './noise'
import { base, clamp, lineDistance, smooth, type Point } from './presetKit'
import type { Column, Preset } from './presets'
import { CAIRO, OSH, PARIS, ROME, SANFRANCISCO, type RealCity } from './realTerrain'

interface Spec {
  id: string
  title: string
  city: RealCity
  scale: number
  climate: Preset['climate']
  sea?: boolean
  river: number
  arid?: boolean
  spring: { strength: number }
  soil: { loose: number; clay: number; soil: number; ash?: number; moisture: number; vegetation: number }
}

const RASTER = 256
const SOFT = 95

const pairs = (flat: number[]): Point[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]] as Point)

function distanceField(lines: number[][]): Float32Array {
  const field = new Float32Array(RASTER * RASTER).fill(1)
  if (lines.length === 0) {
    return field
  }
  const paths = lines.map(pairs)
  for (let r = 0; r < RASTER; r++) {
    for (let c = 0; c < RASTER; c++) {
      const u = c / (RASTER - 1)
      const v = r / (RASTER - 1)
      let best = 1
      for (const path of paths) {
        best = Math.min(best, lineDistance(u, v, path))
      }
      field[r * RASTER + c] = best
    }
  }
  return field
}

function sampleGrid(data: ArrayLike<number>, size: number, u: number, v: number): number {
  const x = clamp(u) * (size - 1)
  const y = clamp(v) * (size - 1)
  const x0 = Math.min(size - 2, Math.floor(x))
  const y0 = Math.min(size - 2, Math.floor(y))
  const fx = x - x0
  const fy = y - y0
  const top = data[y0 * size + x0] * (1 - fx) + data[y0 * size + x0 + 1] * fx
  const bottom = data[(y0 + 1) * size + x0] * (1 - fx) + data[(y0 + 1) * size + x0 + 1] * fx
  return top * (1 - fy) + bottom * fy
}

const coverAt = (city: RealCity, u: number, v: number): number => {
  const size = city.coverSize
  const column = Math.min(size - 1, Math.max(0, Math.round(u * (size - 1))))
  const row = Math.min(size - 1, Math.max(0, Math.round(v * (size - 1))))
  return Number(city.cover[row * size + column])
}

function withCover(column: Column, cover: number, arid: boolean): Column {
  switch (cover) {
    case 1:
      return { ...column, vegetation: Math.max(column.vegetation, 0.85), moisture: Math.max(column.moisture, 0.5), woods: 0.3 }
    case 2:
      return { ...column, vegetation: Math.max(column.vegetation, 0.5), woods: -0.2 }
    case 3:
      return { ...column, vegetation: arid ? Math.max(column.vegetation, 0.7) : 0.7, soil: 0.9, moisture: Math.max(column.moisture, 0.5), woods: -0.6 }
    case 4:
      return { ...column, vegetation: 0.12, soil: 0.2, loose: Math.min(column.loose, 1.5), woods: -0.6 }
    case 5:
      return { ...column, height: column.height - 1.6, pond: Math.max(column.pond ?? 0, 1.5), woods: -0.6 }
    case 6:
      return { ...column, sand: 0.9, soil: 0.03, vegetation: 0.02, woods: -0.6 }
    case 7:
      return { ...column, vegetation: Math.max(column.vegetation, 0.7), woods: 0.05 }
    default:
      return column
  }
}

const squash = (meters: number): number => (meters <= SOFT ? meters : SOFT + (meters - SOFT) * 0.4)

function cityPreset(spec: Spec): Preset {
  const { city } = spec
  let fields: { river: Float32Array; canal: Float32Array; stream: Float32Array } | null = null
  const distances = () => (fields ??= { river: distanceField(city.rivers), canal: distanceField(city.canals), stream: distanceField(city.streams) })
  const raise = (u: number, v: number): number => {
    const real = sampleGrid(city.heights, city.size, u, v)
    if (spec.sea) {
      return real <= 0 ? 12 : 12 + smooth(0, 2, real) * (10.5 + squash(real * spec.scale))
    }
    return 24 + squash(real * spec.scale)
  }
  const springs = (() => {
    const longest = [...city.rivers].sort((a, b) => b.length - a.length)[0]
    if (!longest) {
      return []
    }
    const first = pairs(longest)
    const start = sampleGrid(city.heights, city.size, first[0][0], first[0][1])
    const end = sampleGrid(city.heights, city.size, first[first.length - 1][0], first[first.length - 1][1])
    const [u, v] = start >= end ? first[0] : first[first.length - 1]
    return [{ u: clamp(u, 0.01, 0.99), v: clamp(v, 0.01, 0.99), strength: spec.spring.strength }]
  })()
  return {
    id: spec.id,
    title: spec.title,
    drains: !spec.sea,
    climate: spec.climate,
    column: (u, v, seed, extent) => {
      const field = distances()
      const near = (data: Float32Array) => sampleGrid(data, RASTER, u, v)
      const dr = near(field.river)
      const dc = near(field.canal)
      const ds = near(field.stream)
      const bed = (distance: number, half: number) => 1 - smooth(half * 0.45, half, distance)
      const channel = bed(dr, spec.river)
      const ditch = bed(dc, 0.0035)
      const brook = bed(ds, 0.003)
      const height = raise(u, v) + fbm(u * 24 * extent, v * 24 * extent, seed + 3) * 1.2 - channel * 2.5 - ditch * 1.2 - brook * 0.8
      const step = 0.006
      const slope = Math.hypot(raise(u + step, v) - raise(u - step, v), raise(u, v + step) - raise(u, v - step)) / (step * 2 * 1000)
      const flat = 1 - smooth(0.3, 0.9, slope)
      const wet = 1 - smooth(0.01, 0.09, Math.min(dr, dc * 2, ds * 2))
      const shore = spec.sea ? 1 - smooth(23, 27, height) : 0
      const cover = coverAt(city, u, v)
      const column: Column = {
        ...base,
        height,
        loose: Math.max(0.4, spec.soil.loose * (0.25 + 0.75 * flat)),
        sand: spec.arid ? 0.95 - wet * 0.7 : 0.12 + shore * 0.8,
        clay: spec.soil.clay,
        soil: spec.arid ? 0.02 + wet * 0.85 : spec.soil.soil * (1 - shore),
        ash: spec.soil.ash ?? 0,
        moisture: spec.arid ? 0.03 + wet * 0.75 : spec.soil.moisture + wet * 0.3,
        vegetation: spec.arid ? 0.02 + wet * 0.8 : Math.max(0, (spec.soil.vegetation + wet * 0.2) * (0.4 + 0.6 * flat) * (1 - shore)),
        snow: height > 125 ? 1.5 : 0,
        pond: Math.max(channel * 1.6, brook * 0.5, ditch * 0.4),
      }
      return withCover(column, cover, spec.arid === true)
    },
    springs,
  }
}

export const REAL_PRESETS: Preset[] = [
  cityPreset({ id: 'osh', title: 'Ош, Кыргызстан', city: OSH, scale: 0.3, climate: { baseTemperature: 13, rainfall: 0.55, seaLevel: 0, wind: 0.3 }, river: 0.007, spring: { strength: 1.2 }, soil: { loose: 6, clay: 0.3, soil: 0.6, moisture: 0.3, vegetation: 0.4 } }),
  cityPreset({ id: 'rome', title: 'Рим, Италия', city: ROME, scale: 0.55, climate: { baseTemperature: 16, rainfall: 0.8, seaLevel: 0, wind: 0.35 }, river: 0.008, spring: { strength: 1.3 }, soil: { loose: 6, clay: 0.25, soil: 0.65, ash: 0.15, moisture: 0.35, vegetation: 0.55 } }),
  cityPreset({ id: 'paris', title: 'Париж, Франция', city: PARIS, scale: 0.55, climate: { baseTemperature: 11, rainfall: 0.9, seaLevel: 0, wind: 0.4 }, river: 0.009, spring: { strength: 1.6 }, soil: { loose: 6, clay: 0.3, soil: 0.7, moisture: 0.5, vegetation: 0.6 } }),
  cityPreset({ id: 'cairo', title: 'Каир, Египет', city: CAIRO, scale: 0.5, climate: { baseTemperature: 25, rainfall: 0.04, seaLevel: 0, wind: 0.5 }, river: 0.02, arid: true, spring: { strength: 3 }, soil: { loose: 6, clay: 0.3, soil: 0.8, moisture: 0.3, vegetation: 0.5 } }),
  cityPreset({ id: 'sanfrancisco', title: 'Сан-Франциско, США', city: SANFRANCISCO, scale: 0.35, climate: { baseTemperature: 14, rainfall: 0.7, seaLevel: 22, wind: 0.7 }, sea: true, river: 0.004, spring: { strength: 0.3 }, soil: { loose: 5, clay: 0.15, soil: 0.5, moisture: 0.6, vegetation: 0.5 } }),
]
