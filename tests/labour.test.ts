import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { wellOf } from '../src/domain/civilization/layout'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (season?: number): Land => ({ plotMeters: 1024, season, sample: () => meadow })
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 200, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: 530 + i * 12, z: 520, heading: 0, grand: false, built: 1 })), fields: [{ x: 600, z: 600 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], ...over })
const society = (value: Settlement) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns: [value], created: 2 })
  return people
}
const pass = (people: Civilization, season: number, seconds: number) => {
  for (let t = 0; t < seconds; t++) {
    people.advance(1, land(season))
  }
  return people.settlements()[0]
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('farming year', () => {
  it('sows in spring, ripens in summer and brings food only in autumn', () => {
    const people = society(town({ people: 4, houses: [], food: 60 }))
    const sown = pass(people, 0, 200)
    expect(sown.fields.find(field => field.x === 600)!.crop).toBeGreaterThan(0)
    const before = sown.food
    const summer = pass(people, 1, 200)
    expect(summer.fields.find(field => field.x === 600)!.crop).toBeGreaterThan(0.6)
    expect(summer.food).toBeLessThan(before + 30)
    const full = summer.food
    expect(pass(people, 2, 240).food).toBeGreaterThan(full + 25)
  })
  it('lives on the stores through winter', () => {
    const people = society(town({ people: 4, houses: [], food: 120 }))
    expect(pass(people, 3, 240).food).toBeLessThan(110)
  })
  it('hands a reaped sheaf to whoever cut it', () => {
    const people = society(town({ fields: [{ x: 600, z: 600, crop: 1 }] }))
    const load = people.reap(1, { x: 600, z: 600 })
    expect(load).toBeGreaterThan(0)
    expect(people.settlements()[0].fields[0].crop).toBeLessThan(1)
    expect(people.reap(1, { x: 100, z: 100 })).toBe(0)
  })
})

describe('daily life', () => {
  const run = (folk: Folk, towns: Settlement[], seconds: number, season: number, night = false, moment?: 'morning' | 'evening', visit: () => void = () => {}) => {
    const reports = []
    for (let t = 0; t < seconds; t += 0.25) {
      reports.push(folk.advance(0.25, land(season), towns, [], night, moment))
      folk.move(0.25, land(season))
      visit()
    }
    return reports
  }
  const ready = (over: Partial<Settlement> = {}) => {
    const folk = new Folk(createRandom(1))
    const towns = [town(over)]
    run(folk, towns, 1, 0)
    return { folk, towns }
  }
  it('has farmers carry the harvest home', () => {
    const { folk, towns } = ready({ fields: [{ x: 600, z: 600, crop: 1 }] })
    const reports = run(folk, towns, 90, 2)
    expect(reports.flatMap(report => report.reaped).length).toBeGreaterThan(0)
  })
  it('fells a real tree when a lumberjack finishes', () => {
    const { folk, towns } = ready()
    expect(run(folk, towns, 90, 1).flatMap(report => report.felled).length).toBeGreaterThan(0)
  })
  it('gathers at the well in the evening', () => {
    const { folk, towns } = ready()
    run(folk, towns, 60, 1, false, 'evening')
    const well = wellOf(towns[0])
    const around = folk.residents().filter(person => person.job !== 'guard' && near(person, well) < 16)
    expect(around.length).toBeGreaterThan(6)
  })
  it('fetches water from the well in the morning', () => {
    const { folk, towns } = ready()
    let carried = false
    run(folk, towns, 60, 1, false, 'morning', () => (carried ||= folk.residents().some(person => person.carrying === 'water')))
    expect(carried).toBe(true)
  })
  it('stops for a word with a neighbour', () => {
    const { folk, towns } = ready()
    let talked = false
    run(folk, towns, 60, 1, false, 'evening', () => (talked ||= folk.residents().some(person => person.state === 'chat')))
    expect(talked).toBe(true)
  })
  it('keeps small children beside a parent', () => {
    const { folk, towns } = ready()
    const [parent, child] = [folk.residents()[0], folk.residents().find(person => person.job === 'child')!]
    child.parents = [parent.name]
    child.age = 5
    run(folk, towns, 60, 1)
    const moved = folk.residents()
    expect(near(moved.find(person => person.id === child.id)!, moved.find(person => person.id === parent.id)!)).toBeLessThan(10)
  })
})
