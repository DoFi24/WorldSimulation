export interface Eye {
  x: number
  y: number
  z: number
}

export interface Sight {
  x: number
  z: number
  radius: number
  eye: Eye
  sees: (point: { x: number; z: number }, margin: number) => boolean
  away: (point: { x: number; z: number }, height: number) => number
}

const FARTHEST = 2400
const EDGE = 24
const PERSON_RANGE = 250
const SMALL = 1.8
const MEDIUM = 2.6
const RANGES = { small: 230, medium: 360, large: 520 }

export const rangeOf = (size: number | 'person'): number => (size === 'person' ? PERSON_RANGE : size < SMALL ? RANGES.small : size < MEDIUM ? RANGES.medium : RANGES.large)

export function sightOf(eye: Eye, direction: Eye, ground: number, fov: number, aspect: number): Sight {
  const forward = norm(direction.x, direction.y, direction.z)
  const flatAhead = Math.hypot(forward.x, forward.z)
  const right = flatAhead < 0.001 ? { x: 1, y: 0, z: 0 } : norm(-forward.z, 0, forward.x)
  const up = { x: right.y * forward.z - right.z * forward.y, y: right.z * forward.x - right.x * forward.z, z: right.x * forward.y - right.y * forward.x }
  const half = Math.tan((fov * Math.PI) / 360)
  const hits = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const ray = norm(
      forward.x + right.x * sx * half * aspect + up.x * sy * half,
      forward.y + right.y * sx * half * aspect + up.y * sy * half,
      forward.z + right.z * sx * half * aspect + up.z * sy * half,
    )
    const reach = ray.y < -0.001 ? Math.min(FARTHEST, (ground - eye.y) / ray.y) : FARTHEST
    const flat = Math.hypot(ray.x, ray.z) || 1
    const run = ray.y < -0.001 ? reach * flat : FARTHEST
    return { x: eye.x + (ray.x / flat) * Math.min(run, FARTHEST), z: eye.z + (ray.z / flat) * Math.min(run, FARTHEST) }
  })
  const x = hits.reduce((sum, hit) => sum + hit.x, 0) / hits.length
  const z = hits.reduce((sum, hit) => sum + hit.z, 0) / hits.length
  const turn = Math.sign(hits.reduce((sum, hit, i) => sum + (hit.x * hits[(i + 1) % hits.length].z - hits[(i + 1) % hits.length].x * hit.z), 0)) || 1
  const radius = Math.max(...hits.map(hit => Math.hypot(hit.x - x, hit.z - z))) + EDGE
  return {
    x,
    z,
    radius,
    eye,
    sees: (point, margin) => hits.every((hit, i) => outside(hit, hits[(i + 1) % hits.length], point, turn) >= -margin),
    away: (point, height) => Math.hypot(point.x - eye.x, height - eye.y, point.z - eye.z),
  }
}

function norm(x: number, y: number, z: number): { x: number; y: number; z: number } {
  const length = Math.hypot(x, y, z) || 1
  return { x: x / length, y: y / length, z: z / length }
}

function outside(a: { x: number; z: number }, b: { x: number; z: number }, point: { x: number; z: number }, turn: number): number {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
  return (turn * ((b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x))) / length
}
