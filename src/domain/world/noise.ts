export type Random = () => number

export function createRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const fade = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = fade(x - ix)
  const fy = fade(y - iy)
  const top = mix(hash(ix, iy, seed), hash(ix + 1, iy, seed), fx)
  const bottom = mix(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), fx)
  return mix(top, bottom, fy)
}

export function fbm(x: number, y: number, seed: number, octaves = 6): number {
  let sum = 0
  let amplitude = 0.5
  let frequency = 1
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * noise2(x * frequency, y * frequency, seed + i * 17)
    amplitude *= 0.5
    frequency *= 2.03
  }
  return sum / (1 - Math.pow(0.5, octaves))
}

export function ridged(x: number, y: number, seed: number, octaves = 5): number {
  let sum = 0
  let amplitude = 0.5
  let frequency = 1
  for (let i = 0; i < octaves; i++) {
    const ridge = 1 - Math.abs(noise2(x * frequency, y * frequency, seed + i * 31) * 2 - 1)
    sum += amplitude * ridge * ridge
    amplitude *= 0.5
    frequency *= 2.07
  }
  return sum / (1 - Math.pow(0.5, octaves))
}
