import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const land = (season: number): Land => ({ plotMeters: 1024, season, sample: () => meadow })
const village = (known: DiscoveryId[]): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people: 60, food: 5000, wood: 100, houses: lotsOf({ x: 500, z: 500 }).slice(0, 20).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 1000, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} } })

const chronicle = (known: DiscoveryId[], season: number, steps: number, start: Partial<Settlement> = {}) => {
  const life = new Life(createRandom(5))
  life.people.restore({ towns: [{ ...village(known), ...start }], created: 1 })
  for (let k = 0; k < steps; k++) {
    life.chronicle(4, land(season))
  }
  return life.people.settlements()[0]
}

describe('village routine at fast paces', () => {
  it('summer fills the haystack for farming villages only and winter eats it', () => {
    expect(chronicle(['garden'], 1, 60).hay ?? 0).toBeGreaterThan(10)
    expect(chronicle([], 1, 60).hay ?? 0).toBe(0)
    const stocked = chronicle(['garden'], 3, 60, { hay: 200 })
    expect(stocked.hay!).toBeLessThan(200)
  })

  it('tools wear down without a smith and hold up with metal', () => {
    expect(chronicle([], 0, 400).tools!).toBeLessThan(0.9)
    expect(chronicle(['metal'], 0, 400).tools!).toBeGreaterThan(0.95)
  })

  it('herbs keep a stock of remedies', () => {
    expect(chronicle(['herbs'], 0, 200).remedies ?? 0).toBeGreaterThan(2)
  })
})

describe('omens and rites', () => {
  it('a disaster nearby is followed by a rite that raises faith, a far one is not', () => {
    const near = new Life(createRandom(5))
    near.people.restore({ towns: [village([])], created: 1 })
    near.omen('quake', { x: 600, z: 500 })
    const far = new Life(createRandom(5))
    far.people.restore({ towns: [village([])], created: 1 })
    far.omen('quake', { x: 1000, z: 1000 })
    const heard: string[] = []
    for (let k = 0; k < 60; k++) {
      heard.push(...near.chronicle(4, land(0)).news.map(item => item.text))
      far.chronicle(4, land(0))
    }
    expect(near.people.settlements()[0].faith ?? 0).toBeGreaterThan(0.05)
    expect(heard.some(text => text.includes('землетрясения') && text.includes('обряд'))).toBe(true)
    expect(far.people.settlements()[0].faith ?? 0).toBe(0)
  })

  it('other news does not start a rite', () => {
    const life = new Life(createRandom(5))
    life.people.restore({ towns: [village([])], created: 1 })
    life.omen('founded', { x: 500, z: 500 })
    for (let k = 0; k < 60; k++) {
      life.chronicle(4, land(0))
    }
    expect(life.people.settlements()[0].faith ?? 0).toBe(0)
  })
})
