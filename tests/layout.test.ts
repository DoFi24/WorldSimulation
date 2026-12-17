import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import { orient, streetsOf, lotsOf } from '../src/domain/civilization/layout'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample, wind?: Land['wind']): Land => ({ plotMeters: 1024, sample, wind })
const riverside = land(x => (x < 420 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, height: 20 + (x - 420) * 0.01 }))
const grown = (ground: Land, steps = 14000) => {
  const people = new Civilization(createRandom(4))
  for (let i = 0; i < steps; i++) {
    people.advance(0.5, ground)
    school(people)
  }
  return people
}
const gap = (point: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(point.x - a.x - dx * t, point.z - a.z - dz * t)
}

describe('orient', () => {
  const parallel = (angle: number, to: number) => Math.abs(Math.sin(angle - to)) < 0.2
  it('runs the main street along the shore', () => {
    expect(parallel(orient({ x: 470, z: 500 }, riverside), Math.PI / 2)).toBe(true)
  })
  it('runs the main street along the slope, not up it', () => {
    const hill = land((_, z) => ({ ...meadow, height: z * 0.1 }))
    expect(parallel(orient({ x: 500, z: 500 }, hill), 0)).toBe(true)
  })
})

describe('lots', () => {
  const lots = lotsOf({ x: 500, z: 500, axis: 0.7 })
  it('stand apart from each other and off the square', () => {
    const closest = Math.min(...lots.flatMap((a, i) => lots.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z))))
    expect(closest).toBeGreaterThanOrEqual(11)
    expect(Math.min(...lots.map(lot => Math.hypot(lot.x - 500, lot.z - 500)))).toBeGreaterThan(15)
    expect(lots.length).toBeGreaterThan(40)
  })
})

describe('village site', () => {
  it('leaves room to grow away from the edge of the land', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const people = new Civilization(createRandom(seed))
      const open = land(() => ({ ...meadow, water: 0 }))
      const shore = land((x, z) => (Math.abs((x % 120) - 60) < 8 && z >= 0 ? { ...meadow, water: 1 } : open.sample(x, z)))
      for (let i = 0; i < 200 && people.settlements().length === 0; i++) {
        people.advance(0.5, shore)
      }
      const [town] = people.settlements()
      expect(Math.min(town.x, town.z, 1024 - town.x, 1024 - town.z)).toBeGreaterThan(110)
    }
  })
})

describe('a planned village', () => {
  const people = grown(riverside)
  const town = [...people.settlements()].sort((a, b) => b.houses.length - a.houses.length)[0]
  const streets = streetsOf(town)

  it('lines its houses up along streets', () => {
    expect(town.houses.length).toBeGreaterThan(6)
    expect(town.houses.every(house => streets.some(([a, b]) => gap(house, a, b) < 11))).toBe(true)
  })
  it('turns every door towards its street', () => {
    for (const house of town.houses) {
      const ahead = { x: house.x + Math.cos(house.heading) * 8, z: house.z + Math.sin(house.heading) * 8 }
      expect(Math.min(...streets.map(([a, b]) => gap(ahead, a, b)))).toBeLessThan(4)
    }
  })
  it('keeps the fields outside the houses', () => {
    const reach = (point: { x: number; z: number }) => Math.hypot(point.x - town.x, point.z - town.z)
    const houses = town.houses.reduce((sum, house) => sum + reach(house), 0) / town.houses.length
    const fields = town.fields.reduce((sum, field) => sum + reach(field), 0) / town.fields.length
    expect(fields).toBeGreaterThan(houses + 15)
    expect(town.fields.every(field => town.houses.every(house => Math.hypot(field.x - house.x, field.z - house.z) > 11))).toBe(true)
  })
  it('does not build where the flood has been', () => {
    const slope = land((_, z) => ({ ...meadow, height: 20 + (z - 500) * 0.05 }))
    const settled = new Civilization(createRandom(4))
    const village = { id: 0, name: 'Ключи', x: 500, z: 500, people: 60, food: 200, wood: 30, houses: [], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, flood: 20, soaked: [], log: [] }
    settled.restore({ towns: [village], created: 1 })
    for (let i = 0; i < 60; i++) {
      settled.advance(0.5, slope)
    }
    const built = settled.settlements()[0].houses
    expect(built.length).toBeGreaterThan(4)
    expect(built.every(house => slope.sample(house.x, house.z).height > 19.7)).toBe(true)
  })
})
