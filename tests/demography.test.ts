import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const town = (people: number): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people, food: people * 20, wood: 100, houses: lotsOf({ x: 500, z: 500 }).slice(0, 60).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [] })

const after = (people: number, fed: number, years: number) => {
  const civilization = new Civilization(createRandom(1))
  civilization.restore({ towns: [town(people)], created: 1 })
  for (let t = 0; t < YEAR_SECONDS * years; t += 4) {
    const village = civilization.settlements()[0]
    village.food = village.people * fed
    civilization.advance(4, flat)
  }
  return civilization.settlements()[0].people
}

describe('the pace of a people', () => {
  it('grows by a fifth or so in a good year, not twofold', () => {
    const grown = after(100, 30, 1)
    expect(grown).toBeGreaterThan(112)
    expect(grown).toBeLessThan(140)
  }, 60_000)

  it('slows down when there is little to eat', () => {
    expect(after(100, 10, 1)).toBeLessThan(after(100, 30, 1) - 8)
  }, 60_000)

  it('lets a handful become a village only over a generation', () => {
    const grown = after(8, 30, 10)
    expect(grown).toBeGreaterThan(30)
    expect(grown).toBeLessThan(200)
  }, 120_000)
})
