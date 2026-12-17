import type { Column } from './presets'

export type Point = [number, number]

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

export const smooth = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export const base: Column = { height: 20, loose: 4, sand: 0.1, clay: 0.2, soil: 0.6, ash: 0, moisture: 0.5, vegetation: 0.6, snow: 0 }

export function lineDistance(u: number, v: number, points: Point[]): number {
  let best = Infinity
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i]
    const [bx, by] = points[i + 1]
    const dx = bx - ax
    const dy = by - ay
    const t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))
    best = Math.min(best, Math.hypot(u - ax - dx * t, v - ay - dy * t))
  }
  return best
}

export function wander(points: Point[], amount: number, seed: number, wave: (x: number, y: number, seed: number) => number): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i]
    const [bx, by] = points[i + 1]
    for (let k = 0; k < 6; k++) {
      const t = k / 6
      const x = ax + (bx - ax) * t
      const y = ay + (by - ay) * t
      const nx = -(by - ay)
      const ny = bx - ax
      const norm = Math.hypot(nx, ny) || 1
      const push = (wave(x * 5, y * 5, seed) - 0.5) * amount
      out.push([x + (nx / norm) * push, y + (ny / norm) * push])
    }
  }
  out.push(points[points.length - 1])
  return out
}

export const hill = (u: number, v: number, cu: number, cv: number, radius: number, height: number): number => height * Math.exp(-((u - cu) ** 2 + (v - cv) ** 2) / (radius * radius))
