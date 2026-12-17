import { bond } from '../src/domain/civilization/relations'
import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import { Ecosystem } from '../src/domain/life/Ecosystem'
import { husbandry } from '../src/domain/life/husbandry'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 16 }
const pond: LandSample = { ...meadow, water: 2 }
const land: Land = { plotMeters: 1024, sample: (x, z) => (Math.hypot(x - 650, z - 500) < 30 ? pond : meadow), season: 1 }
const town = (known: DiscoveryId[], over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 16, food: 20, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: 510 + i * 12, z: 540, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}
const live = (people: Civilization, seconds: number, where: Land = land) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    news.push(...people.advance(1, where).news.map(item => item.text))
  }
  return news
}

describe('a village that learns', () => {
  it('starts knowing nothing of farming and ploughs nothing', () => {
    const people = new Civilization(createRandom(3))
    live(people, 30)
    const first = people.settlements()[0]
    expect(first.knowledge!.known).not.toContain('fields')
    expect(first.fields).toHaveLength(0)
  })

  it('digs gardens when it gets hungry and tells about it', () => {
    const people = society(town([]))
    const news = live(people, 3000)
    const [village] = people.settlements()
    expect(village.knowledge!.known).toContain('garden')
    expect(village.gardens!.length).toBeGreaterThan(0)
    expect(news.some(text => text.includes('грядки'))).toBe(true)
  })

  it('lays out fields only after it learns to', () => {
    const without = society(town(['garden'], { food: 2000 }))
    without.advance(1, land)
    expect(without.settlements()[0].fields).toHaveLength(0)
    const skilled = society(town(['garden', 'fields'], { food: 2000 }))
    live(skilled, 5)
    expect(skilled.settlements()[0].fields.length).toBeGreaterThan(0)
  })

  it('feeds itself better with gardens than by gathering alone', () => {
    const larder = (known: DiscoveryId[]) => {
      const people = society(town(known, { food: 100, gardens: known.includes('garden') ? [{ x: 520, z: 530 }, { x: 540, z: 530 }, { x: 560, z: 530 }] : [] }))
      live(people, 40)
      return people.settlements()[0].food
    }
    expect(larder(['garden'])).toBeGreaterThan(larder([]) + 3)
  })

  it('keeps warm on less firewood with wool', () => {
    const frost: Land = { plotMeters: 1024, sample: () => ({ ...meadow, temperature: -15 }), season: 3 }
    const burnt = (known: DiscoveryId[]) => {
      const people = society(town(known, { food: 500 }))
      live(people, 50, frost)
      return 20 - people.settlements()[0].wood
    }
    expect(burnt(['wool'])).toBeLessThan(burnt([]) * 0.8)
  })

  it('learns from a neighbour sooner than alone', () => {
    const when = (neighbour: boolean) => {
      const towns = [town([], { food: 100 })]
      if (neighbour) {
        towns.push(town(['garden'], { id: 1, name: 'Родники', x: 800, houses: [{ x: 800, z: 500, heading: 0, grand: false, built: 1 }], food: 2000 }))
      }
      if (neighbour) {
        bond(towns[0], towns[1], 0.8)
      }
      const people = society(...towns)
      let t = 0
      while (!people.settlements()[0].knowledge!.known.includes('garden') && t < 3000) {
        people.advance(1, land)
        t++
      }
      return t
    }
    expect(when(true)).toBeLessThan(when(false))
  })

  it('brings in only the animals it has learnt to keep', () => {
    const kept = (known: DiscoveryId[]) => {
      const ecosystem = new Ecosystem(createRandom(2))
      ecosystem.introduce('mouflon', 540, 560, { x: 540, z: 560 })
      const village = town(known)
      const random = createRandom(5)
      for (let i = 0; i < 100; i++) {
        husbandry(1, [village], ecosystem, random)
      }
      return new Set(ecosystem.animals().map(animal => animal.kind))
    }
    expect(kept([])).toEqual(new Set(['mouflon']))
    const herders = kept(['herding'])
    expect(herders).toContain('sheep')
    expect(herders).not.toContain('chicken')
    expect(herders).not.toContain('cow')
  })

  it('fences itself against beasts only once it knows how', () => {
    const fenced = (known: DiscoveryId[]) => {
      const people = society(town(known))
      people.mourn(0, 'Яр', { x: 500, z: 500 })
      return people.settlements()[0].palisade
    }
    expect(fenced([])).toBe(false)
    expect(fenced(['palisade'])).toBe(true)
  })
})
