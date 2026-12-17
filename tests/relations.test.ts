import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { bond, stanceOf } from '../src/domain/civilization/relations'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const barren: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => barren }
const town = (id: number, x: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: id === 0 ? 'Ключи' : 'Родники', x, z: 500, people: 20, food: 300, wood: 10, houses: [0, 1, 2, 3].map(i => ({ x: x + i * 12, z: 530, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: id === 0 ? null : 0, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['barter'], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}
const live = (people: Civilization, seconds: number) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t++) {
    news.push(...people.advance(1, land).news.map(item => item.text))
  }
  return news
}

describe('neighbours', () => {
  it('grow friendly by trading', () => {
    const a = town(0, 300, { food: 900, wood: 0 })
    const b = town(1, 700, { food: 900, wood: 0 })
    bond(a, b, 0.001)
    const people = society(a, b)
    const news: string[] = []
    for (let t = 0; t < 3000; t++) {
      people.settlements().forEach(settlement => (settlement.food = 900))
      news.push(...live(people, 1))
    }
    const [first, second] = people.settlements()
    expect(stanceOf(first, second)).toBe('friend')
    expect(news.some(text => text.includes('дружбу'))).toBe(true)
  })

  it('feed a starving friend', () => {
    const a = town(0, 300, { food: 900, knowledge: { known: [], trials: {} } })
    const b = town(1, 600, { food: 0, knowledge: { known: [], trials: {} } })
    bond(a, b, 0.8)
    const people = society(a, b)
    live(people, 5)
    expect(people.settlements()[1].food).toBeGreaterThan(20)
  })

  it('raid each other when hungry and hostile, and both pay for it', () => {
    const a = town(0, 300, { food: 0, hungry: true })
    const b = town(1, 600, { food: 800 })
    bond(a, b, -0.8)
    const people = society(a, b)
    const news = live(people, 200)
    expect(news.some(text => text.includes('набег'))).toBe(true)
    expect(people.settlements()[0].food).toBeGreaterThan(0)
    expect(people.settlements()[1].food).toBeLessThan(800)
  })

  it('do not trade with an enemy', () => {
    const a = town(0, 300, { food: 900 })
    const b = town(1, 600, { food: 180 })
    bond(a, b, -0.9)
    const people = society(a, b)
    live(people, 3)
    expect(people.settlements()[1].food).toBeLessThanOrEqual(180)
  })

  it('cool down with time', () => {
    const a = town(0, 100, { food: 5000, knowledge: { known: [], trials: {} } })
    const b = town(1, 900, { food: 5000, knowledge: { known: [], trials: {} } })
    bond(a, b, -0.6)
    const people = society(a, b)
    live(people, 2000)
    expect(stanceOf(people.settlements()[0], people.settlements()[1])).toBe('neutral')
  })

  it('march to the village they raid', () => {
    const folk = new Folk(createRandom(2))
    const raiders = town(0, 300, { raid: { target: 1, until: 400 } })
    const victims = town(1, 600)
    for (let t = 0; t < 240; t++) {
      folk.move(0.5, land)
      folk.advance(0.5, land, [raiders, victims], [], false)
    }
    const warriors = folk.residents().filter(person => person.town === 0 && person.job === 'guard')
    expect(warriors.some(person => Math.hypot(person.x - victims.x, person.z - victims.z) < 80)).toBe(true)
  })
})
