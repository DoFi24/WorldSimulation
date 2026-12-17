import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { Folk, FOLK_LIMIT } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const river = land(x => (x < 420 ? { ...meadow, water: 1.2, grass: 0 } : meadow))
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 20, wood: 5, houses: [0, 1, 2, 3].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [{ x: 540, z: 540 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const animals = (...herd: SavedAnimal[]) => {
  const ecosystem = new Ecosystem(createRandom(1))
  ecosystem.restore({ herd, born: 0, next: 100 })
  return ecosystem.animals()
}
const run = (folk: Folk, ground: Land, towns: Settlement[], seconds: number, night = false, beasts = animals()) => {
  const reports = []
  for (let t = 0; t < seconds; t += 0.25) {
    reports.push(folk.advance(0.25, ground, towns, beasts, night))
    folk.move(0.25, ground)
  }
  return reports
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('Folk', () => {
  it('shows every townsman as a named resident with a home and a job', () => {
    const folk = new Folk(createRandom(1))
    run(folk, land(), [town()], 1)
    expect(folk.residents()).toHaveLength(16)
    expect(folk.residents().every(person => person.name.length > 3 && person.town === 1)).toBe(true)
    expect(new Set(folk.residents().map(person => person.job)).size).toBeGreaterThan(4)
  })
  it('limits how many are shown', () => {
    const folk = new Folk(createRandom(1))
    run(folk, land(), [town({ people: 900 }), town({ id: 2, x: 800, people: 900 })], 1)
    expect(folk.residents().length).toBeLessThanOrEqual(FOLK_LIMIT)
    expect(new Set(folk.residents().map(person => person.town)).size).toBe(2)
  })
  it('works by day and sleeps at home by night', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, land(), towns, 60)
    const farmer = () => folk.residents().find(person => person.job === 'farmer')!
    expect(near(farmer(), towns[0].fields[0])).toBeLessThan(10)
    run(folk, land(), towns, 60, true)
    expect(farmer().state).toBe('sleep')
    expect(near(farmer(), { x: farmer().hx, z: farmer().hz })).toBeLessThan(8)
  })
  it('hunts game and brings the meat to the village', () => {
    const folk = new Folk(createRandom(1))
    const reports = run(folk, land(), [town({ food: 0 })], 60, false, animals({ id: 7, kind: 'deer', x: 580, z: 500, heading: 0, energy: 1, age: 100, sick: false }))
    expect(reports.flatMap(report => report.caught)).toContain(7)
    expect(reports.reduce((sum, report) => sum + report.food.reduce((total, item) => total + item.amount, 0), 0)).toBeGreaterThan(0)
  })
  it('carries water to put out a fire', () => {
    const fire = land((x, z) => (x < 420 ? { ...meadow, water: 1.2 } : Math.hypot(x - 560, z - 500) < 14 ? { ...meadow, fire: 0.8 } : meadow))
    const folk = new Folk(createRandom(1))
    const reports = run(folk, fire, [town()], 90)
    const doused = reports.flatMap(report => report.doused)
    expect(doused.length).toBeGreaterThan(0)
    expect(near(doused[0], { x: 560, z: 500 })).toBeLessThan(24)
  })
  it('runs uphill from a flood', () => {
    const flood = land((x, z) => (z < 520 && x < 640 ? { ...meadow, water: 0.8, height: 18 } : { ...meadow, height: 26 }))
    const folk = new Folk(createRandom(1))
    run(folk, land(), [town()], 1)
    run(folk, flood, [town()], 30)
    const dry = folk.residents().filter(person => flood.sample(person.x, person.z).water < 0.3)
    expect(dry.length).toBeGreaterThan(folk.residents().length * 0.8)
  })
  it('loses people to a starving wolf that the guards did not stop', () => {
    const folk = new Folk(createRandom(1))
    run(folk, land(), [town()], 1)
    const victim = folk.residents().find(person => person.job === 'farmer')!
    Object.assign(victim, { x: 800, z: 800 })
    const reports = []
    for (let i = 0; i < 40; i++) {
      Object.assign(victim, { x: 800, z: 800 })
      reports.push(folk.advance(1, land(), [town()], animals({ id: 3, kind: 'wolf', x: 800, z: 800, heading: 0, energy: 0.1, age: 100, sick: false, state: 'stalk' }), false))
    }
    expect(reports.flatMap(report => report.lost).length).toBeGreaterThan(0)
    expect(reports.flatMap(report => report.fed)).toContain(3)
  })
  it('catches disease from sick animals and passes it on', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, land(), towns, 1)
    const first = folk.residents().find(person => person.job === 'farmer')!
    const reports = run(folk, land(), towns, 90, false, animals({ id: 5, kind: 'sheep', x: first.x, z: first.z, heading: 0, energy: 1, age: 100, sick: true }))
    expect(folk.residents().filter(person => person.ill > 0).length + reports.flatMap(report => report.fell).length).toBeGreaterThan(1)
  })
  it('sends fishers to the water', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town({ boats: [{ x: 410, z: 500 }] })]
    let westmost = 1000
    for (let i = 0; i < 60; i++) {
      run(folk, river, towns, 1)
      westmost = Math.min(westmost, folk.residents().find(person => person.job === 'fisher')!.x)
    }
    expect(westmost).toBeLessThan(450)
  })
})

describe('building', () => {
  const fertile = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, trees: 0.3 }))
  it('raises new houses stage by stage', () => {
    const people = new Civilization(createRandom(4))
    const stages = new Set<number>()
    for (let i = 0; i < 1600; i++) {
      people.advance(0.5, fertile)
      school(people)
      people.houses().forEach(house => stages.add(Math.min(3, Math.floor(house.built * 3))))
    }
    expect([...stages].sort()).toEqual([0, 1, 2, 3])
  })
})

describe('village ground', () => {
  it('clears the trees where a house goes up', () => {
    const fertile = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, trees: 0.3 }))
    const people = new Civilization(createRandom(4))
    const felled: { x: number; z: number }[] = []
    for (let i = 0; i < 800; i++) {
      felled.push(...people.advance(0.5, fertile).felled)
      school(people)
    }
    const houses = people.settlements().flatMap(town => town.houses.filter(house => house.built < 1 || near(house, town) > 1))
    expect(houses.length).toBeGreaterThan(0)
    expect(houses.every(house => felled.some(point => near(point, house) < 1))).toBe(true)
  })
})

describe('village upkeep', () => {
  it('keeps clearing overgrowth from fields and yards', () => {
    const fertile = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, trees: 0.3 }))
    const people = new Civilization(createRandom(4))
    for (let i = 0; i < 800; i++) {
      people.advance(0.5, fertile)
      school(people)
    }
    const overgrown = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, trees: 0.9 }))
    const old = people.fields()
    let cleared = 0
    for (let i = 0; i < 200; i++) {
      cleared += people.advance(0.5, overgrown).ploughed.filter(point => old.some(field => near(field, point) < 1)).length
    }
    expect(cleared).toBeGreaterThan(20)
  })
})

describe('Life with people', () => {
  it('keeps residents through a snapshot and removes hunted animals', () => {
    const fertile = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, trees: 0.3 }))
    const life = new Life(createRandom(4))
    for (let i = 0; i < 1200; i++) {
      life.advance(0.5, fertile)
      life.move(0.5, fertile)
    }
    expect(life.folk.residents().length).toBeGreaterThan(5)
    const saved = life.snapshot()
    life.clear()
    expect(life.folk.residents()).toHaveLength(0)
    life.restore(saved)
    expect(life.folk.residents().length).toBe(saved.folk!.residents.length)
  }, 60_000)
})

describe('wolves and people', () => {
  const wolfAt = (x: number, z: number, energy: number) => ({ id: 3, kind: 'wolf' as const, x, z, heading: 0, energy, age: 900, sick: false, state: 'stalk' as const })
  const attack = (energy: number, company: boolean) => {
    let lost = 0
    for (let seed = 1; seed <= 20; seed++) {
      const folk = new Folk(createRandom(seed))
      run(folk, land(), [town()], 1)
      const victim = folk.residents().find(person => person.job === 'farmer')!
      folk.residents().forEach((person, i) => Object.assign(person, { x: 900, z: 100 + i * 30 }))
      Object.assign(victim, { x: 700, z: 700 })
      if (company) {
        Object.assign(folk.residents().find(person => person.id !== victim.id)!, { x: 704, z: 700 })
      }
      lost += folk.advance(1, land(), [town()], animals(wolfAt(701, 700, energy)), false).lost.length
    }
    return lost
  }
  it('dares only when starving, and only against someone alone', () => {
    expect(attack(0.3, false)).toBe(0)
    expect(attack(0.05, true)).toBe(0)
    const alone = attack(0.05, false)
    expect(alone).toBeGreaterThan(0)
    expect(alone).toBeLessThan(10)
  })
})
