import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'
import { LIFE_YEAR } from '../src/domain/people/Folk'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const river = (over: Partial<LandSample> = {}) => land(x => (x < 440 ? { ...meadow, water: 1.2, grass: 0, ...over } : meadow))
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 60, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [{ x: 640, z: 640 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], ...over })
const society = (value: Settlement) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns: [value], created: 2 })
  return people
}
const pass = (people: Civilization, ground: Land, seconds: number) => {
  const news: string[] = []
  for (let t = 0; t < seconds; t += 0.5) {
    news.push(...people.advance(0.5, ground).news.map(item => item.text))
  }
  return news
}

describe('soil', () => {
  it('wears a field out, rests it and brings it back', () => {
    const people = society(town({ people: 4 }))
    const field = () => people.settlements()[0].fields.find(item => item.x === 640)!
    let worn = 1
    for (let i = 0; i < 4800; i++) {
      people.advance(0.5, land())
      worn = Math.min(worn, field().soil ?? 1)
    }
    expect(worn).toBeLessThan(0.6)
    let rested = false
    for (let i = 0; i < 4000; i++) {
      people.advance(0.5, land())
      rested ||= field().fallow === true
    }
    expect(rested).toBe(true)
  })
  it('recovers faster with manure from livestock', () => {
    const recover = (manure: number) => {
      const people = society(town({ fields: [{ x: 640, z: 640, soil: 0.1, fallow: true }] }))
      people.fertilise(1, manure)
      pass(people, land(), 120)
      return people.settlements()[0].fields[0].soil!
    }
    expect(recover(20)).toBeGreaterThan(recover(0))
  })
})

describe('water and weather', () => {
  it('makes a village sick from foul water', () => {
    const news = pass(society(town()), river({ foul: 0.9 }), 120)
    expect(news.some(text => text.includes('вода отравлена'))).toBe(true)
  })
  it('burns firewood in the cold and falls ill without it', () => {
    const cold = land(() => ({ ...meadow, temperature: -15 }))
    const warm = society(town({ wood: 200 }))
    pass(warm, cold, 60)
    expect(warm.settlements()[0].wood).toBeLessThan(200)
    const bare = society(town({ wood: 0 }))
    const news = pass(bare, cold, 90)
    expect(news.some(text => text.includes('мёрзнут'))).toBe(true)
    expect(bare.settlements()[0].people).toBeLessThan(warm.settlements()[0].people)
  })
  it('wears animals down in frost and heat', () => {
    const energy = (temperature: number) => {
      const ecosystem = new Ecosystem(createRandom(1))
      const deer: SavedAnimal = { id: 1, kind: 'deer', x: 500, z: 500, heading: 0, energy: 0.9, age: 100, sick: false }
      ecosystem.restore({ herd: [deer], born: 0, next: 10 })
      for (let i = 0; i < 40; i++) {
        ecosystem.advance(0.5, land(() => ({ ...meadow, grass: 0, temperature })))
      }
      const found = ecosystem.animals().find(animal => animal.id === 1)!
      return { energy: found.energy, water: found.water }
    }
    expect(energy(-20).energy).toBeLessThan(energy(15).energy)
    expect(energy(38).water).toBeLessThan(energy(15).water)
  })
})

describe('generations', () => {
  const run = (folk: Folk, towns: Settlement[], seconds: number, night = false) => {
    const reports = []
    for (let t = 0; t < seconds; t += 1) {
      reports.push(folk.advance(1, land(), towns, [], night))
      folk.move(1, land())
    }
    return reports
  }
  it('grows children into workers', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, towns, 1)
    const child = folk.residents().find(person => person.job === 'child')!
    const id = child.id
    run(folk, towns, LIFE_YEAR * 15)
    const grown = folk.residents().find(person => person.id === id)!
    expect(grown.age).toBeGreaterThan(15)
    expect(grown.job).not.toBe('child')
  })
  it('lets the old die and babies be born to parents of the village', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, towns, 1)
    const elder = folk.residents()[0]
    elder.age = 95
    const reports = run(folk, towns, LIFE_YEAR * 4)
    expect(reports.flatMap(report => report.departed)).toContain(1)
    expect(folk.residents().some(person => person.id === elder.id)).toBe(false)
    const baby = folk.residents().filter(person => person.parents).sort((a, b) => a.age - b.age)[0]
    expect(baby.job).toBe('child')
    expect(baby.parents).toHaveLength(2)
  })
  it('sends the tired home to rest', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, towns, 1)
    const farmer = folk.residents().find(person => person.job === 'farmer')!
    farmer.fatigue = 1
    folk.advance(1, land(), towns, [], false)
    expect(['home', 'sleep']).toContain(farmer.state)
  })
})

describe('a growing village', () => {
  it('gets both babies and newcomers so that there are hands to work', () => {
    const folk = new Folk(createRandom(1))
    const village = town({ people: 8 })
    folk.advance(1, land(), [village], [], false)
    for (let people = 9; people <= 60; people++) {
      village.people = people
      folk.advance(1, land(), [village], [], false)
    }
    const children = folk.residents().filter(person => person.job === 'child').length
    expect(children).toBeGreaterThan(8)
    expect(children).toBeLessThan(folk.residents().length * 0.4)
  })
})
