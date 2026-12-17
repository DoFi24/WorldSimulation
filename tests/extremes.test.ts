import { describe, expect, it } from 'vitest'
import { houseStyle, isDowntown } from '../src/infrastructure/render/houseStyle'
import { rollSpell } from '../src/domain/climate/Spell'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { bond, stanceOf, tieOf } from '../src/domain/civilization/relations'
import { rampart } from '../src/domain/civilization/stature'
import { wallPlan } from '../src/domain/civilization/works'
import { beginnings, forget, former, memoryOf, study } from '../src/domain/knowledge/learning'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'
import { calm } from './situation'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, season: 2, sample: () => meadow }
const town = (id: number, x: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Дол${id}`, x, z: 500, people: 60, food: 600, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: x + i * 12, z: 530, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['barter'], trials: {} }, ...over })
const society = (towns: Settlement[], spell?: 'drought' | 'frost' | 'winter') => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length, spell })
  return people
}
const live = (people: Civilization, seconds: number) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    news.push(...people.advance(1, land).news.map(item => item.text))
  }
  return news
}

describe('hard years', () => {
  it('come from the roll of the season', () => {
    expect(rollSpell(0, 'calm', 0.05)).toBe('frost')
    expect(rollSpell(0, 'calm', 0.18)).toBe('drought')
    expect(rollSpell(0, 'calm', 0.6)).toBe('calm')
    expect(rollSpell(3, 'calm', 0.05)).toBe('winter')
    expect(rollSpell(3, 'calm', 0.6)).toBe('calm')
  })

  it('leave far less grain in a drought, unless the field is watered', () => {
    const reaped = (spell?: 'drought', over: Partial<Settlement> = {}) => society([town(0, 500, { fields: [{ x: 620, z: 620, crop: 1, soil: 1 }], ...over })], spell).reap(0, { x: 620, z: 620 })
    expect(reaped('drought')).toBeLessThan(reaped() * 0.5)
    expect(reaped('drought', { canals: [{ from: { x: 600, z: 600 }, to: { x: 620, z: 620 }, level: 20, fall: 0.005 }] })).toBeGreaterThan(reaped() * 0.7)
  })
})

describe('strangers', () => {
  it('start out wary or hostile, never as friends', () => {
    const ties = [1, 2, 3, 4, 5, 6].map(seed => {
      const people = new Civilization(createRandom(seed))
      people.restore({ towns: [town(0, 300), town(1, 600)], created: 2 })
      people.advance(1, land)
      const [a, b] = people.settlements()
      return tieOf(a, b)
    })
    expect(ties.every(value => value <= 0)).toBe(true)
    expect(ties.some(value => value < -0.35)).toBe(true)
  })

  it('need years of dealings before they are friends', () => {
    const a = town(0, 300)
    const b = town(1, 600)
    bond(a, b, 0.001)
    const people = society([a, b])
    live(people, 600)
    expect(stanceOf(people.settlements()[0], people.settlements()[1])).toBe('neutral')
  })

  it('sell grain for firewood when one side goes short', () => {
    const rich = town(0, 300, { food: 1500, wood: 0 })
    const poor = town(1, 600, { food: 60, wood: 40 })
    bond(rich, poor, 0.01)
    const people = society([rich, poor])
    const news = live(people, 2)
    const [a, b] = people.settlements()
    expect(b.food).toBeGreaterThan(200)
    expect(a.wood).toBeGreaterThan(5)
    expect(tieOf(a, b)).toBeGreaterThan(0.03)
    expect(news.some(text => text.includes('за дрова'))).toBe(true)
  })
})

describe('the memory of a village', () => {
  it('holds only so much', () => {
    const mind = beginnings()
    const random = createRandom(1)
    for (let t = 0; t < 60000; t++) {
      study(mind, { ...calm, people: 9, hunger: 1, water: true, forest: true, clay: true, rock: true, neighbours: 1, sickness: 1, surplus: 1, cold: 1 }, 1, [], random)
    }
    expect(mind.known.length).toBeLessThanOrEqual(memoryOf(9, mind))
  })

  it('loses what there are no longer people to keep', () => {
    const mind = former(3)
    const before = mind.known.length
    const random = createRandom(1)
    for (let t = 0; t < 40000; t++) {
      forget(mind, 12, 1, random)
    }
    expect(mind.known.length).toBeLessThan(before)
    expect(mind.known.length).toBeLessThanOrEqual(memoryOf(12, mind))
  })
})

describe('a city of friends', () => {
  const friends = () => {
    const towns = [town(0, 300, { people: 90, food: 900 }), town(1, 470, { food: 600 }), town(2, 640, { food: 600 })]
    for (const [i, a] of towns.entries()) {
      towns.slice(i + 1).forEach(b => bond(a, b, 0.9))
    }
    return towns
  }

  it('grows from close neighbours who have long stood together', () => {
    const people = society(friends())
    const news = live(people, 2)
    expect(people.settlements()).toHaveLength(1)
    expect(people.settlements()[0].hall).toBe(true)
    expect(people.settlements()[0].people).toBeGreaterThan(200)
    expect(news.some(text => text.includes('ратуш'))).toBe(true)
  })

  it('does not grow from two', () => {
    const people = society(friends().slice(0, 2))
    live(people, 2)
    expect(people.settlements()).toHaveLength(2)
  })
})

describe('a union city', () => {
  const friends = () => {
    const towns = [town(0, 300), town(1, 450), town(2, 150)]
    bond(towns[0], towns[1], 0.9)
    bond(towns[0], towns[2], 0.9)
    return society(towns)
  }

  it('is called a town at least and gets no stone walls for a dozen houses', () => {
    const people = friends()
    live(people, 30)
    const capital = people.settlements().find(candidate => candidate.hall)!
    expect(rampart(capital)).toBe('fence')
    expect(capital.rank).toBeGreaterThanOrEqual(2)
  })

  it('keeps every joined village as its district however small', () => {
    const people = friends()
    live(people, 30)
    const capital = people.settlements().find(candidate => candidate.hall)!
    expect(capital.quarters?.map(quarter => quarter.name).sort()).toHaveLength(2)
  })

  it('leaves an emptied district outside the walls', () => {
    const city = town(0, 300, { hall: true, palisade: true, quarters: [{ x: 700, z: 500, axis: 0, name: 'Дол1' }] })
    const wall = wallPlan(city, [city], land)
    expect(wall.length).toBeGreaterThan(0)
    expect(wall.filter(piece => Math.hypot(piece.x - 700, piece.z - 500) < 120)).toHaveLength(0)
  })

  it('rebuilds the houses of its centre and districts into town houses', () => {
    const city = town(0, 500, { hall: true, quarters: [{ x: 800, z: 500, axis: 0, name: 'Дол1' }] })
    expect(isDowntown(city, { x: 520, z: 500 })).toBe(true)
    expect(isDowntown(city, { x: 820, z: 500 })).toBe(true)
    expect(isDowntown(city, { x: 650, z: 500 })).toBe(false)
    expect(isDowntown(town(1, 500), { x: 520, z: 500 })).toBe(false)
    expect(['townhouse', 'tenement']).toContain(houseStyle({ x: 520, z: 500, grand: false }, 2, true, 'steppe', true))
  })
})
