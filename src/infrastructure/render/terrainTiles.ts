export interface Tile {
  x0: number
  z0: number
  x1: number
  z1: number
}

export const TILE = 128
export const STRIDES = [1, 2, 4]

const NEAR = 600
const FAR = 1800

export const strideFor = (distance: number): number => (distance < NEAR ? STRIDES[0] : distance < FAR ? STRIDES[1] : STRIDES[2])

export function tilesOf(size: number): Tile[] {
  const tiles: Tile[] = []
  for (let z0 = 0; z0 < size - 1; z0 += TILE) {
    for (let x0 = 0; x0 < size - 1; x0 += TILE) {
      tiles.push({ x0, z0, x1: Math.min(size - 1, x0 + TILE), z1: Math.min(size - 1, z0 + TILE) })
    }
  }
  return tiles
}

export function tileVertices(tile: Tile, stride: number): { columns: number[]; rows: number[] } {
  const line = (from: number, to: number) => {
    const points = Array.from({ length: Math.ceil((to - from) / stride) }, (_, i) => from + i * stride)
    return [...points, to]
  }
  return { columns: line(tile.x0, tile.x1), rows: line(tile.z0, tile.z1) }
}
