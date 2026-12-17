import { describe, expect, it } from 'vitest'
import { Civilization, type House, type Settlement } from '../src/domain/civilization/Civilization'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import { EventSystem } from '../src/domain/events/EventSystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow, over: Partial<Land> = {}): Land => ({ plotMeters: 1024, sample, ...over })
const house = (x: number, over: Partial<House> = {}): House => ({ x, z: 500, heading: 0, grand: false, built: 1, ground: 20, ...over })
const village = (houses: House[]): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 60, food: 6000, wood: 0, houses, fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [] })
const society = (...houses: House[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns: [village(houses)], created: 1 })
  return people
}
const left = (people: Civilization) => people.settlements()[0].houses.length

describe('shock and wind', () => {
  it('brings masonry down sooner than a log house in a quake', () => {
    const people = society(house(500, { stone: true }), house(520))
    people.impact({ kind: 'shock', x: 510, z: 500, radius: 100, force: 0.95 })
    expect(people.settlements()[0].houses.map(item => item.stone ?? false)).toEqual([false])
    expect(people.settlements()[0].ruins).toHaveLength(1)
    expect(people.settlements()[0].people).toBeLessThan(60)
  })
  it('tears wooden houses apart in a tornado but spares stone', () => {
    const people = society(house(500, { stone: true }), house(520))
    people.impact({ kind: 'wind', x: 510, z: 500, radius: 40, force: 1.4 })
    expect(people.settlements()[0].houses.map(item => item.stone ?? false)).toEqual([true])
  })
  it('leaves distant houses alone', () => {
    const people = society(house(500), house(800))
    people.impact({ kind: 'shock', x: 500, z: 500, radius: 60, force: 3 })
    expect(left(people)).toBe(1)
  })
})

describe('ground', () => {
  it('collapses a house when the ground under it is dug away', () => {
    const people = society(house(500), house(560))
    people.advance(0.5, land(x => (x < 530 ? { ...meadow, height: 12 } : meadow)))
    expect(people.settlements()[0].houses.map(item => item.x)).not.toContain(500)
    expect(people.settlements()[0].ruins!.length).toBeGreaterThan(0)
  })
})

describe('house fire', () => {
  const burning = (wind: { x: number; z: number }, rain = 0) => {
    const people = society(house(488), house(500, { fire: 0.6 }), house(512))
    const reached = new Set<number>()
    for (let i = 0; i < 40; i++) {
      people.advance(0.5, land(undefined, { wind, rain }))
      people.settlements()[0].houses.filter(item => (item.fire ?? 0) > 0).forEach(item => reached.add(item.x))
    }
    return { people, reached }
  }
  it('jumps to the neighbour downwind and burns the house down', () => {
    const { people, reached } = burning({ x: 1, z: 0 })
    expect(reached.has(512)).toBe(true)
    expect(reached.has(488)).toBe(false)
    expect(left(people)).toBeLessThan(3)
  })
  it('dies in the rain', () => {
    const { people, reached } = burning({ x: 1, z: 0 }, 1)
    expect(reached.has(512)).toBe(false)
    expect(left(people)).toBe(3)
  })
})

describe('events', () => {
  it.each(['quake', 'meteor', 'tornado', 'landslide'] as const)('reports the force of a %s', id => {
    const events = new EventSystem(createRandom(1), 1024)
    events.trigger(id, { x: 500, z: 500 }, 1)
    let force = 0
    for (let t = 0; t < 30; t += 0.1) {
      force += events.advance(0.1).impacts.reduce((sum, impact) => sum + impact.force, 0)
    }
    expect(force).toBeGreaterThan(0.6)
  })
  it('kills animals at the heart of a blast and hurls the rest away', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    const deer = (id: number, x: number): SavedAnimal => ({ id, kind: 'deer', x, z: 500, heading: 0, energy: 1, age: 100, sick: false })
    ecosystem.restore({ herd: [deer(1, 502), deer(2, 560)], born: 0, next: 10 })
    ecosystem.impact({ kind: 'shock', x: 500, z: 500, radius: 100, force: 1.5 })
    expect(ecosystem.animals().map(animal => animal.id)).toEqual([2])
    expect(ecosystem.carcasses()).toHaveLength(1)
    expect(ecosystem.animals()[0].state).toBe('flee')
    expect(ecosystem.animals()[0].x).toBeGreaterThan(561)
  })
  it('reaches houses, people and animals through life', () => {
    const life = new Life(createRandom(1))
    life.restore({ ecosystem: { herd: [], born: 0, next: 0 }, people: { towns: [village([house(500), house(512)])], created: 1 } })
    life.advance(0.5, land())
    const before = life.folk.residents().length
    life.impact({ kind: 'shock', x: 505, z: 500, radius: 120, force: 3 })
    expect(life.houses()).toHaveLength(0)
    expect(life.folk.residents().length).toBeLessThan(before)
  })
})

describe('chronicle noise', () => {
  it('reports a shaken village once, not for every house', () => {
    const people = society(...[0, 1, 2, 3, 4, 5].map(i => house(500 + i * 14)))
    const news: string[] = []
    for (let i = 0; i < 6; i++) {
      people.impact({ kind: 'shock', x: 500 + i * 14, z: 500, radius: 10, force: 3 })
      news.push(...people.advance(0.5, land()).news.map(item => item.text))
    }
    expect(news.filter(text => text.includes('рухнуло'))).toHaveLength(1)
  })
})

describe('winter ground', () => {
  it('does not take piling snow and ice for moving ground', () => {
    const people = society(house(500), house(560))
    people.advance(0.5, land(() => ({ ...meadow, height: 28, snow: 2.2, ice: 5.8 })))
    expect(left(people)).toBe(2)
  })
})
