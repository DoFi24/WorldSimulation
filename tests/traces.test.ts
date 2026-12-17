import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => meadow }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 12, food: 200, wood: 10, houses: [{ x: 540, z: 500, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], ...over })
const society = (value: Settlement) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns: [value], created: 1 })
  return people
}

describe('graves', () => {
  it('remembers those who died', () => {
    const people = society(town())
    people.depart(0)
    people.mourn(0, 'Иван', { x: 500, z: 500 })
    expect(people.settlements()[0].graves).toBe(2)
  })
})

describe('abandoned houses', () => {
  it('stand for years after the village is gone and then fall', () => {
    const people = society(town({ people: 0.5, food: 0 }))
    people.advance(0.5, land)
    expect(people.relics()).toHaveLength(1)
    expect(people.settlements().every(item => item.name !== 'Ключи' || item.id !== 0)).toBe(true)
    for (let i = 0; i < 4000; i++) {
      people.advance(1, land)
    }
    expect(people.relics().some(relic => relic.x === 540)).toBe(false)
  })
})

describe('stumps', () => {
  it('stay where trees were cut and rot away later', () => {
    const life = new Life(createRandom(1))
    life.fell({ x: 100, z: 100 })
    expect(life.stumps()).toHaveLength(1)
    for (let i = 0; i < 3000; i++) {
      life.advance(1, { plotMeters: 1024, sample: () => ({ ...meadow, grass: 0, trees: 0 }) })
    }
    expect(life.stumps().some(stump => stump.x === 100)).toBe(false)
  })
})
