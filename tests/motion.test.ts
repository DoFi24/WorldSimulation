import { describe, expect, it } from 'vitest'
import { Ecosystem } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { steer, type Body, type Gait } from '../src/domain/life/motion'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample, solid?: Land['solid']): Land => ({ plotMeters: 1024, sample, solid })
const open = land(() => meadow)
const gait: Gait = { turn: 3, accel: 4, ground: 'land' }
const body = (over: Partial<Body> = {}): Body => ({ x: 200, z: 500, heading: 0, course: 0, speed: 0, pace: 6, stride: 0, ...over })
const walk = (mover: Body, ground: Land, seconds: number, how: Gait = gait, visit: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    steer(mover, 1 / 60, ground, how)
    visit()
  }
}

describe('steer', () => {
  it('speeds up gradually instead of jumping', () => {
    const mover = body()
    steer(mover, 0.1, open, gait)
    expect(mover.speed).toBeCloseTo(0.4)
    walk(mover, open, 3)
    expect(mover.speed).toBeCloseTo(6)
  })
  it('turns towards the course at a limited rate', () => {
    const mover = body({ course: Math.PI / 2 })
    steer(mover, 0.1, open, gait)
    expect(mover.heading).toBeCloseTo(0.3)
  })
  it('takes the short way round when turning', () => {
    const mover = body({ heading: 3, course: -3 })
    steer(mover, 0.02, open, gait)
    expect(mover.heading).toBeGreaterThan(3)
  })
  it('counts the distance walked', () => {
    const mover = body({ speed: 6 })
    walk(mover, open, 2)
    expect(mover.stride).toBeCloseTo(mover.x - 200, 0)
  })
  it('walks around water without entering it', () => {
    const lake = land((x, z) => (Math.hypot(x - 240, z - 500) < 18 ? { ...meadow, water: 1.5 } : meadow))
    const mover = body()
    let wettest = 0
    walk(mover, lake, 20, gait, () => (wettest = Math.max(wettest, lake.sample(mover.x, mover.z).water)))
    expect(wettest).toBeLessThan(0.4)
    expect(mover.stride).toBeGreaterThan(60)
  })
  it('keeps a fish in the water', () => {
    const river = land((x, z) => (Math.abs(z - 500) < 15 ? { ...meadow, water: 1.2 } : meadow))
    const fish = body({ course: 1.2, heading: 1.2 })
    let driest = 10
    walk(fish, river, 20, { ...gait, ground: 'water' }, () => (driest = Math.min(driest, river.sample(fish.x, fish.z).water)))
    expect(driest).toBeGreaterThan(0.3)
  })
  it('does not climb a cliff', () => {
    const cliff = land(x => (x > 240 ? { ...meadow, height: 60 } : meadow))
    const mover = body()
    let highest = 0
    walk(mover, cliff, 15, gait, () => (highest = Math.max(highest, cliff.sample(mover.x, mover.z).height)))
    expect(highest).toBe(20)
  })
  it('goes around buildings', () => {
    const house = land(
      () => meadow,
      (x, z) => Math.hypot(x - 230, z - 500) < 6,
    )
    const mover = body()
    let closest = 100
    walk(mover, house, 12, gait, () => (closest = Math.min(closest, Math.hypot(mover.x - 230, mover.z - 500))))
    expect(closest).toBeGreaterThanOrEqual(6)
    expect(mover.x).toBeGreaterThan(240)
  })
  it('stays inside the plot', () => {
    const mover = body({ x: 1000, pace: 9 })
    let furthest = 0
    walk(mover, open, 20, gait, () => (furthest = Math.max(furthest, mover.x)))
    expect(furthest).toBeLessThanOrEqual(1020)
  })
  it('lets a flyer cross water and fire', () => {
    const lake = land(x => (x > 220 ? { ...meadow, water: 3, fire: 1 } : meadow))
    const bird = body()
    walk(bird, lake, 10, { ...gait, ground: 'air' })
    expect(bird.x).toBeGreaterThan(240)
  })
  it('still escapes when the ground under it floods', () => {
    const flood = land(() => ({ ...meadow, water: 1 }))
    const mover = body()
    walk(mover, flood, 3)
    expect(mover.x).toBeGreaterThan(205)
  })
})

describe('Ecosystem motion', () => {
  const rabbit = { id: 0, kind: 'rabbit' as const, x: 500, z: 500, heading: 0, energy: 0.9, age: 30, sick: false }
  const single = () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.restore({ herd: [rabbit as never], born: 0, next: 1 })
    return ecosystem
  }

  it('decides without teleporting and moves frame by frame', () => {
    const ecosystem = single()
    ecosystem.advance(0.25, open)
    expect(ecosystem.animals()[0].x).toBe(500)
    ecosystem.move(1 / 60, open)
    const animal = ecosystem.animals()[0]
    const covered = Math.hypot(animal.x - 500, animal.z - 500)
    expect(covered).toBeGreaterThan(0)
    expect(covered).toBeLessThan(0.1)
  })
})

describe('ice', () => {
  const lake = (temperature: number) => land(x => (x > 230 && x < 300 ? { ...meadow, water: 1.5, temperature } : { ...meadow, temperature }))
  const cross = (temperature: number) => {
    const walker = body()
    let onWater = 0
    walk(walker, lake(temperature), 20, gait, () => (onWater = Math.max(onWater, lake(temperature).sample(walker.x, walker.z).water)))
    return onWater
  }
  it('carries walkers in hard frost only', () => {
    expect(cross(-10)).toBeGreaterThan(1)
    expect(cross(5)).toBeLessThan(0.4)
  })
})
