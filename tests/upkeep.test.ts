import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { graveGround, lotsOf } from '../src/domain/civilization/layout'
import { Tectonics } from '../src/domain/geology/Tectonics'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import { Grid } from '../src/domain/life/Grid'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1536, sample: () => meadow }
const town = (houses: number, over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Дол', x: 500, z: 500, people: houses * 4, food: houses * 100, wood: 100, houses: lotsOf({ x: 500, z: 500 }).slice(0, houses).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 1000, quarrel: 0, hungry: false, levee: true, palisade: true, axis: 0, log: [], knowledge: { known: ['walls'] as DiscoveryId[], trials: {} }, ...over })
const settled = (village: Settlement) => {
  const civilization = new Civilization(createRandom(3))
  civilization.restore({ towns: [village], created: 1 })
  return civilization
}

describe('a spatial grid', () => {
  it('tells whether anything is within reach', () => {
    const grid = new Grid([{ x: 10, z: 10 }, { x: 200, z: 200 }], 16)
    expect(grid.any({ x: 13, z: 10 }, 4)).toBe(true)
    expect(grid.any({ x: 40, z: 40 }, 20)).toBe(false)
  })
})

describe('town walls', () => {
  it('are not redrawn on every step while the town barely changes', () => {
    const civilization = settled(town(40))
    civilization.advance(1, flat)
    const first = civilization.settlements()[0].wall
    civilization.advance(1, flat)
    civilization.advance(1, flat)
    expect(civilization.settlements()[0].wall).toBe(first)
  })

  it('open up at once where a house has been raised on their line', () => {
    const civilization = settled(town(40))
    civilization.advance(1, flat)
    const village = civilization.settlements()[0]
    const spot = village.wall![0]
    village.houses.push({ ...village.houses[0], x: spot.x, z: spot.z })
    civilization.advance(1, flat)
    expect(civilization.settlements()[0].wall!.every(piece => Math.hypot(piece.x - spot.x, piece.z - spot.z) > 4)).toBe(true)
  })
})

describe('damaged houses', () => {
  it('are repaired by the people who live in them', () => {
    const civilization = settled(town(10))
    civilization.impact({ kind: 'shock', x: 500, z: 500, radius: 400, force: 0.6 })
    const hurt = () => Math.max(...civilization.settlements()[0].houses.map(house => house.damage ?? 0))
    expect(hurt()).toBeGreaterThan(0.2)
    for (let second = 0; second < YEAR_SECONDS / 2; second += 8) {
      civilization.advance(8, flat)
    }
    expect(hurt()).toBe(0)
  })

  it('do not fill the chronicle when a single house of a big town falls', () => {
    const civilization = settled(town(80))
    const spot = civilization.settlements()[0].houses[0]
    civilization.impact({ kind: 'shock', x: spot.x, z: spot.z, radius: 4, force: 3 })
    expect(civilization.settlements()[0].houses.length).toBeLessThan(80)
    expect(civilization.advance(1, flat).news.some(item => item.topic === 'destroyed')).toBe(false)
  })
})

describe('a graveyard', () => {
  it('grows with every kind of death, not only the violent hunt', () => {
    const civilization = settled(town(20))
    const spot = civilization.settlements()[0].houses[0]
    civilization.impact({ kind: 'shock', x: spot.x, z: spot.z, radius: 4, force: 3 })
    expect(civilization.settlements()[0].graves).toBeGreaterThan(0)
  })
})

describe('fields', () => {
  it('are not ploughed over the graves or under the wall', () => {
    const civilization = settled(town(30, { graves: 20 }))
    civilization.advance(1, flat)
    const village = civilization.settlements()[0]
    const piece = village.wall![0]
    const graves = graveGround(village)
    const pen = village.penSite!
    village.fields.push({ x: piece.x, z: piece.z }, { x: graves.x, z: graves.z }, { x: pen.x, z: pen.z })
    village.age += YEAR_SECONDS * 3
    civilization.advance(1, flat)
    const after = civilization.settlements()[0]
    const walls = after.wall!
    expect(after.fields.every(field => walls.every(other => Math.hypot(other.x - field.x, other.z - field.z) >= 8))).toBe(true)
    expect(after.fields.every(field => Math.hypot(graves.x - field.x, graves.z - field.z) >= 14)).toBe(true)
    expect(after.fields.every(field => Math.hypot(pen.x - field.x, pen.z - field.z) >= 13)).toBe(true)
  })
})

describe('one blow of fate', () => {
  it('does not wipe out a tiny hamlet', () => {
    const civilization = settled(town(6, { people: 16, food: 900 }))
    civilization.impact({ kind: 'shock', x: 500, z: 500, radius: 400, force: 5 })
    expect(civilization.settlements()[0].people).toBeGreaterThanOrEqual(10)
  })
})

describe('a young hamlet', () => {
  const afterBlow = (aged: boolean) => {
    const civilization = settled(town(8, { people: 20, food: 4000, wood: 100, knowledge: { known: [], trials: {} }, palisade: false }))
    if (aged) {
      for (let t = 0; t < YEAR_SECONDS * 11; t += 8) {
        civilization.settlements()[0].people = 20
        civilization.settlements()[0].food = 4000
        civilization.advance(8, flat)
      }
    }
    const before = civilization.settlements()[0].houses.length
    civilization.impact({ kind: 'shock', x: 500, z: 500, radius: 400, force: 1.4 })
    const [village] = civilization.settlements()
    return { houses: village.houses.length / before, people: village.people }
  }

  it('is spared the worst of the first blows, an older one is not', () => {
    const young = afterBlow(false)
    const old = afterBlow(true)
    expect(young.houses).toBeGreaterThan(old.houses + 0.2)
    expect(young.people).toBeGreaterThanOrEqual(17)
  }, 60_000)
})

describe('faults', () => {
  it('break a few times a lifetime rather than every year', () => {
    const tectonics = new Tectonics(createRandom(5), 1024)
    tectonics.reset([])
    let quakes = 0
    for (let second = 0; second < YEAR_SECONDS * 60; second += 4) {
      quakes += tectonics.advance(4, 1, 0.06).events.length
    }
    expect(quakes).toBeGreaterThan(3)
    expect(quakes).toBeLessThan(15)
  })
})
