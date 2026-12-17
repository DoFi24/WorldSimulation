const SLOPE = 0.004
const SHALLOW = 0.4

class Lowest {
  private readonly items: [number, number][] = []
  
  get size(): number {
    return this.items.length
  }
  
  push(level: number, cell: number): void {
    const items = this.items
    let i = items.push([level, cell]) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (items[up][0] <= level) {
        break
      }
      items[i] = items[up]
      i = up
    }
    items[i] = [level, cell]
  }
  
  pop(): number {
    const items = this.items
    const top = items[0][1]
    const last = items.pop()!
    if (items.length > 0) {
      let i = 0
      for (;;) {
        let child = i * 2 + 1
        if (child >= items.length) {
          break
        }
        if (child + 1 < items.length && items[child + 1][0] < items[child][0]) {
          child++
        }
        if (items[child][0] >= last[0]) {
          break
        }
        items[i] = items[child]
        i = child
      }
      items[i] = last
    }
    return top
  }
}

export function sinkDepths(heights: Float32Array, size: number): Float32Array {
  const level = new Float32Array(heights.length).fill(Infinity)
  const queue = new Lowest()
  const open = (cell: number, value: number) => {
    level[cell] = value
    queue.push(value, cell)
  }
  for (let i = 0; i < size; i++) {
    for (const cell of [i, (size - 1) * size + i, i * size, i * size + size - 1]) {
      if (level[cell] === Infinity) {
        open(cell, heights[cell])
      }
    }
  }
  while (queue.size > 0) {
    const cell = queue.pop()
    const x = cell % size
    const z = Math.floor(cell / size)
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      const next = nz * size + nx
      if (nx >= 0 && nz >= 0 && nx < size && nz < size && level[next] === Infinity) {
        open(next, Math.max(heights[next], level[cell] + SLOPE))
      }
    }
  }
  return level.map((value, i) => Math.max(0, value - heights[i] - SHALLOW))
}
