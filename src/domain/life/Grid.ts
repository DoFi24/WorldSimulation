import type { Point } from './Land'

const CELL = 64

export class Grid<T extends Point> {
  private readonly cells = new Map<number, T[]>()
  
  constructor(items: readonly T[], private readonly size = CELL) {
    for (const item of items) {
      const key = this.key(Math.floor(item.x / this.size), Math.floor(item.z / this.size))
      const cell = this.cells.get(key)
      if (cell) {
        cell.push(item)
      } else {
        this.cells.set(key, [item])
      }
    }
  }
  
  near(center: Point, reach: number): T[] {
    const found: T[] = []
    for (let x = Math.floor((center.x - reach) / this.size); x <= Math.floor((center.x + reach) / this.size); x++) {
      for (let z = Math.floor((center.z - reach) / this.size); z <= Math.floor((center.z + reach) / this.size); z++) {
        for (const item of this.cells.get(this.key(x, z)) ?? []) {
          if (Math.hypot(item.x - center.x, item.z - center.z) <= reach) {
            found.push(item)
          }
        }
      }
    }
    return found
  }
  
  any(center: Point, reach: number): boolean {
    for (let x = Math.floor((center.x - reach) / this.size); x <= Math.floor((center.x + reach) / this.size); x++) {
      for (let z = Math.floor((center.z - reach) / this.size); z <= Math.floor((center.z + reach) / this.size); z++) {
        for (const item of this.cells.get(this.key(x, z)) ?? []) {
          if (Math.hypot(item.x - center.x, item.z - center.z) < reach) {
            return true
          }
        }
      }
    }
    return false
  }
  
  private key(x: number, z: number): number {
    return x * 4096 + z
  }
}
