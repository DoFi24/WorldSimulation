import { fbm, ridged } from './noise'
import { base, clamp, smooth } from './presetKit'
import { MORE_PRESETS } from './presetsMore'
import { REAL_PRESETS } from './presetsReal'

export interface ClimateSettings {
  baseTemperature: number
  rainfall: number
  seaLevel: number
  wind: number
}

export interface Column {
  height: number
  loose: number
  sand: number
  clay: number
  soil: number
  ash: number
  moisture: number
  vegetation: number
  snow: number
  pond?: number
  marsh?: number
  woods?: number
}

export interface Preset {
  id: string
  title: string
  climate: ClimateSettings
  column: (u: number, v: number, seed: number, extent: number) => Column
  springs: { u: number; v: number; strength: number }[]
  drains?: boolean
  zones?: boolean
}

const FIRST_PRESETS: Preset[] = [
  {
    id: 'valley',
    title: 'Горная долина',
    drains: true,
    zones: true,
    climate: { baseTemperature: 14, rainfall: 1, seaLevel: 0, wind: 0.35 },
    column: (u, v, seed, extent) => {
      const bend = (fbm(v * 3 * extent, u * 0.5 * extent, seed + 5, 4) - 0.5) * 0.45
      const across = Math.abs(u - 0.5 - bend)
      const walls = smooth(0.06, 0.45, across)
      const mountains = ridged(u * 4 * extent, v * 4 * extent, seed) * 150 * walls
      const height = 18 + (1 - v) * 22 + mountains + fbm(u * 9 * extent, v * 9 * extent, seed + 9) * 14 - (1 - smooth(0.0, 0.05, across)) * 4
      const pond = Math.max(
        ...[
          { v: 0.3, side: 1 },
          { v: 0.55, side: -1 },
          { v: 0.78, side: 1 },
        ].map(oxbow => {
          const du = u - 0.5 - bend - oxbow.side * 0.045
          const gap = Math.abs(Math.hypot(du, v - oxbow.v) - 0.035)
          return du * oxbow.side > -0.008 ? 1 - smooth(0.004, 0.011, gap) : 0
        }),
      )
      return { ...base, height: height - pond * 3, loose: 7 - walls * 5.5, snow: height > 125 ? 1.5 : 0, pond: pond * 2.4 }
    },
    springs: [{ u: 0.5, v: 0.04, strength: 1.4 }, { u: 0.5, v: 0.36, strength: 0.5 }],
  },
  {
    id: 'coast',
    title: 'Морское побережье',
    drains: true,
    zones: true,
    climate: { baseTemperature: 16, rainfall: 1.1, seaLevel: 22, wind: 0.55 },
    column: (u, v, seed, extent) => {
      const side = Math.abs(seed) % 4
      const [depth, across] = [[v, u], [1 - v, u], [u, v], [1 - u, v]][side]
      const inland = depth - 0.165 - (fbm(across * 4 * extent, side + 0.5, seed + 13, 4) - 0.5) * 0.09
      const hills = ridged(u * 4 * extent, v * 4 * extent, seed) * 80 * smooth(0.45, 0.95, inland)
      const height = inland < 0 ? 19 - smooth(0, 0.08, -inland) * 17 : 22.8 + smooth(0, 0.04, inland) * 3 + inland * 36 + hills + fbm(u * 7 * extent, v * 7 * extent, seed + 4) * 2
      const beach = 1 - smooth(23.5, 26, height)
      return { ...base, height, loose: 5, sand: 0.1 + beach * 0.85, soil: 0.6 * (1 - beach), clay: 0.2 * (1 - beach), moisture: 0.65, vegetation: 0.75 * (1 - beach) }
    },
    springs: [],
  },
  {
    id: 'island',
    title: 'Остров',
    zones: true,
    climate: { baseTemperature: 21, rainfall: 1.2, seaLevel: 22, wind: 0.5 },
    column: (u, v, seed, extent) => {
      const distance = Math.hypot(u - 0.5, v - 0.5) * 2 + (fbm(u * 4 * extent, v * 4 * extent, seed + 3) - 0.5) * 0.55
      const land = 1 - smooth(0.25, 0.95, distance)
      const height = 6 + land * 36 + ridged(u * 5 * extent, v * 5 * extent, seed) * 85 * land * land + fbm(u * 12 * extent, v * 12 * extent, seed + 4) * 6
      const beach = 1 - smooth(23, 29, height)
      return { ...base, height, loose: 5, sand: 0.1 + beach * 0.85, soil: 0.6 * (1 - beach), clay: 0.2 * (1 - beach), moisture: 0.7, vegetation: 0.8 * (1 - beach) }
    },
    springs: [{ u: 0.48, v: 0.46, strength: 0.25 }],
  },
  {
    id: 'canyon',
    title: 'Каньон',
    climate: { baseTemperature: 24, rainfall: 0.5, seaLevel: 0, wind: 0.4 },
    column: (u, v, seed, extent) => {
      const bend = (fbm(v * 2.5, 1.3, seed + 2, 4) - 0.5) * 0.7
      const side = (fbm(u * 6 * extent, v * 6 * extent, seed + 11) - 0.5) * 0.12
      const across = Math.abs(u - 0.5 - bend + side)
      const raw = smooth(0.025, 0.2, across) * 4
      const terrace = (Math.floor(raw) + smooth(0.55, 1, raw - Math.floor(raw))) / 4
      const height = 22 + (1 - v) * 14 + terrace * 85 + fbm(u * 10 * extent, v * 10 * extent, seed) * 9
      return { ...base, height, loose: 1.6, sand: 0.55, clay: 0.35, soil: 0.1, moisture: 0.15, vegetation: 0.08 }
    },
    springs: [{ u: 0.5, v: 0.03, strength: 1.6 }],
  },
  {
    id: 'desert',
    title: 'Пустыня',
    climate: { baseTemperature: 33, rainfall: 0.12, seaLevel: 0, wind: 0.85 },
    column: (u, v, seed, extent) => {
      const warp = fbm(u * 3 * extent, v * 3 * extent, seed + 1) * 3
      const dunes = Math.pow(1 - Math.abs(Math.sin(((u * 14 + v * 5) * extent + warp) * Math.PI * 0.5)), 1.5) * 11
      const mesa = smooth(0.62, 0.72, fbm(u * 3.5 * extent, v * 3.5 * extent, seed + 8)) * 55
      const height = 24 + dunes * (1 - mesa / 55) + mesa + fbm(u * 8 * extent, v * 8 * extent, seed) * 8
      return { ...base, height, loose: mesa > 20 ? 0.8 : 9, sand: 0.95, clay: 0.03, soil: 0.02, moisture: 0.03, vegetation: 0.02 }
    },
    springs: [{ u: 0.3, v: 0.65, strength: 0.12 }],
  },
  {
    id: 'volcano',
    title: 'Вулканический край',
    climate: { baseTemperature: 18, rainfall: 0.8, seaLevel: 22, wind: 0.45 },
    column: (u, v, seed, extent) => {
      const distance = Math.hypot(u - 0.5, v - 0.5) * 2
      const cone = Math.pow(clamp(1 - distance / 0.75), 1.7) * 140
      const crater = (1 - smooth(0.04, 0.13, distance)) * 34
      const height = 12 + cone - crater + fbm(u * 8 * extent, v * 8 * extent, seed) * 16
      const ashy = smooth(30, 90, height)
      return { ...base, height, loose: 3.5, ash: ashy * 0.8, soil: 0.7 * (1 - ashy), clay: 0.1, sand: 0.1, vegetation: 0.7 * (1 - ashy) }
    },
    springs: [{ u: 0.5, v: 0.5, strength: -0.03 }],
  },
  {
    id: 'glacier',
    title: 'Ледниковые горы',
    climate: { baseTemperature: -1, rainfall: 1, seaLevel: 0, wind: 0.6 },
    column: (u, v, seed, extent) => {
      const height = 20 + ridged(u * 3.5 * extent, v * 3.5 * extent, seed) * 150 + fbm(u * 10 * extent, v * 10 * extent, seed + 6) * 10
      return { ...base, height, loose: 2.5, soil: 0.3, sand: 0.1, clay: 0.1, moisture: 0.6, vegetation: height < 65 ? 0.4 : 0, snow: height > 55 ? 3 : 0.4 }
    },
    springs: [],
  },
]

export const PRESETS: Preset[] = [...FIRST_PRESETS, ...MORE_PRESETS, ...REAL_PRESETS]

export const presetById = (id: string): Preset => PRESETS.find(preset => preset.id === id) ?? PRESETS[0]
