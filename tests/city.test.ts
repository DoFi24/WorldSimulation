import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf, streetsOf } from '../src/domain/civilization/layout'
import { DISCOVERIES, type DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const riverside: Land = { plotMeters: 1024, season: 1, sample: x => (x < 260 ? { ...meadow, water: 2, grass: 0 } : meadow) }
const dry: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const everything = DISCOVERIES.map(item => item.id)
const town = (known: DiscoveryId[], over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 400, z: 512, people: 40, food: 4000, wood: 400, houses: Array.from({ length: 10 }, (_, i) => ({ ...lotsOf({ x: 400, z: 512, axis: 0 })[i], grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}
const live = (people: Civilization, land: Land, seconds: number) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    for (const settlement of people.settlements()) {
      settlement.wood = 400
      settlement.food = Math.max(settlement.food, settlement.people * 12)
    }
    news.push(...people.advance(1, land).news.map(item => item.text))
  }
  return news
}

describe('a great city', () => {
  it('grows out of a village that has land, water and the knowledge to hold it together', () => {
    const people = society(town(everything))
    const news = live(people, riverside, 24000)
    const city = people.settlements()[0]
    expect(city.people).toBeGreaterThan(500)
    expect(city.houses.length).toBeGreaterThan(90)
    expect(news.some(text => text.includes('большой город'))).toBe(true)
  }, 120_000)

  it('stays a village without that knowledge', () => {
    const people = society(town(['garden', 'fields', 'woodwork']))
    live(people, riverside, 1500)
    expect(people.settlements()[0].people).toBeLessThan(220)
  }, 120_000)

  it('cannot swell far from water', () => {
    const people = society(town(everything))
    live(people, dry, 6000)
    expect(people.settlements()[0].people).toBeLessThan(400)
  }, 120_000)

  it('lays new streets only when the old ones are full', () => {
    expect(streetsOf(town([])).length).toBeLessThan(streetsOf(town([], { houses: lotsOf({ x: 512, z: 512 }).slice(0, 90).map(lot => ({ ...lot, grand: false, built: 1 })) })).length)
    expect(lotsOf({ x: 512, z: 512 }).length).toBeGreaterThan(170)
  })

  it('draws the hungry from a poor neighbour', () => {
    const people = society(town(everything.filter(id => id !== 'barter'), { people: 150, food: 3000 }), town([], { id: 1, name: 'Броды', x: 700, people: 30, food: 0, hungry: true, houses: [{ x: 700, z: 512, heading: 0, grand: false, built: 1 }] }))
    people.tie(0, 1, 0.1)
    for (let t = 0; t < 60; t++) {
      people.advance(1, riverside)
    }
    const [city, village] = people.settlements()
    expect(village.people).toBeLessThan(26)
    expect(city.people).toBeGreaterThan(154)
  })

  it('suffers pestilence when crowded with nothing to fight it', () => {
    const outbreaks = (known: DiscoveryId[]) => {
      const people = society(town(known, { people: 400, food: 9000 }))
      return live(people, riverside, 16000).filter(text => text.includes('поветрие')).length
    }
    expect(outbreaks(['fields'])).toBeGreaterThan(outbreaks(['fields', 'well', 'boiling', 'herbs']))
  }, 60_000)
})
