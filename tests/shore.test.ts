import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'
import { dab, stroke } from '../src/infrastructure/render/paintbrush'
import { school } from './skilled'

const meadow: LandSample = { height: 24, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const shore: Land = { plotMeters: 1024, sample: x => (x < 420 ? { ...meadow, height: 18, water: 4, grass: 0 } : { ...meadow, height: 22 + Math.min(8, (x - 420) * 0.08) }) }

describe('building away from water', () => {
  it('keeps houses back from the shore and above it', () => {
    const people = new Civilization(createRandom(4))
    for (let i = 0; i < 8000; i++) {
      people.advance(0.5, shore)
      school(people)
    }
    const houses = people.houses()
    expect(houses.length).toBeGreaterThan(4)
    expect(Math.min(...houses.map(house => house.x - 420))).toBeGreaterThanOrEqual(30)
  }, 60_000)
})

describe('ground paint', () => {
  const size = 64
  const at = (buffer: Uint8Array, x: number, z: number) => buffer[z * size + x]
  it('draws a continuous soft line', () => {
    const buffer = new Uint8Array(size * size)
    stroke(buffer, size, { x: 4, z: 10 }, { x: 40, z: 10 }, 3, 200)
    expect([6, 14, 22, 30, 38].every(x => at(buffer, x, 10) === 200)).toBe(true)
    expect(at(buffer, 20, 12)).toBeGreaterThan(0)
    expect(at(buffer, 20, 12)).toBeLessThan(200)
    expect(at(buffer, 20, 18)).toBe(0)
  })
  it('keeps the strongest mark and stays inside the sheet', () => {
    const buffer = new Uint8Array(size * size)
    dab(buffer, size, { x: 10, z: 10 }, 3, 220)
    dab(buffer, size, { x: 10, z: 10 }, 3, 40)
    dab(buffer, size, { x: -1, z: 63 }, 4, 90)
    expect(at(buffer, 10, 10)).toBe(220)
  })
})

describe('a drowned square', () => {
  it('is moved to dry ground together with the heart of the village', () => {
    const people = new Civilization(createRandom(2))
    people.restore({ towns: [{ id: 0, name: 'Ключи', x: 500, z: 500, people: 12, food: 200, wood: 10, houses: [{ x: 560, z: 500, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [] }], created: 1 })
    const flooded: Land = { plotMeters: 1024, sample: (x, z) => (Math.hypot(x - 500, z - 500) < 30 ? { ...meadow, water: 1.5 } : meadow) }
    people.advance(0.5, flooded)
    const [town] = people.settlements()
    expect(flooded.sample(town.x, town.z).water).toBeLessThan(0.1)
    expect(Math.hypot(town.x - 500, town.z - 500)).toBeLessThan(200)
  })
})
