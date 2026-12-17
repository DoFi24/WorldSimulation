import { describe, expect, it } from 'vitest'
import { rangeOf, sightOf } from '../src/infrastructure/render/sight'

const FOV = 45
describe('what the camera can see', () => {
  const above = sightOf({ x: 512, y: 200, z: 512 }, { x: 0, y: -180, z: 0 }, 20, FOV, 1.6)

  it('is the patch of ground under a camera that looks straight down', () => {
    expect(above.sees({ x: 512, z: 512 }, 0)).toBe(true)
    expect(above.sees({ x: 700, z: 512 }, 0)).toBe(false)
    expect(above.radius).toBeGreaterThan(90)
    expect(above.radius).toBeLessThan(220)
  })

  it('grows when the camera climbs away', () => {
    const high = sightOf({ x: 512, y: 900, z: 512 }, { x: 0, y: -880, z: 0 }, 20, FOV, 1.6)
    expect(high.radius).toBeGreaterThan(above.radius * 3)
    expect(high.sees({ x: 700, z: 512 }, 0)).toBe(true)
  })

  it('stretches ahead of a tilted camera but not to the horizon', () => {
    const tilted = sightOf({ x: 100, y: 150, z: 512 }, { x: 300, y: -130, z: 0 }, 20, FOV, 1.6)
    expect(tilted.sees({ x: 500, z: 512 }, 0)).toBe(true)
    expect(tilted.sees({ x: 20, z: 900 }, 0)).toBe(false)
    expect(tilted.radius).toBeLessThan(2000)
  })

  it('allows a margin around the edge', () => {
    expect(above.sees({ x: 512 + 150, z: 512 }, 40)).toBe(true)
    expect(above.sees({ x: 512 + 150, z: 512 }, 0)).toBe(false)
  })

  it('measures how far a thing is from the eye', () => {
    expect(above.away({ x: 512, z: 512 }, 20)).toBeCloseTo(180, 0)
  })
})

describe('how far away each creature can be noticed', () => {
  it('gives people a short range and big beasts a longer one', () => {
    expect(rangeOf('person')).toBeLessThan(rangeOf(2))
    expect(rangeOf(1.6)).toBeLessThan(rangeOf(3.6))
    expect(rangeOf(1.2)).toBeLessThan(rangeOf(4))
  })
})
