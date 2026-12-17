import type { Land, Point } from '../life/Land'

export const ROUTE_CELL = 16

const WET = 0.15
const BRIDGE = 22
const CLIMB = 8
const CLIFF = 0.5
const REUSE = 0.55
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

class Queue {
  private readonly items: [number, number][] = []
  
  get size(): number {
    return this.items.length
  }
  
  push(cost: number, node: number): void {
    const items = this.items
    let i = items.push([cost, node]) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (items[up][0] <= cost) {
        break
      }
      items[i] = items[up]
      i = up
    }
    items[i] = [cost, node]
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

export interface RouteOptions {
  cell?: number
  blocked?: (point: Point) => boolean
  overWater?: boolean
}

export function findRoute(from: Point, to: Point, land: Land, roads: readonly (readonly Point[])[] = [], onFoot = false, options: RouteOptions = {}): Point[] | null {
  const size = options.cell ?? ROUTE_CELL
  const side = Math.ceil(land.plotMeters / size)
  const cellOf = (point: Point) => Math.min(side - 1, Math.max(0, Math.floor(point.z / size))) * side + Math.min(side - 1, Math.max(0, Math.floor(point.x / size)))
  const centre = (node: number): Point => ({ x: ((node % side) + 0.5) * size, z: (Math.floor(node / side) + 0.5) * size })
  const trodden = new Set<number>()
  for (const road of roads) {
    road.slice(1).forEach((end, i) => {
      const begin = road[i]
      const steps = Math.max(1, Math.ceil(Math.hypot(end.x - begin.x, end.z - begin.z) / (size / 2)))
      for (let at = 0; at <= steps; at++) {
        trodden.add(cellOf({ x: begin.x + ((end.x - begin.x) * at) / steps, z: begin.z + ((end.z - begin.z) * at) / steps }))
      }
    })
  }
  const samples = new Map<number, ReturnType<Land['sample']>>()
  const look = (node: number) => {
    let spot = samples.get(node)
    if (!spot) {
      const { x, z } = centre(node)
      spot = land.sample(x, z)
      samples.set(node, spot)
    }
    return spot
  }
  const start = cellOf(from)
  const goal = cellOf(to)
  const best = new Map<number, number>([[start, 0]])
  const came = new Map<number, number>()
  const queue = new Queue()
  queue.push(0, start)
  const done = new Set<number>()
  while (queue.size > 0) {
    const node = queue.pop()
    if (node === goal) {
      const path: Point[] = [to]
      for (let at = came.get(node); at !== undefined && at !== start; at = came.get(at)) {
        path.push(centre(at))
      }
      path.push(from)
      return path.reverse()
    }
    if (done.has(node)) {
      continue
    }
    done.add(node)
    const here = look(node)
    for (const [dx, dz] of NEIGHBOURS) {
      const x = (node % side) + dx
      const z = Math.floor(node / side) + dz
      if (x < 0 || z < 0 || x >= side || z >= side) {
        continue
      }
      const next = z * side + x
      const spot = look(next)
      const reach = Math.hypot(dx, dz) * size
      const onward = centre(next)
      const near = centre(node)
      const middle = land.sample((near.x + onward.x) / 2, (near.z + onward.z) / 2)
      const slope = (Math.max(Math.abs(middle.height - here.height), Math.abs(spot.height - middle.height)) * 2) / reach
      const wet = spot.water > WET
      if (next !== goal && (spot.lava > 0.05 || (!wet && slope > CLIFF) || (onFoot && wet && !trodden.has(next)) || options.blocked?.(onward))) {
        continue
      }
      const effort = reach * (1 + (wet ? (options.overWater ? 0 : BRIDGE) : slope * slope * CLIMB * CLIMB + spot.trees * 0.2)) * (trodden.has(next) ? REUSE : 1)
      const cost = best.get(node)! + effort
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost)
        came.set(next, node)
        queue.push(cost + Math.hypot((next % side) - (goal % side), Math.floor(next / side) - Math.floor(goal / side)) * size * REUSE, next)
      }
    }
  }
  return null
}
