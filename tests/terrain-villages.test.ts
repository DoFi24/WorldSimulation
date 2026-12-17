import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import { lotsOf, streetsOf, terrainAt } from '../src/domain/civilization/layout'
import { createRandom } from '../src/domain/world/noise'
import type { Land, LandSample } from '../src/domain/life/Land'
import { houseStyle } from '../src/infrastructure/render/houseStyle'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 15 }
const all = (patch: Partial<LandSample>): Land => ({ plotMeters: 1024, sample: () => ({ ...meadow, ...patch }) })
const centre = { x: 500, z: 500 }
const closest = (lots: { x: number; z: number }[]) => Math.min(...lots.flatMap((a, i) => lots.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z))))

describe('where a village stands', () => {
  it('is read from the ground around', () => {
    expect(terrainAt(centre, all({}))).toBe('meadow')
    expect(terrainAt(centre, all({ trees: 0.6 }))).toBe('forest')
    expect(terrainAt(centre, all({ grass: 0.3 }))).toBe('steppe')
    expect(terrainAt(centre, { plotMeters: 1024, sample: (x, z) => ({ ...meadow, water: Math.floor(x / 20) % 3 === 0 && Math.floor(z / 20) % 2 === 0 ? 0.5 : 0 }) })).toBe('swamp')
    expect(terrainAt(centre, { plotMeters: 1024, sample: x => ({ ...meadow, water: x < 450 ? 2 : 0 }) })).toBe('river')
  })

  it('does not take a rocky pass for the steppe', () => {
    expect(terrainAt(centre, { plotMeters: 1024, sample: x => ({ ...meadow, grass: 0.1, height: 20 + Math.abs(x - 500) * 0.4 }) })).toBe('meadow')
  })

  it('camps in rings on the steppe, every door to the middle', () => {
    const lots = lotsOf({ ...centre, terrain: 'steppe' })
    expect(lots.length).toBeGreaterThan(150)
    expect(closest(lots.slice(0, 60))).toBeGreaterThan(10)
    for (const lot of lots.slice(0, 40)) {
      const reach = Math.hypot(lot.x - 500, lot.z - 500)
      expect(Math.hypot(lot.x + Math.cos(lot.heading) * 8 - 500, lot.z + Math.sin(lot.heading) * 8 - 500)).toBeLessThan(reach - 7)
    }
    expect(streetsOf({ ...centre, terrain: 'steppe' })).toHaveLength(4)
  })

  it('scatters its cabins in a forest', () => {
    const rows = lotsOf(centre)
    const cabins = lotsOf({ ...centre, terrain: 'forest' })
    expect(cabins.length).toBeLessThan(rows.length)
    expect(cabins.slice(0, 20)).not.toEqual(rows.slice(0, 20))
    expect(closest(cabins.slice(0, 60))).toBeGreaterThan(8)
  })

  it('keeps its houses on stilts over a swamp', () => {
    const civilization = new Civilization(createRandom(1))
    civilization.restore({ towns: [{ id: 0, name: 'Топь', x: 500, z: 500, terrain: 'swamp', people: 20, food: 400, wood: 20, houses: lotsOf(centre).slice(0, 4).map(lot => ({ ...lot, grand: false, built: 1, stilted: true })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [] }], created: 1 })
    civilization.advance(1, all({}))
    expect(civilization.settlements()[0].houses.every(house => house.stilted)).toBe(true)
  })

  it('builds its own kind of house', () => {
    const house = { x: 10, z: 20, grand: false }
    expect(houseStyle(house, 0, true, 'steppe')).toBe('yurt')
    expect(houseStyle({ ...house, stone: true }, 0, true, 'steppe')).toBe('stone')
    expect(['izba', 'barn', 'hut']).toContain(houseStyle(house, 1, true, 'forest'))
  })
})
