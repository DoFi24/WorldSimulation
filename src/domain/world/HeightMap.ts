export interface HeightMap {
  size: number
  cellMeters: number
  heights: Float32Array
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface PlotPoint {
  x: number
  z: number
}

const clamp = (value: number, high: number) => Math.min(high, Math.max(0, value))

export function heightAt(map: HeightMap, x: number, z: number): number {
  const { size, cellMeters, heights } = map
  const cx = clamp(x / cellMeters - 0.5, size - 1)
  const cz = clamp(z / cellMeters - 0.5, size - 1)
  const x0 = Math.floor(cx)
  const z0 = Math.floor(cz)
  const x1 = Math.min(size - 1, x0 + 1)
  const z1 = Math.min(size - 1, z0 + 1)
  const fx = cx - x0
  const top = heights[z0 * size + x0] * (1 - fx) + heights[z0 * size + x1] * fx
  const bottom = heights[z1 * size + x0] * (1 - fx) + heights[z1 * size + x1] * fx
  return top + (bottom - top) * (cz - z0)
}

export function raycast(map: HeightMap, origin: Vec3, direction: Vec3): PlotPoint | null {
  const plot = map.size * map.cellMeters
  const length = Math.hypot(direction.x, direction.y, direction.z)
  const step = map.cellMeters * 0.5
  const at = (t: number): Vec3 => ({
    x: origin.x + (direction.x / length) * t,
    y: origin.y + (direction.y / length) * t,
    z: origin.z + (direction.z / length) * t,
  })
  const inside = (p: Vec3) => p.x >= 0 && p.z >= 0 && p.x <= plot && p.z <= plot
  const below = (p: Vec3) => inside(p) && p.y <= heightAt(map, p.x, p.z)
  for (let t = 0; t < 6000; t += step) {
    if (!below(at(t))) {
      continue
    }
    let low = Math.max(0, t - step)
    let high = t
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2
      if (below(at(middle))) {
        high = middle
      } else {
        low = middle
      }
    }
    const hit = at(high)
    return { x: hit.x, z: hit.z }
  }
  return null
}
