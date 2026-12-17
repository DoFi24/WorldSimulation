import type { Point } from './Land'

const CELL = 16
const FADE = 0.012

export class Scent {
  private readonly marks = new Map<number, number>()
  
  leave({ x, z }: Point, strength: number): void {
    const key = this.key(Math.floor(x / CELL), Math.floor(z / CELL))
    this.marks.set(key, Math.max(this.marks.get(key) ?? 0, strength))
  }
  
  fade(seconds: number): void {
    for (const [key, value] of this.marks) {
      const left = value - seconds * FADE
      if (left <= 0) {
        this.marks.delete(key)
      } else {
        this.marks.set(key, left)
      }
    }
  }
  
  clear(): void {
    this.marks.clear()
  }
  
  fresher({ x, z }: Point): Point | null {
    const column = Math.floor(x / CELL)
    const row = Math.floor(z / CELL)
    let best = this.marks.get(this.key(column, row)) ?? 0
    let found: Point | null = null
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const value = this.marks.get(this.key(column + dx, row + dz)) ?? 0
        if (value > best) {
          best = value
          found = { x: (column + dx + 0.5) * CELL, z: (row + dz + 0.5) * CELL }
        }
      }
    }
    return found
  }
  
  private key(column: number, row: number): number {
    return column * 4096 + row
  }
}
