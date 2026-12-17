import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { seedDeposits, type Deposit } from '../src/domain/civilization/deposits'
import { lotsOf } from '../src/domain/civilization/layout'
import { situationOf } from '../src/domain/civilization/situation'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const varied: Land = {
  plotMeters: 1024,
  season: 1,
  sample: (x, z) => {
    if (x > 760) {
      return { ...meadow, height: 20 + (x - 760) * 0.6, grass: 0.2 }
    }
    if (Math.abs(x - 300) < 16) {
      return { ...meadow, water: 2, grass: 0 }
    }
    return z > 700 ? { ...meadow, grass: 0.3, trees: 0 } : meadow
  },
}
const flat: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people: 100, food: 5000, wood: 100, houses: lotsOf({ x: 500, z: 500 }).slice(0, 20).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['preserving'] as DiscoveryId[], trials: {} }, ...over })
const salt = (stock: number, x = 560): Deposit => ({ kind: 'salt', x, z: 500, stock, reserve: stock })
const society = (deposits: Deposit[] | undefined, ...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length, deposits })
  return people
}

describe('riches of the ground', () => {
  it('lie where the land calls for them', () => {
    const found = seedDeposits(varied)
    const of = (kind: string) => found.filter(deposit => deposit.kind === kind)
    expect(of('ore').length).toBeGreaterThan(0)
    expect(of('ore').every(deposit => deposit.x > 750)).toBe(true)
    expect(of('clay').every(deposit => Math.abs(deposit.x - 300) < 60)).toBe(true)
    expect(of('salt').every(deposit => deposit.z > 700)).toBe(true)
    expect(seedDeposits(flat)).toEqual([])
  })

  it('keep food from rotting where there is salt', () => {
    const left = (deposits: Deposit[]) => {
      const people = society(deposits, town())
      for (let t = 0; t < 300; t++) {
        people.advance(1, flat)
      }
      return people.settlements()[0].food
    }
    expect(left([salt(1e9)])).toBeGreaterThan(left([salt(1e9, 1000)]) + 100)
  })

  it('run out and the chronicle says so', () => {
    const people = society([salt(100 * 50)], town())
    const news: string[] = []
    for (let t = 0; t < YEAR_SECONDS / 4; t++) {
      news.push(...people.advance(1, flat).news.map(item => item.text))
    }
    expect(people.deposits()[0].stock).toBe(0)
    expect(news.some(text => text.includes('соль'))).toBe(true)
  })

  it('decide which crafts can be reached', () => {
    const village = town()
    expect(situationOf(village, flat, [village], 10, { ore: false }).ore).toBe(false)
    expect(situationOf(village, flat, [village], 10, { ore: true, clay: true })).toMatchObject({ ore: true, pit: true })
    expect(situationOf(village, flat, [village], 10).ore).toBe(false)
  })

  it('travel as caravans that wear the road in', () => {
    const near = town()
    const far = town({ id: 1, name: 'Яр', x: 900, parent: 0, knowledge: { known: ['barter'], trials: {} }, houses: [{ x: 900, z: 540, heading: 0, grand: false, built: 1 }] })
    const people = society([salt(1e9, 400)], near, far)
    const news: string[] = []
    let salted = 0
    for (let t = 0; t < YEAR_SECONDS * 2; t += 4) {
      news.push(...people.advance(4, flat).news.map(item => item.text))
      salted += people.settlements()[1].shipment?.cargo === 'salt' ? 1 : 0
    }
    const buyer = people.settlements()[1]
    expect(salted).toBeGreaterThan(200)
    expect(buyer.traffic).toBeGreaterThan(1)
    expect(news.filter(text => text.includes('обоз'))).toHaveLength(1)
  })

  it('are shut when the water fills the pit, unless the miners can bail it out', () => {
    const ore = (): Deposit[] => [{ kind: 'ore', x: 560, z: 500, stock: 1e9, reserve: 1e9 }]
    const drowned: Land = { plotMeters: 1024, season: 1, sample: (x, z) => (Math.hypot(x - 560, z - 500) < 25 ? { ...meadow, water: 1.2, grass: 0 } : meadow) }
    const mined = (known: DiscoveryId[], ground: Land) => {
      const people = society(ore(), town({ knowledge: { known, trials: {} } }))
      const news: string[] = []
      for (let t = 0; t < 120; t++) {
        news.push(...people.advance(1, ground).news.map(item => item.text))
      }
      return { supply: people.settlements()[0].supply, stock: people.deposits()[0].stock, news, drowned: people.settlements()[0].drowned }
    }
    expect(mined([], flat).supply).toContain('ore')
    const dry = mined([], drowned)
    expect(dry.supply).not.toContain('ore')
    expect(dry.stock).toBe(1e9)
    expect(dry.drowned).toBe(true)
    expect(dry.news.some(text => text.includes('затопило'))).toBe(true)
    expect(mined(['wheel'], drowned).supply).toContain('ore')
  })

  it('are not built over or ploughed', () => {
    const lot = lotsOf({ x: 500, z: 500 })[7]
    const people = society([{ kind: 'salt', x: lot.x, z: lot.z, stock: 1e9, reserve: 1e9 }], town({ people: 300, food: 30000, houses: lotsOf({ x: 500, z: 500 }).slice(0, 5).map(spot => ({ ...spot, grand: false, built: 1 })), knowledge: { known: ['garden', 'fields'], trials: {} } }))
    for (let t = 0; t < YEAR_SECONDS; t++) {
      people.advance(1, flat)
    }
    const village = people.settlements()[0]
    expect(village.houses.length).toBeGreaterThan(8)
    expect([...village.houses, ...village.fields].every(spot => Math.hypot(spot.x - lot.x, spot.z - lot.z) >= 9)).toBe(true)
  })

  it('are shared with trading neighbours', () => {
    const near = town()
    const far = town({ id: 1, name: 'Яр', x: 900, parent: 0, knowledge: { known: ['barter'], trials: {} }, houses: [{ x: 900, z: 540, heading: 0, grand: false, built: 1 }] })
    const people = society([salt(1e9, 400)], near, far)
    people.advance(1, flat)
    expect(people.settlements()[1].supply).toEqual(['salt'])
  })
})
