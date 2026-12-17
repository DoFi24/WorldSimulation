import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { garrison, rampart, titleOf, workshop } from '../src/domain/civilization/stature'
import { wallPlan } from '../src/domain/civilization/works'
import { bond } from '../src/domain/civilization/relations'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, season: 2, sample: () => meadow }
const town = (id: number, x: number, houses = 12, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Дол${id}`, x, z: 500, people: houses * 6, food: 900, wood: 20, houses: Array.from({ length: houses }, (_, i) => ({ x: x + (i % 4) * 12, z: 520 + Math.floor(i / 4) * 12, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: YEAR_SECONDS * 3, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [], trials: {} }, ...over })
const live = (towns: Settlement[], seconds: number) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    news.push(...people.advance(1, land).news.map(item => item.text))
  }
  return { people, news }
}

describe('what a settlement may build', () => {
  it('leaves a few houses unfenced, fences a village, walls only a large town', () => {
    expect(rampart(town(0, 300, 3, { palisade: true }))).toBe('none')
    expect(rampart(town(0, 300, 14, { palisade: true }))).toBe('fence')
    expect(rampart(town(0, 300, 14, { palisade: true, knowledge: { known: ['walls'], trials: {} } }))).toBe('fence')
    expect(rampart(town(0, 300, 45, { people: 260, palisade: true, knowledge: { known: ['walls'], trials: {} } }))).toBe('stone')
  })

  it('has barracks and workshops only when large enough', () => {
    expect(garrison(town(0, 300, 3, { palisade: true }))).toBe(false)
    expect(garrison(town(0, 300, 18, { palisade: true }))).toBe(true)
    expect(workshop(town(0, 300, 3, { knowledge: { known: ['woodwork'], trials: {} } }))).toBe(false)
    expect(workshop(town(0, 300, 12, { knowledge: { known: ['woodwork'], trials: {} } }))).toBe(true)
  })

  it('calls a couple of houses a hamlet', () => {
    expect(titleOf(town(0, 300, 3))).toBe('Хутор')
    expect(titleOf(town(0, 300, 14))).toBe('Деревня')
  })
})

describe('walls', () => {
  it('have gates with a post on each side', () => {
    const large = town(0, 500, 60, { people: 320, palisade: true })
    const gates = wallPlan(large, [large], land).filter(piece => piece.gate)
    expect(gates.length).toBeGreaterThanOrEqual(4)
  })
})

describe('crowded neighbours', () => {
  it('take in a friendly hamlet, leaving no houses of its own', () => {
    const towns = [town(0, 300, 14), town(1, 440, 3)]
    bond(towns[0], towns[1], 0.3)
    const { people, news } = live(towns, 30)
    expect(people.settlements()).toHaveLength(1)
    expect(people.settlements()[0].houses.length).toBeLessThan(17)
    expect(news.some(text => text.includes('перебрал'))).toBe(true)
  })

  it('end in conquest when they are enemies and one is stronger', () => {
    const towns = [town(0, 300, 24), town(1, 440, 10)]
    bond(towns[0], towns[1], -0.8)
    const { people, news } = live(towns, YEAR_SECONDS * 2)
    expect(people.settlements().map(each => each.id)).toEqual([0])
    expect(news.some(text => text.includes('захватил'))).toBe(true)
  })

  it('are left alone when far apart', () => {
    const towns = [town(0, 200, 14), town(1, 800, 3)]
    bond(towns[0], towns[1], 0.3)
    expect(live(towns, 30).people.settlements()).toHaveLength(2)
  })
})

describe('a city that dwindles', () => {
  it('loses its title', () => {
    const { people } = live([town(0, 300, 6, { hall: true, people: 20 })], 5)
    expect(people.settlements()[0].hall).toBe(false)
  })
})

describe('water works of a grown village', () => {
  const river: Land = { plotMeters: 1024, season: 2, sample: x => (x > 390 && x < 420 ? { ...meadow, water: 1.2, grass: 0 } : meadow) }
  const grown = (people: number) => town(0, 300, 30, { people, food: 5000, knowledge: { known: ['stone', 'levee'], trials: {} } })
  const after = (start: Settlement) => {
    const society = new Civilization(createRandom(1))
    society.restore({ towns: [start], created: 1 })
    for (let t = 0; t < 600; t++) {
      society.advance(1, river)
    }
    return society.settlements()[0]
  }

  it('dams the river and drains a large village, never a small one', () => {
    const large = after(grown(200))
    expect(large.weir).toBeDefined()
    expect(large.sewer).toBeDefined()
    const small = after(grown(40))
    expect(small.weir).toBeUndefined()
    expect(small.sewer).toBeUndefined()
  })
})

describe('people who think ahead', () => {
  const still = (towns: Settlement[], ground: Land, seconds: number) => {
    const society = new Civilization(createRandom(1))
    society.restore({ towns, created: towns.length })
    const news: string[] = []
    for (let t = 0; t < seconds; t++) {
      news.push(...society.advance(1, ground).news.map(item => item.text))
    }
    return { society, news }
  }
  const poisoned: Land = { plotMeters: 1024, season: 2, sample: (x, z) => (Math.hypot(x - 300, z - 500) < 190 && x < 250 ? { ...meadow, water: 1.2, grass: 0, foul: 0.8 } : meadow) }

  it('leave poisoned water behind', () => {
    const { society, news } = still([town(0, 300, 10, { people: 45, tainted: YEAR_SECONDS * 2 })], poisoned, 30)
    const [moved] = society.settlements()
    expect(Math.hypot(moved.x - 300, moved.z - 500)).toBeGreaterThan(150)
    expect(news.some(text => text.includes('снялись с места'))).toBe(true)
  })

  it('dig gardens when they go hungry', () => {
    const { society } = still([town(0, 300, 10, { food: 100 })], land, 5)
    expect(society.settlements()[0].knowledge!.known).toContain('garden')
  })

  it('settle beside fresh water', () => {
    const spring: Land = { plotMeters: 1024, season: 2, sample: (x, z) => (Math.hypot(x - 700, z - 700) < 30 ? { ...meadow, water: 0.6, grass: 0 } : meadow) }
    const { society } = still([], spring, 60)
    const [first] = society.settlements()
    expect(Math.hypot(first.x - 700, first.z - 700)).toBeLessThan(140)
  })

  it('do not take the salt sea for drinking water', () => {
    const shore: Land = {
      plotMeters: 1024,
      season: 2,
      sample: (x, z) => {
        if (x < 400) {
          return { ...meadow, water: 2, grass: 0, salt: 1 }
        }
        return Math.hypot(x - 800, z - 700) < 30 ? { ...meadow, water: 0.6, grass: 0 } : meadow
      },
    }
    const { society } = still([], shore, 60)
    const [first] = society.settlements()
    expect(Math.hypot(first.x - 800, first.z - 700)).toBeLessThan(140)
  })
  
  it('win their land back once they are strong again', () => {
    const exiles = town(1, 600, 30, { people: 190, grudge: { id: 0, name: 'Дол0' } })
    const { society, news } = still([town(0, 300, 12, { people: 60 }), exiles], land, YEAR_SECONDS * 2)
    expect(society.settlements().map(each => each.id)).toEqual([1])
    expect(news.some(text => text.includes('отвоевали'))).toBe(true)
  })
})
