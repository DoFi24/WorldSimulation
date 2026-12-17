import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import { bond, relate } from '../src/domain/civilization/relations'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const town = (id: number, x: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: 100, food: 4000, wood: 100, houses: lotsOf({ x, z: 500 }).slice(0, 20).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['barter'] as DiscoveryId[], trials: {} }, ...over })
const together = (towns: Settlement[], seconds: number) => {
  const news: string[] = []
  const random = createRandom(3)
  for (let t = 0; t < seconds; t++) {
    towns.forEach(item => (item.age += 1))
    news.push(...relate(towns, 1, random).map(item => item.text))
  }
  return news
}

describe('war for riches', () => {
  it('is waged by a fed village that lacks what its foe digs', () => {
    const poor = town(0, 500, { supply: [], knowledge: { known: [], trials: {} } })
    const rich = town(1, 800, { supply: ['ore'], knowledge: { known: [], trials: {} } })
    bond(poor, rich, -1)
    const random = () => 0
    const news: string[] = []
    for (let t = 0; t < 200; t++) {
      poor.age += 1
      rich.age += 1
      bond(poor, rich, -0.01)
      news.push(...relate([poor, rich], 1, random).map(item => item.text))
    }
    expect(news.some(text => text.includes('за руду'))).toBe(true)
    expect(rich.people).toBeLessThan(100)
  })
})

describe('decline', () => {
  it('leaves a half empty town to fall into ruin', () => {
    const civilization = new Civilization(createRandom(1))
    civilization.restore({ towns: [town(0, 500, { people: 14, food: 9000, houses: lotsOf({ x: 500, z: 500 }).slice(0, 40).map(lot => ({ ...lot, grand: false, built: 1 })) })], created: 1 })
    const news: string[] = []
    for (let t = 0; t < YEAR_SECONDS * 3; t += 4) {
      civilization.settlements()[0].people = 14
      news.push(...civilization.advance(4, flat).news.map(item => item.text))
    }
    const village = civilization.settlements()[0]
    expect(village.houses.length).toBeLessThan(34)
    expect(village.ruins?.length).toBeGreaterThan(0)
    expect(news.filter(text => text.includes('пустеют'))).toHaveLength(1)
  })

  it('remembers a deserted place so that settlers may return to it', () => {
    const civilization = new Civilization(createRandom(1))
    const wet: Land = { plotMeters: 1024, season: 1, sample: x => (x < 300 ? { ...meadow, water: 2, grass: 0 } : meadow) }
    civilization.restore({ towns: [town(0, 700, { people: 300, food: 30000, age: 2000 })], created: 1, sites: [{ x: 420, z: 500, name: 'Старый Брод' }] })
    expect(civilization.split(0)).toBe(true)
    const news = civilization.advance(1, wet).news.map(item => item.text)
    const settlers = civilization.settlements()[1]
    expect(Math.hypot(settlers.x - 420, settlers.z - 500)).toBeLessThan(30)
    expect(news.some(text => text.includes('Старый Брод'))).toBe(true)
  })
})
