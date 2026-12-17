import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const barren: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => barren }
const town = (id: number, x: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: id === 0 ? 'Ключи' : 'Родники', x, z: 500, people: 20, food: 20, wood: 0, houses: [{ x, z: 500, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: id === 0 ? null : 0, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}

describe('trade', () => {
  it('carries food along the road to the poorer village', () => {
    const people = society(town(0, 300, { food: 90 }), town(1, 600, { food: 5 }))
    people.advance(5, land)
    const [rich, poor] = people.settlements()
    expect(poor.food).toBeGreaterThan(5)
    expect(rich.food).toBeLessThan(90)
  })
  it('stops while the neighbours quarrel', () => {
    const people = society(town(0, 300, { food: 90, quarrel: 500 }), town(1, 600, { food: 5 }))
    people.advance(5, land)
    expect(people.settlements()[1].food).toBeLessThan(5)
  })
})

describe('conflict', () => {
  const quarrelling = (apart: number) => {
    const people = society(town(0, 100, { food: 0, hungry: true }), town(1, 100 + apart, { food: 0, hungry: true }))
    const news: string[] = []
    for (let i = 0; i < 100; i++) {
      news.push(...people.advance(1, land).news.map(item => item.text))
    }
    return news.filter(text => text.includes('Спор за воду и землю'))
  }
  it('breaks out between hungry neighbours', () => {
    expect(quarrelling(200).length).toBeGreaterThan(0)
  })
  it('does not reach distant villages', () => {
    expect(quarrelling(600)).toHaveLength(0)
  })
})
