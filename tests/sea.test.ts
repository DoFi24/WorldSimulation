import { describe, expect, it } from 'vitest'
import { Sea, seaSide, portOf, FOREIGNERS } from '../src/domain/civilization/sea'
import type { Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample, News } from '../src/domain/life/Land'
import { CELL_FLOATS, Field } from '../src/domain/world/CellLayout'
import { EventSystem } from '../src/domain/events/EventSystem'
import { generateWorld } from '../src/domain/world/generateWorld'
import { presetById } from '../src/domain/world/presets'
import { createRandom } from '../src/domain/world/noise'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'

const dry: LandSample = { height: 25, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const coast: Land = { plotMeters: 1024, sample: (_, z) => (z < 100 ? { ...dry, height: 14, water: 8 } : dry) }
const inland: Land = { plotMeters: 1024, sample: () => dry }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 260, people: 80, food: 600, wood: 40, houses: [0, 1, 2, 3, 4, 5].map(i => ({ x: 470 + i * 12, z: 280, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 0, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], knowledge: { known: [], trials: {} }, ...over })
const sail = (sea: Sea, towns: Settlement[], land: Land, years: number, news: News[] = []) => {
  for (let t = 0; t < YEAR_SECONDS * years; t += 5) {
    sea.advance(5, land, towns, news)
  }
  return news
}

describe('the coast', () => {
  it('covers about a fifth of the map from one side', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const size = 128
      const cells = generateWorld({ size, cellMeters: 8 }, presetById('coast'), seed)
      const wet = (x: number, z: number) => cells[(z * size + x) * CELL_FLOATS + Field.water] > 0.3
      let count = 0
      for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
          count += wet(x, z) ? 1 : 0
        }
      }
      expect(count / size ** 2).toBeGreaterThan(0.17)
      expect(count / size ** 2).toBeLessThan(0.27)
      const edges = [(i: number) => wet(i, 1), (i: number) => wet(i, size - 2), (i: number) => wet(1, i), (i: number) => wet(size - 2, i)]
      const soaked = edges.map(edge => Array.from({ length: size }, (_, i) => edge(i)).filter(Boolean).length / size)
      expect(soaked.filter(share => share > 0.9)).toHaveLength(1)
    }
  })

  it('is found by its side, and villages near it get a harbour', () => {
    expect(seaSide(coast)).toBe('north')
    expect(seaSide(inland)).toBeNull()
    const port = portOf(town(), coast, 'north')!
    expect(port.shore.z).toBeGreaterThanOrEqual(96)
    expect(port.berth.z).toBeLessThan(100)
    expect(port.offing.z).toBeLessThan(20)
    expect(portOf(town({ z: 800 }), coast, 'north')).toBeNull()
  })
})

describe('a tsunami', () => {
  it('comes in from the side where the sea is', () => {
    const waveOf = (side: 'north' | 'west' | 'east' | 'south') => {
      const events = new EventSystem(createRandom(1), 1024)
      events.face(side)
      events.trigger('tsunami', { x: 500, z: 500 }, 1)
      return events.advance(0.5).stamps
    }
    expect(waveOf('north').every(stamp => stamp.z < 150)).toBe(true)
    expect(waveOf('south').every(stamp => stamp.z > 870)).toBe(true)
    expect(waveOf('west').every(stamp => stamp.x < 150)).toBe(true)
    expect(waveOf('east').every(stamp => stamp.x > 870)).toBe(true)
  })

  it('still knows its sea after an earthquake has filled the shore', () => {
    const sea = new Sea(createRandom(1))
    sail(sea, [town()], coast, 0.1)
    sail(sea, [town()], inland, 2)
    expect(sea.side()).toBe('north')
  })
})

describe('peoples over the sea', () => {
  it('send ships to a coastal village and never inland', () => {
    const near = new Sea(createRandom(1))
    expect(sail(near, [town()], coast, 8).length).toBeGreaterThan(0)
    const far = new Sea(createRandom(1))
    expect(sail(far, [town()], inland, 8)).toHaveLength(0)
  })

  it('merchants bring grain to the hungry and are liked for it', () => {
    const sea = new Sea(createRandom(1))
    const hungry = town({ food: 100, port: portOf(town(), coast, 'north')! })
    const before = sea.standing(0)
    sea.arrive(hungry, 0, 'trade', [])
    expect(hungry.food).toBeGreaterThan(100)
    expect(sea.standing(0)).toBeGreaterThan(before)
  })

  it('raiders take grain and burn a house unless beaten off', () => {
    const sea = new Sea(() => 0.99)
    const victim = town()
    sea.arrive(victim, 1, 'raid', [])
    expect(victim.food).toBeLessThan(600)
    expect(victim.houses.some(house => (house.fire ?? 0) > 0)).toBe(true)
    const guarded = town({ palisade: true, ships: 3 })
    new Sea(() => 0).arrive(guarded, 1, 'raid', [])
    expect(guarded.food).toBe(600)
  })

  it('are known by name', () => {
    expect(FOREIGNERS).toHaveLength(3)
  })
})

describe('the shipyard', () => {
  it('builds ships from timber once shipbuilding is known', () => {
    const builder = town({ wood: 200, knowledge: { known: ['woodwork', 'boats', 'shipbuilding'], trials: {} } })
    sail(new Sea(createRandom(2)), [builder], coast, 2)
    expect(builder.ships).toBeGreaterThan(0)
    expect(builder.pier).toBe(true)
  })
})
