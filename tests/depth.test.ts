import { describe, expect, it } from 'vitest'
import { Chronicle } from '../src/domain/chronicle/Chronicle'
import { Civilization } from '../src/domain/civilization/Civilization'
import { Life } from '../src/domain/life/Life'
import type { Land, LandSample } from '../src/domain/life/Land'
import { DAY_SECONDS, dayInfo } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const river: LandSample = { ...meadow, water: 1.2, grass: 0, trees: 0 }
const land = (sample: (x: number, z: number) => LandSample): Land => ({ plotMeters: 1024, sample })
const fertile = land(x => (x < 500 ? river : meadow))
const entry = (text: string, topic: Parameters<Chronicle['add']>[0]['topic'], year: number) => ({ year, season: 'Лето', text, topic })

describe('Chronicle causes', () => {
  it('links an effect to the latest fitting cause and builds a chain', () => {
    const chronicle = new Chronicle()
    chronicle.add(entry('Извержение', 'eruption', 1))
    chronicle.add(entry('Небо в пепле', 'ash', 1))
    chronicle.add(entry('Голод', 'hunger', 2))
    chronicle.add(entry('Опустело', 'abandoned', 2))
    const last = chronicle.entries()[0]
    expect(chronicle.chain(last).map(item => item.text)).toEqual(['Голод', 'Небо в пепле', 'Извержение'])
  })
  it('does not link causes that are too old or unrelated', () => {
    const chronicle = new Chronicle()
    chronicle.add(entry('Извержение', 'eruption', 1))
    chronicle.add(entry('Основали', 'founded', 1))
    chronicle.add(entry('Небо в пепле', 'ash', 9))
    expect(chronicle.chain(chronicle.entries()[0])).toEqual([])
  })
})

describe('life memory', () => {
  it('restores animals and settlements exactly', () => {
    const life = new Life(createRandom(1))
    for (let i = 0; i < 600; i++) {
      life.advance(0.5, fertile)
    }
    const saved = life.snapshot()
    const before = JSON.stringify(saved)
    for (let i = 0; i < 200; i++) {
      life.advance(0.5, land(() => ({ ...meadow, lava: 2 })))
    }
    life.restore(saved)
    expect(JSON.stringify(life.snapshot())).toBe(before)
    life.advance(0.5, fertile)
    expect(JSON.stringify(saved)).toBe(before)
  })
  it('finds an animal or a settlement near a point', () => {
    const life = new Life(createRandom(1))
    for (let i = 0; i < 600; i++) {
      life.advance(0.5, fertile)
    }
    const animal = life.animals()[0]
    expect(life.pick({ x: animal.x, z: animal.z })).toMatchObject({ type: 'animal', id: animal.id })
    expect(life.pick({ x: -500, z: -500 })).toBeNull()
  })
})

describe('balance', () => {
  it('keeps settlements of different sizes and animals alive over a long time', () => {
    const life = new Life(createRandom(9))
    const lingering = new Set<string>()
    for (let i = 0; i < 24000; i++) {
      life.advance(1, fertile)
      life.move(1, fertile)
      if (i >= 23000 && i % 100 === 0) {
        life.animals().forEach(animal => lingering.add(animal.kind))
      }
    }
    const sizes = life.people.settlements().map(town => town.houses.length)
    expect(new Set(sizes).size).toBeGreaterThan(1)
    for (const kind of ['rabbit', 'deer', 'wolf', 'bird', 'fish'] as const) {
      expect(lingering, kind).toContain(kind)
    }
  }, 600_000)
})

describe('progress', () => {
  it('works its way from gathering to mills, boats and metal', () => {
    const hills = land((x, z) => (x < 500 ? river : z < 380 ? { ...meadow, height: 20 + (380 - z) * 0.9 } : meadow))
    const people = new Civilization(createRandom(4))
    const news: string[] = []
    let pollution = 0
    for (let i = 0; i < 150000 && people.industry() === 0; i++) {
      const report = people.advance(1, hills)
      news.push(...report.news.map(item => item.text))
      pollution += report.pollution.length
    }
    for (let i = 0; i < 2000; i++) {
      const report = people.advance(1, hills)
      pollution += report.pollution.length
    }
    expect(people.industry()).toBeGreaterThan(0)
    expect(people.mills().length).toBeGreaterThan(0)
    expect(people.boats().length).toBeGreaterThan(0)
    expect(pollution).toBeGreaterThan(0)
  }, 200_000)
  it('digs canals when fields are poor but water is near', () => {
    const poor = land(x => (x < 500 ? river : { ...meadow, grass: 0.25 }))
    const people = new Civilization(createRandom(4))
    let canals = 0
    for (let i = 0; i < 2000; i++) {
      canals += people.advance(0.5, poor).canals.length
      school(people, 1)
    }
    expect(canals).toBeGreaterThan(0)
  })
})

describe('day', () => {
  it('is brighter at noon than at midnight', () => {
    expect(dayInfo(DAY_SECONDS / 4).light).toBeGreaterThan(0.9)
    expect(dayInfo((DAY_SECONDS * 3) / 4).light).toBeLessThan(0.45)
  })
})
