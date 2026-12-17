import { YEAR_SECONDS } from '../time/Calendar'

export interface Mass {
  shift: number
  humidity: number
}

export interface Low {
  x: number
  z: number
  radius: number
  strength: number
}

export interface Front {
  nx: number
  nz: number
  psi: number
  inverseSpacing: number
  wobble: { amp: number; wave: number; phase: number }
  sharp: number
  warm: Mass
  cold: Mass
  lift: number
}

export interface SynopticFrame {
  wind: { x: number; z: number }
  front: Front
  lows: Low[]
  wetness: number
}

const TAU = Math.PI * 2
const SPACING = 1800
const FRONT_SPEED = 40
const MEAN_WIND = 0.9
const WESTERLY = 1.6
const SLANT = 0.35
const WOBBLE = 0.18
const WOBBLE_WAVE = TAU / 2400
const SHARP = 2.2
const LIFT = 0.5
const LOW_RADIUS = 520
const LOW_STRENGTH = 1.3
const INFLOW = 0.42
const WARM_HUMIDITY = 1.1
const COLD_HUMIDITY = 0.5
const SEA_LEVEL_PRESSURE = 1013
const HIGH_PRESSURE = 3
const DEPTH = 9
const RINGING = 0.5
const BOUNDARY = 0.44
const SPIN_FULL = 0.5

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const wave = (time: number, years: number, phase: number) => Math.sin((time / (YEAR_SECONDS * years)) * TAU + phase * TAU)

export class Synoptic {
  private constructor(private readonly phases: number[]) {}
  
  static from(random: () => number): Synoptic {
    return new Synoptic(Array.from({ length: 10 }, () => random()))
  }
  
  static restore(phases: readonly number[]): Synoptic {
    return new Synoptic([...phases])
  }
  
  snapshot(): number[] {
    return [...this.phases]
  }
  
  frame(time: number, shift: number, windScale: number, plot: number): SynopticFrame {
    const [direction, slant, timing, dampness, bend, drift, deepening] = this.phases
    const winter = clamp(0.5 - shift / 36, 0.2, 1)
    const course = (direction - 0.5) * WESTERLY + wave(time, 0.9, slant) * 0.15
    const speed = MEAN_WIND * (0.75 + 0.5 * winter) * (0.8 + 0.4 * wave(time, 0.31, timing))
    const wetness = 1 + 0.3 * wave(time, 6.3, dampness)
    const along = course + SLANT
    const front: Front = {
      nx: Math.cos(along),
      nz: Math.sin(along),
      psi: (FRONT_SPEED * windScale * time) / SPACING + 0.08 * wave(time, 1.7, timing),
      inverseSpacing: 1 / SPACING,
      wobble: { amp: WOBBLE, wave: WOBBLE_WAVE, phase: bend * TAU + time * 0.02 },
      sharp: SHARP,
      warm: { shift: 1.5 + 5 * winter, humidity: WARM_HUMIDITY * wetness * (0.95 + 0.35 * winter) },
      cold: { shift: -(2 + 6 * winter), humidity: COLD_HUMIDITY * wetness },
      lift: LIFT * (0.8 + 0.7 * winter),
    }
    const centre = { x: plot / 2, z: plot / 2 }
    const crossing = (centre.x * front.nx + centre.z * front.nz) * front.inverseSpacing - front.psi
    const lows = [0, 1].map(k => {
      const boundary = Math.round(crossing - BOUNDARY) + k + BOUNDARY
      const s = (boundary + front.psi) * SPACING
      const q = plot / 2 + 0.42 * plot * wave(time, 0.8, drift + k * 0.5)
      const strength = LOW_STRENGTH * windScale * (0.5 + 0.5 * winter) * (0.35 + 0.65 * (0.5 + 0.5 * wave(time, 0.5, deepening + k * 0.3))) * (k === 0 ? 1 : 0.55)
      return { x: front.nx * s - front.nz * q, z: front.nz * s + front.nx * q, radius: LOW_RADIUS, strength }
    })
    return { wind: { x: Math.cos(course) * speed * windScale, z: Math.sin(course) * speed * windScale }, front, lows, wetness }
  }
}

function phaseOf(front: Front, x: number, z: number): number {
  const along = (x * front.nx + z * front.nz) * front.inverseSpacing - front.psi
  const across = -x * front.nz + z * front.nx
  return along + front.wobble.amp * Math.sin(front.wobble.wave * across + front.wobble.phase)
}

export const massAt = (frame: SynopticFrame, x: number, z: number): number => Math.tanh(frame.front.sharp * Math.sin(TAU * phaseOf(frame.front, x, z)))

export function windAt(frame: SynopticFrame, x: number, z: number): { x: number; z: number } {
  let wx = frame.wind.x
  let wz = frame.wind.z
  for (const low of frame.lows) {
    const dx = x - low.x
    const dz = z - low.z
    const reach = Math.hypot(dx, dz)
    if (reach < 1) {
      continue
    }
    const speed = low.strength * (reach / low.radius) * Math.exp(1 - reach / low.radius)
    const turn = Math.cos(INFLOW)
    const inward = Math.sin(INFLOW)
    wx += speed * ((dz / reach) * turn - (dx / reach) * inward)
    wz += speed * ((-dx / reach) * turn - (dz / reach) * inward)
  }
  return { x: wx, z: wz }
}

export function pressureAt(frame: SynopticFrame, x: number, z: number): number {
  const deep = frame.lows.reduce((sum, low) => sum + low.strength * DEPTH * Math.exp(-0.8 * (Math.hypot(x - low.x, z - low.z) / low.radius) ** 2), 0)
  return SEA_LEVEL_PRESSURE - massAt(frame, x, z) * HIGH_PRESSURE - deep
}

export const rotationAt = (frame: SynopticFrame, x: number, z: number): number =>
  clamp(frame.lows.reduce((sum, low) => sum + low.strength * Math.exp(-(((Math.hypot(x - low.x, z - low.z) - 0.8 * low.radius) / (RINGING * low.radius)) ** 2)), 0) / SPIN_FULL, 0, 1)

export function packSky(frame: SynopticFrame, overridden: boolean): number[] {
  const { front, lows } = frame
  const low = (item: Low | undefined) => (item ? [item.x, item.z, item.radius, overridden ? 0 : item.strength] : [0, 0, 1, 0])
  return [
    front.nx, front.nz, front.psi, front.inverseSpacing,
    front.wobble.amp, front.wobble.wave, front.wobble.phase, front.sharp,
    front.warm.shift, front.warm.humidity, front.cold.shift, front.cold.humidity,
    front.lift, overridden ? 1 : 0, 0, 0,
    ...low(lows[0]),
    ...low(lows[1]),
  ]
}

const CALM = 0.3
const FRESH = 0.9
const STRONG = 1.8
const EDGE = 0.35
const SIDES = ['с запада', 'с северо-запада', 'с севера', 'с северо-востока', 'с востока', 'с юго-востока', 'с юга', 'с юго-запада']

export function describeWind(wind: { x: number; z: number }): string {
  const speed = Math.hypot(wind.x, wind.z)
  if (speed < CALM) {
    return 'штиль'
  }
  const side = SIDES[(Math.round(Math.atan2(wind.z, wind.x) / (TAU / 8)) + 8) % 8]
  const force = speed < FRESH ? 'слабый' : speed < STRONG ? 'свежий' : 'сильный'
  return `${force}, ${side}`
}

export function describeMass(mass: number): string {
  if (Math.abs(mass) < EDGE) {
    return 'на границе фронта'
  }
  return mass > 0 ? 'тёплый и влажный' : 'холодный и сухой'
}
