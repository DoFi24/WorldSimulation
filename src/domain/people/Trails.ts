export interface Path {
  x: number
  z: number
  strength: number
}

const CELL = 4
const WORN = 30
const FULL = 90
const HEALING = 0.25

export class Trails {
  private readonly wear = new Map<number, number>()
  
  tread(x: number, z: number, distance: number): void {
    const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)
    this.wear.set(key, Math.min(FULL, (this.wear.get(key) ?? 0) + distance))
  }
  
  fade(seconds: number): void {
    for (const [key, value] of this.wear) {
      const left = value - seconds * HEALING
      if (left <= 0) {
        this.wear.delete(key)
      } else {
        this.wear.set(key, left)
      }
    }
  }
  
  clear(): void {
    this.wear.clear()
  }
  
  paths(): Path[] {
    const found: Path[] = []
    for (const [key, value] of this.wear) {
      if (value >= WORN) {
        const x = Math.floor(key / 4096)
        found.push({ x: (x + 0.5) * CELL, z: (key - x * 4096 + 0.5) * CELL, strength: (value - WORN) / (FULL - WORN) })
      }
    }
    return found
  }
}
