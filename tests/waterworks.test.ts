import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 25, water: 0, lava: 0, fire: 0, grass: 0.6, trees: 0, snow: 0, temperature: 15 }
const town = (id: number, x: number, houses = 12, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Дол${id}`, x, z: 500, people: houses * 6, food: 900, wood: 20, houses: Array.from({ length: houses }, (_, i) => ({ x: x + (i % 4) * 12, z: 520 + Math.floor(i / 4) * 12, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: YEAR_SECONDS * 3, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [], trials: {} }, ...over })

const stream: Land = {
  plotMeters: 1024,
  season: 2,
  sample: (x, z) => (Math.abs(x - 400) < 20 && z > 280 && z < 720 ? { ...meadow, height: 30 - (z - 300) * 0.04, water: 1, grass: 0 } : meadow),
}

const city = () => town(0, 450, 26, { knowledge: { known: ['stone', 'aqueduct', 'levee', 'well'], trials: {} } })

const grow = (land: Land, seconds: number) => {
  const people = new Civilization(createRandom(2))
  people.restore({ towns: [city()], created: 1 })
  const canals: { from: { x: number; z: number }; to: { x: number; z: number }; fall: number }[] = []
  const polluted: { x: number; z: number }[] = []
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    const report = people.advance(1, land)
    canals.push(...report.canals)
    polluted.push(...report.pollution)
    news.push(...report.news.map(item => item.text))
  }
  return { settlement: people.settlements()[0], canals, polluted, news }
}

describe('a town with running water', () => {
  it('brings a canal from upstream water to the edge of the houses', () => {
    const { settlement, canals, news } = grow(stream, YEAR_SECONDS)
    expect(settlement.conduit).toBeDefined()
    expect(canals).toContainEqual(expect.objectContaining({ from: settlement.conduit!.from }))
    expect(settlement.conduit!.fall).toBeGreaterThan(0.001)
    expect(news.some(text => text.includes('воду в город'))).toBe(true)
  })

  it('lets the drains out below the intake and fouls the water there', () => {
    const { settlement, polluted } = grow(stream, YEAR_SECONDS)
    const surface = (point: { x: number; z: number }) => stream.sample(point.x, point.z).height + stream.sample(point.x, point.z).water
    expect(settlement.sewer).toBeDefined()
    expect(surface(settlement.sewer!)).toBeLessThan(surface(settlement.conduit!.from))
    expect(polluted.length).toBeGreaterThan(0)
    expect(polluted.every(point => Math.hypot(point.x - settlement.sewer!.x, point.z - settlement.sewer!.z) < 30)).toBe(true)
  })
})
