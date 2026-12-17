import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import { Ecosystem } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const river: LandSample = { ...meadow, water: 1.2, grass: 0, trees: 0 }
const barren: LandSample = { ...meadow, grass: 0, trees: 0 }
const land = (sample: (x: number, z: number) => LandSample): Land => ({ plotMeters: 1024, sample })
const fertile = land(x => (x < 500 ? river : meadow))
const riverside = land(x => (x > 180 && x < 500 ? river : meadow))

const run = <T extends { advance: (seconds: number, ground: Land) => unknown; move?: (seconds: number, ground: Land) => void }>(model: T, ground: Land, steps: number) => {
  for (let i = 0; i < steps; i++) {
    model.advance(0.5, ground)
    if (model instanceof Civilization) {
      school(model)
    }
    model.move?.(0.5, ground)
  }
  return model
}

describe('Ecosystem', () => {
  it('settles a food web where animals breed', () => {
    const ecosystem = run(new Ecosystem(createRandom(1)), fertile, 800)
    expect(ecosystem.count('rabbit')).toBeGreaterThan(8)
    expect(ecosystem.count('deer')).toBeGreaterThan(4)
    expect(ecosystem.count('fish')).toBeGreaterThan(0)
    expect(ecosystem.births()).toBeGreaterThan(0)
  })
  it('starves herbivores and then predators on barren land', () => {
    const ecosystem = run(new Ecosystem(createRandom(2)), fertile, 600)
    run(ecosystem, land(() => barren), 600)
    expect(ecosystem.count('rabbit')).toBe(0)
    expect(ecosystem.count('deer')).toBe(0)
    expect(ecosystem.count('wolf')).toBe(0)
    expect(ecosystem.count('fish')).toBe(0)
  })
  it('grazes the land it feeds on', () => {
    const ecosystem = new Ecosystem(createRandom(3))
    let grazed = 0
    for (let i = 0; i < 600; i++) {
      grazed += ecosystem.advance(0.5, fertile).grazed.length
      ecosystem.move(0.5, fertile)
    }
    expect(grazed).toBeGreaterThan(0)
  })
})

describe('Civilization', () => {
  it('founds a settlement near water, farms and grows', () => {
    const people = run(new Civilization(createRandom(4)), fertile, 6000)
    expect(people.settlements().length).toBeGreaterThan(0)
    expect(people.houses().every(house => house.x >= 500)).toBe(true)
    expect(people.fields().length).toBeGreaterThan(0)
    expect(people.population()).toBeGreaterThan(20)
  })
  it('links neighbouring settlements with roads', () => {
    const people = run(new Civilization(createRandom(4)), riverside, 60000)
    expect(people.settlements().length).toBeGreaterThan(1)
    expect(people.roads().length).toBeGreaterThan(0)
    expect(new Set(people.settlements().map(town => town.name)).size).toBe(people.settlements().length)
  }, 60_000)
  it('starves when fields fail and abandons the place', () => {
    const people = run(new Civilization(createRandom(4)), fertile, 800)
    const messages: string[] = []
    const drought = land(() => barren)
    for (let i = 0; i < 9000; i++) {
      messages.push(...people.advance(0.5, drought).news.map(item => item.text))
    }
    expect(messages.some(text => text.includes('Голод'))).toBe(true)
    expect(people.population()).toBe(0)
  })
  it('loses houses to lava', () => {
    const people = run(new Civilization(createRandom(5)), fertile, 800)
    people.advance(0.5, land(() => ({ ...meadow, lava: 2 })))
    expect(people.houses()).toHaveLength(0)
  })
})
