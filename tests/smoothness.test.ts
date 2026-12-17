import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'
import { villageStamp } from '../src/infrastructure/render/villageStamp'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1536, sample: () => meadow }
const town = (id: number, x: number): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: 150, food: 3000, wood: 100, houses: lotsOf({ x, z: 500 }).slice(0, 30).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [{ x: x + 200, z: 700, crop: 0.5 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: true, axis: 0, log: [], knowledge: { known: ['walls'] as DiscoveryId[], trials: {} } })

describe('heavy works', () => {
  it('are spread over steps, one town at a time', () => {
    const civilization = new Civilization(createRandom(1))
    civilization.restore({ towns: [town(0, 300), town(1, 800), town(2, 1300)], created: 3 })
    const walled = () => civilization.settlements().filter(item => item.wall).length
    civilization.advance(1, flat)
    expect(walled()).toBe(1)
    civilization.advance(1, flat)
    civilization.advance(1, flat)
    expect(walled()).toBe(3)
  })
})

describe('the drawing of villages', () => {
  const sky = { season: 1, daylight: 1, stumps: 0, relics: 0 }
  const stamp = (villages: Settlement[], patch: Partial<typeof sky> = {}) => villageStamp(villages, { ...sky, ...patch })

  it('keeps the same stamp while nothing visible changes', () => {
    const village = town(0, 300)
    const before = stamp([village])
    village.food += 1
    village.age += 100
    village.people += 0.4
    village.fields[0].crop = 0.51
    expect(stamp([village])).toBe(before)
  })

  it('changes it for anything that shows', () => {
    const village = town(0, 300)
    const before = stamp([village])
    expect(stamp([village], { season: 3 })).not.toBe(before)
    expect(stamp([village], { daylight: 0.4 })).not.toBe(before)
    village.houses[0].built = 0.2
    const building = stamp([village])
    expect(building).not.toBe(before)
    village.houses[1].fire = 0.5
    expect(stamp([village])).not.toBe(building)
    village.fields[0].crop = 0.9
    expect(stamp([village])).not.toBe(before)
  })
})
