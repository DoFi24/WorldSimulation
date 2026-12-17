import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import { harvestOf, woodlandAround } from '../src/domain/civilization/pressure'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 15 }
const bare: Land = { plotMeters: 1024, season: 2, sample: () => meadow }
const wooded: Land = { plotMeters: 1024, season: 2, sample: () => ({ ...meadow, trees: 0.6 }) }
const town = (people: number, known: DiscoveryId[] = [], over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people, food: people * 20, wood: 50, houses: lotsOf({ x: 500, z: 500 }).slice(0, 40).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [{ x: 620, z: 620, crop: 1, soil: 1 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} }, ...over })
const society = (village: Settlement, harvest?: number) => {
  const civilization = new Civilization(createRandom(1))
  civilization.restore({ towns: [village], created: 1, harvest })
  return civilization
}

describe('lean years', () => {
  it('come now and then, and tend to come in runs', () => {
    expect([harvestOf(1, 0.03), harvestOf(1, 0.15), harvestOf(1, 0.5), harvestOf(1, 0.95)]).toEqual([0.25, 0.6, 1, 1.25])
    expect(harvestOf(0.25, 0.15)).toBe(0.25)
  })

  it('leave the sheaves light', () => {
    const reaped = (harvest: number) => society(town(50), harvest).reap(0, { x: 620, z: 620 })
    expect(reaped(0.25)).toBeCloseTo(reaped(1) * 0.25, 5)
  })

  it('starve a village slowly enough to seek help', () => {
    const civilization = society(town(100, [], { food: 0, houses: [], fields: [] }))
    const winter: Land = { ...bare, season: 3 }
    for (let t = 0; t < YEAR_SECONDS / 4; t += 4) {
      civilization.advance(4, winter)
      civilization.settlements()[0]!.food = 0
    }
    const left = civilization.settlements()[0]!.people
    expect(left).toBeLessThan(92)
    expect(left).toBeGreaterThan(60)
  })
})

describe('high water', () => {
  it('is noticed by the town it reaches', () => {
    const civilization = society(town(60))
    const flooded: Land = { plotMeters: 1024, season: 2, sample: x => ({ ...meadow, water: x > 520 ? 0.4 : 0 }) }
    civilization.advance(1, flooded)
    const share = civilization.settlements()[0].wet ?? 0
    expect(share).toBeGreaterThan(0)
    expect(share).toBeLessThan(1)
    civilization.advance(1, bare)
    expect(civilization.settlements()[0].wet).toBe(0)
  })
})

describe('earth that slides', () => {
  const hill = (trees: number): Land => ({ plotMeters: 1024, season: 0, rain: 0.002, sample: x => ({ ...meadow, height: 20 + Math.max(0, x - 300) * 0.6, trees }) })
  const slope = (trees: number) => {
    const civilization = society(town(120, [], { fields: [], houses: lotsOf({ x: 500, z: 500 }).slice(0, 25).map(lot => ({ ...lot, grand: false, built: 1 })) }))
    const news: string[] = []
    let slid = 0
    for (let t = 0; t < YEAR_SECONDS * 6; t += 4) {
      civilization.settlements()[0].food = 4000
      civilization.settlements()[0].people = 120
      const report = civilization.advance(4, hill(trees))
      slid += report.slides?.length ?? 0
      news.push(...report.news.map(item => item.text))
    }
    return { slid, told: news.some(text => text.includes('сполз')) }
  }

  it('buries houses under a hillside cleared of forest in a downpour', () => {
    expect(slope(0).slid).toBeGreaterThan(0)
    expect(slope(0).told).toBe(true)
  }, 60_000)

  it('spares a hillside held by roots', () => {
    expect(slope(0.7).slid).toBe(0)
  }, 60_000)
})

describe('fields on a slope', () => {
  const soilAfter = (rise: number) => {
    const civilization = society(town(60, ['fields'], { houses: [], fields: [{ x: 600, z: 600, crop: 0, soil: 1 }] }))
    const ground: Land = { plotMeters: 1024, season: 1, rain: 0.002, sample: x => ({ ...meadow, height: 20 + x * rise }) }
    for (let t = 0; t < YEAR_SECONDS * 2; t += 4) {
      civilization.settlements()[0].food = 4000
      civilization.advance(4, ground)
    }
    return civilization.settlements()[0].fields[0].soil ?? 1
  }

  it('lose their soil to the rain faster than fields on level ground', () => {
    expect(soilAfter(0.5)).toBeLessThan(soilAfter(0) - 0.05)
  }, 60_000)
})

describe('the price of a big town', () => {
  it('is paid in forest', () => {
    const felled = (people: number) => {
      const civilization = society(town(people))
      let count = 0
      for (let t = 0; t < 240; t++) {
        civilization.settlements()[0].food = people * 20
        count += civilization.advance(1, wooded).felled.length
      }
      return count
    }
    expect(felled(2000)).toBeGreaterThan(felled(60) + 40)
  }, 60_000)

  it('knows how much forest is left around it', () => {
    expect(woodlandAround({ x: 500, z: 500 }, wooded)).toBe(1)
    expect(woodlandAround({ x: 500, z: 500 }, bare)).toBe(0)
  })
})
