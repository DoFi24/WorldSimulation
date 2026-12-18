import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const town = (houses: Settlement['houses']): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 8, food: 40, wood: 0, houses, fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, log: [] })
const house = (x: number, z: number) => ({ x, z, heading: 0, grand: false, built: 1 })
const society = (value: Settlement) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns: [value], created: 1 })
  return people
}

describe('flooded houses', () => {
  it('moves a house out of the water to dry ground', () => {
    const flooded = land((x, z) => (Math.hypot(x - 530, z - 500) < 8 ? { ...meadow, water: 0.6 } : meadow))
    const people = society(town([house(500, 500), house(530, 500)]))
    for (let i = 0; i < 60; i++) {
      people.advance(0.5, flooded)
    }
    const houses = people.settlements()[0].houses
    expect(houses.length).toBeGreaterThanOrEqual(2)
    expect(houses.every(item => flooded.sample(item.x, item.z).water < 0.2)).toBe(true)
  })
  it('puts a house on stilts when there is nowhere dry to move', () => {
    const marsh = land(() => ({ ...meadow, water: 0.6 }))
    const people = society(town([house(500, 500)]))
    people.advance(0.5, marsh)
    expect(people.settlements()[0].houses[0].stilted).toBe(true)
  })
})

describe('a levee after the flood', () => {
  const tongue = land((x, z) => (Math.abs(x - 500) < 6 && Math.abs(z - 500) < 14 ? { ...meadow, water: 0.6 } : x > 560 ? { ...meadow, water: 1 } : meadow))
  const learned = (value: Settlement) => ({ ...value, levee: false, knowledge: { known: ['levee' as const], trials: {} } })
  
  it('is raised above the flood mark, between the water and the houses', () => {
    const people = society(learned(town([house(500, 500)])))
    const levees = people.advance(0.5, tongue).levees
    expect(levees.length).toBeGreaterThan(3)
    levees.forEach(item => {
      expect(item.crest).toBeCloseTo(21.2, 1)
      expect(item.x).toBeGreaterThan(500)
      expect(item.x).toBeLessThan(570)
      expect(tongue.sample(item.x, item.z).water).toBeLessThan(0.2)
    })
  })
})

describe('herd spacing', () => {
  it('pushes overlapping animals apart', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    const deer = (id: number): SavedAnimal => ({ id, kind: 'deer', x: 500 + id * 0.1, z: 500, heading: 0, energy: 1, age: 100, sick: false })
    ecosystem.restore({ herd: [1, 2, 3, 4, 5, 6].map(deer), born: 0, next: 10 })
    for (let i = 0; i < 40; i++) {
      ecosystem.move(0.1, land())
    }
    const herd = ecosystem.animals()
    const closest = Math.min(...herd.flatMap((a, i) => herd.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z))))
    expect(closest).toBeGreaterThan(2)
  })
  it('stops breeding where the ground is already crowded', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    const rabbit = (id: number): SavedAnimal => ({ id, kind: 'rabbit', x: 500 + (id % 6), z: 500 + Math.floor(id / 6), heading: 0, energy: 1, age: 100, sick: false })
    ecosystem.restore({ herd: Array.from({ length: 30 }, (_, i) => rabbit(i)), born: 0, next: 100 })
    for (let i = 0; i < 20; i++) {
      ecosystem.advance(0.5, land())
    }
    expect(ecosystem.animals().filter(animal => animal.kind === 'rabbit' && animal.mother !== null)).toHaveLength(0)
  })
})

describe('flooded fields', () => {
  const swamp = land((x, z) => (z > 480 ? { ...meadow, water: 0.3 } : meadow))
  const farm = (): Settlement => ({ ...town([house(500, 300)]), levee: true, fields: [{ x: 500, z: 500, soil: 0.5, crop: 0.5 }, { x: 520, z: 520, soil: 0.5, crop: 0.5 }] })
  const run = (value: Settlement, season: number, flooded: boolean) => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [value], created: 1 })
    const ground = { ...(flooded ? swamp : land()), season }
    for (let i = 0; i < 40; i++) {
      people.advance(0.5, ground)
    }
    return people.settlements()[0]
  }
  const mean = (value: Settlement, key: 'crop' | 'soil') => value.fields.slice(0, 2).reduce((sum, field) => sum + (field[key] ?? 0), 0) / 2
  
  it('kills crop in summer and says so', () => {
    const wet = run(farm(), 1, true)
    expect(mean(wet, 'crop')).toBeLessThan(mean(run(farm(), 1, false), 'crop'))
    expect(wet.log.some(line => line.includes('посевы гибнут'))).toBe(true)
  })
  it('only silts the fields in spring', () => {
    const wet = run(farm(), 0, true)
    expect(mean(wet, 'crop')).toBeGreaterThanOrEqual(mean(run(farm(), 0, false), 'crop'))
    expect(mean(wet, 'soil')).toBeGreaterThan(mean(run(farm(), 0, false), 'soil'))
    expect(wet.log.some(line => line.includes('останется ил'))).toBe(true)
  })
})

describe('water disputes', () => {
  const slope = land((x, z) => ({ ...meadow, height: 100 - x * 0.05, water: Math.hypot(x - 540, z - 500) < 15 ? 0.5 : 0 }))
  const pair = (upperCanal: boolean, lowerThirst: boolean): Settlement[] => [
    { ...town([house(300, 500)]), id: 1, name: 'Верхняя', x: 300, z: 500, levee: true, canals: upperCanal ? [{ from: { x: 300, z: 520 }, to: { x: 320, z: 520 } } as never] : [] },
    { ...town([house(500, 500)]), id: 2, name: 'Нижняя', x: 500, z: 500, levee: true, parched: lowerThirst ? 5 : 0 },
  ]
  const run = (towns: Settlement[]) => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns, created: 3 })
    for (let i = 0; i < 80; i++) {
      people.advance(0.5, slope)
    }
    return people.settlements()
  }
  
  it('sours the neighbours when the upper village takes the water and the lower one is dry', () => {
    const [upper, lower] = run(pair(true, true))
    expect(upper.ties?.[2] ?? 0).toBeLessThan(-0.05)
    expect(lower.log.some(line => line.includes('забрали воду'))).toBe(true)
  })
  it('leaves them alone when the lower village has enough water', () => {
    const [upper, lower] = run(pair(true, false))
    expect(upper.ties?.[2] ?? 0).toBeGreaterThan(-0.05)
    expect(lower.log.some(line => line.includes('забрали воду'))).toBe(false)
  })
})
