import type { Land } from './Land'

export interface Body {
  x: number
  z: number
  heading: number
  course: number
  speed: number
  pace: number
  stride: number
}

export interface Gait {
  turn: number
  accel: number
  ground: 'land' | 'water' | 'shore' | 'air'
}

const MARGIN = 4
const ICE = -4
const SUBSTEP = 0.1
const DETOURS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]

export const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle))

const towards = (value: number, target: number, limit: number) => value + Math.min(limit, Math.max(-limit, target - value))

function passable(land: Land, gait: Gait, x: number, z: number, height: number, reach: number): boolean {
  const edge = land.plotMeters - MARGIN
  if (x < MARGIN || z < MARGIN || x > edge || z > edge) {
    return false
  }
  if (gait.ground === 'air') {
    return true
  }
  const spot = land.sample(x, z)
  if (gait.ground === 'land' && spot.water > 0.4 && (land.deck?.(x, z) || spot.temperature < ICE)) {
    return true
  }
  if (spot.lava > 0.05 || spot.fire > 0.1 || land.solid?.(x, z)) {
    return false
  }
  if (gait.ground === 'water') {
    return spot.water > 0.3
  }
  if (gait.ground === 'land' && spot.water > 0.4) {
    return false
  }
  return Math.abs(spot.height - height) < Math.max(3, reach)
}

function clearCourse(body: Body, land: Land, gait: Gait, height: number): number {
  const near = Math.max(4, body.speed * 0.6)
  for (const detour of DETOURS) {
    const angle = body.course + detour
    const open = [near * 2, near, 1].every(reach => passable(land, gait, body.x + Math.cos(angle) * reach, body.z + Math.sin(angle) * reach, height, reach))
    if (open) {
      return wrapAngle(angle)
    }
  }
  return body.course
}

function step(body: Body, seconds: number, land: Land, gait: Gait): void {
  if (body.pace <= 0 && body.speed <= 0) {
    body.heading = wrapAngle(body.heading + Math.min(gait.turn * seconds, Math.max(-gait.turn * seconds, wrapAngle(body.course - body.heading))))
    return
  }
  const height = land.sample(body.x, body.z).height
  const stuck = !passable(land, gait, body.x, body.z, height, 1)
  const course = stuck || body.pace <= 0 ? body.course : clearCourse(body, land, gait, height)
  const rate = gait.turn * (course === body.course ? 1 : 2) * seconds
  body.course = course
  const turn = wrapAngle(course - body.heading)
  body.heading = wrapAngle(body.heading + Math.min(rate, Math.max(-rate, turn)))
  body.speed = towards(body.speed, body.pace, gait.accel * seconds)
  const distance = body.speed * seconds
  if (distance <= 0) {
    return
  }
  const x = body.x + Math.cos(body.heading) * distance
  const z = body.z + Math.sin(body.heading) * distance
  if (!stuck && !passable(land, gait, x, z, height, distance)) {
    body.speed = 0
    return
  }
  const edge = land.plotMeters - MARGIN
  body.x = Math.min(edge, Math.max(MARGIN, x))
  body.z = Math.min(edge, Math.max(MARGIN, z))
  body.stride += distance
}

export function steer(body: Body, seconds: number, land: Land, gait: Gait): void {
  for (let left = seconds; left > 1e-6; left -= SUBSTEP) {
    step(body, Math.min(left, SUBSTEP), land, gait)
  }
}
