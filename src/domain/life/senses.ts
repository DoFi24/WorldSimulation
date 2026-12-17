import type { Point } from './Land'

export interface Senses {
  sight: number
  night: boolean
  cover: number
  wind?: Point
}

const NIGHT = 0.55
const COVERED = 0.55
const SCENT = 1.5

export function notices(observer: Point, target: Point, { sight, night, cover, wind }: Senses): boolean {
  const dx = target.x - observer.x
  const dz = target.z - observer.z
  const distance = Math.hypot(dx, dz)
  if (distance <= sight * (night ? NIGHT : 1) * (cover > 0.4 ? COVERED : 1)) {
    return true
  }
  const strength = wind ? Math.hypot(wind.x, wind.z) : 0
  if (!wind || strength === 0 || distance > sight * SCENT) {
    return false
  }
  return -(dx * wind.x + dz * wind.z) / (distance * strength) > 0.8
}
