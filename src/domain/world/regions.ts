import { fbm } from './noise'
import type { Column } from './presets'

export interface Region {
  forest: number
  steppe: number
  swamp: number
}

const SPREAD = 2.6
const LOWLAND = 60
const POOL = 0.56
const SURVEY = 48

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const blend = (a: number, b: number, t: number) => a + (b - a) * t

export function regionsOf(seed: number, extent: number): (u: number, v: number) => Region {
  const growth = (u: number, v: number) => fbm(u * SPREAD * extent, v * SPREAD * extent, seed + 71, 4)
  const damp = (u: number, v: number) => fbm(u * SPREAD * extent + 9.3, v * SPREAD * extent + 4.1, seed + 93, 4)
  const bounds = (noise: (u: number, v: number) => number) => {
    const values = Array.from({ length: SURVEY * SURVEY }, (_, i) => noise((i % SURVEY) / (SURVEY - 1), Math.floor(i / SURVEY) / (SURVEY - 1))).sort((a, b) => a - b)
    return (share: number) => values[Math.floor(share * (values.length - 1))]
  }
  const grown = bounds(growth)
  const soaked = bounds(damp)
  const [bare, thin, thick, dense] = [0.22, 0.34, 0.66, 0.78].map(grown)
  const [moist, sodden] = [0.62, 0.74].map(soaked)
  return (u, v) => {
    const here = growth(u, v)
    const steppe = 1 - smooth(bare, thin, here)
    const swamp = smooth(moist, sodden, damp(u, v)) * (1 - steppe)
    return { forest: smooth(thick, dense, here) * (1 - swamp), steppe, swamp }
  }
}

export function settleRegion(column: Column, region: Region, u: number, v: number, seed: number, extent: number): Column {
  if (column.height > LOWLAND || column.pond) {
    return column
  }
  const { forest, steppe, swamp } = region
  const pool = swamp > 0.6 && fbm(u * 40 * extent, v * 40 * extent, seed + 113, 3) > POOL ? swamp * 0.5 : 0
  return {
    ...column,
    sand: blend(column.sand, 0.6, steppe),
    soil: blend(blend(column.soil, 0.25, steppe), 0.8, forest),
    clay: blend(column.clay, 0.65, swamp),
    moisture: blend(blend(blend(column.moisture, 0.18, steppe), 0.75, forest), 0.96, swamp),
    vegetation: blend(blend(blend(column.vegetation, 0.4, steppe), 0.95, forest), 0.85, swamp),
    marsh: pool,
  }
}

export const woodedness = (region: Region): number => region.forest - region.steppe
