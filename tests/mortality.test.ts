import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const city = (known: DiscoveryId[]): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people: 1500, food: 150000, wood: 100, houses: lotsOf({ x: 500, z: 500 }).slice(0, 60).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 3, tech: 0, progress: 0, age: 1000, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} } })

const plagueShare = (known: DiscoveryId[]) => {
  const people = new Civilization(createRandom(2))
  people.restore({ towns: [city(known)], created: 1 })
  const years = 30
  for (let t = 0; t < YEAR_SECONDS * years; t += 4) {
    const village = people.settlements()[0]
    village.people = 1500
    village.food = 150000
    people.advance(4, flat)
  }
  return (people.settlements()[0].toll?.['болезнь'] ?? 0) / (1500 * years)
}

describe('sickness in a crowded city', () => {
  it('takes a noticeable but not ruinous share of the people', () => {
    const helpless = plagueShare(['fields'])
    expect(helpless).toBeGreaterThan(0.005)
    expect(helpless).toBeLessThan(0.025)
    expect(plagueShare(['fields', 'well', 'boiling', 'herbs', 'healer', 'baths'])).toBeLessThan(helpless / 5)
  }, 120_000)
})

describe('deaths in the chronicle mode', () => {
  it('are counted by their cause, not only the old age', () => {
    const life = new Life(createRandom(4))
    life.people.restore({ towns: [{ ...city(['fields']), people: 200, food: 0 }], created: 1 })
    for (let t = 0; t < YEAR_SECONDS / 2; t += 4) {
      life.people.settlements()[0].food = 0
      life.chronicle(4, flat)
    }
    const [village] = life.people.settlements()
    expect(village.deaths?.['голод'] ?? 0).toBeGreaterThan(5)
    expect(village.toll?.['голод'] ?? 0).toBeLessThan(1)
  }, 60_000)
})

describe('old age', () => {
  it('reaches the people who are not drawn as figures too', () => {
    const life = new Life(createRandom(4))
    life.people.restore({ towns: [city(['fields'])], created: 1 })
    for (let t = 0; t < YEAR_SECONDS / 2; t++) {
      life.advance(1, flat)
    }
    expect(life.people.settlements()[0].deaths?.['старость'] ?? 0).toBeGreaterThan(40)
  }, 120_000)
})
