import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { bond, tieOf } from '../src/domain/civilization/relations'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import { beginnings, study } from '../src/domain/knowledge/learning'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'
import { calm } from './situation'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const town = (known: DiscoveryId[], over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 20, food: 800, wood: 20, houses: [{ x: 500, z: 540, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}
const live = (people: Civilization, seconds: number) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    news.push(...people.advance(1, land).news.map(item => item.text))
  }
  return news
}

describe('limits on growth', () => {
  it('loses stored food to rot, less of it when the village knows how to keep it', () => {
    const left = (known: DiscoveryId[]) => {
      const people = society(town(known))
      live(people, 300)
      return people.settlements()[0].food
    }
    const eaten = 800 - 20 * 0.02 * 300
    expect(left([])).toBeLessThan(eaten - 80)
    expect(left(['preserving', 'cellar'])).toBeGreaterThan(left([]) + 50)
  })

  it('gives each village its own turn of mind', () => {
    const slow = beginnings()
    const quick = beginnings()
    const hungry = { ...calm, hunger: 1, water: true }
    for (let t = 0; t < 900; t++) {
      study(slow, hungry, 1, [], createRandom(t), { 'Еда': 0.3 })
      study(quick, hungry, 1, [], createRandom(t), { 'Еда': 1.7 })
    }
    const progress = (mind: typeof slow) => (mind.known.includes('garden') ? 1 : (mind.trials.garden ?? 0))
    expect(progress(quick)).toBeGreaterThan(progress(slow) * 2)
    const people = new Civilization(createRandom(3))
    live(people, 20)
    expect(Object.values(people.settlements()[0]?.bent ?? { none: 1 }).length).toBeGreaterThan(0)
  })

  it('does not make every pair of neighbours best friends', () => {
    const unlike = { 'Еда': 1.7, 'Вода': 0.4, 'Звери': 1.6, 'Ремесло': 0.4, 'Защита': 1.6, 'Общество': 0.4 }
    const other = { 'Еда': 0.4, 'Вода': 1.7, 'Звери': 0.4, 'Ремесло': 1.6, 'Защита': 0.4, 'Общество': 1.6 }
    const tie = (first: Partial<Settlement>, second: Partial<Settlement>) => {
      const a = town(['barter'], { food: 5000, ...first })
      const b = town(['barter'], { id: 1, name: 'Броды', x: 800, food: 5000, houses: [{ x: 800, z: 540, heading: 0, grand: false, built: 1 }], ...second })
      bond(a, b, 0)
      const people = society(a, b)
      for (let t = 0; t < 2000; t++) {
        people.settlements().forEach(settlement => (settlement.food = 5000))
        people.advance(1, land)
      }
      return tieOf(people.settlements()[0], people.settlements()[1])
    }
    expect(tie({}, {})).toBeLessThan(0.85)
    expect(tie({ bent: unlike }, { bent: other })).toBeLessThan(tie({}, {}) - 0.3)
  }, 60_000)

  it('does not suffer pestilence more than once a year', () => {
    const people = society(town(['fields'], { people: 900, food: 90000 }))
    let outbreaks = 0
    for (let t = 0; t < YEAR_SECONDS * 6; t++) {
      const village = people.settlements()[0]
      village.people = 900
      village.food = 90000
      outbreaks += people.advance(1, land).news.filter(item => item.text.includes('поветрие')).length
    }
    expect(outbreaks).toBeGreaterThan(0)
    expect(outbreaks).toBeLessThanOrEqual(2)
  }, 60_000)
})
