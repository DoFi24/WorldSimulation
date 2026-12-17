import { rotationAt, type SynopticFrame } from './Synoptic'

export interface Cell {
  x: number
  z: number
  temperature: number
  rain: number
}

export const TORNADO_REST = 500

const THRESHOLD = 0.36
const HEAT_FROM = 12
const HEAT_FULL = 22
const POURING_FROM = 0.0006
const POURING_FULL = 0.002
const MINIMUM = 0.35
const REACH = 0.8

const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export const thunder = (cell: Cell): number => ramp(HEAT_FROM, HEAT_FULL, cell.temperature) * ramp(POURING_FROM, POURING_FULL, cell.rain)

export function tornadoSite(frame: SynopticFrame, cells: readonly Cell[]): { x: number; z: number; power: number } | null {
  let best: { x: number; z: number; index: number } | null = null
  for (const cell of cells) {
    const index = thunder(cell) * rotationAt(frame, cell.x, cell.z)
    if (index > THRESHOLD && (!best || index > best.index)) {
      best = { x: cell.x, z: cell.z, index }
    }
  }
  return best && { x: best.x, z: best.z, power: Math.min(1, MINIMUM + best.index * REACH) }
}
