import { describe, expect, it } from 'vitest'
import { Life } from '../src/domain/life/Life'
import type { Land, LandSample } from '../src/domain/life/Land'
import { villageName } from '../src/domain/people/names'
import { RngHub } from '../src/domain/random/RngHub'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: x => (x < 400 ? { ...meadow, water: 1.2, grass: 0 } : meadow) }
const settled = () => {
  const life = new Life(createRandom(1))
  for (let t = 0; t < 600; t++) {
    life.advance(1, land)
    life.move(1, land)
  }
  return life
}

describe('the dead stay dead', { timeout: 30_000 }, () => {
  it('does not bring back people killed by a disaster', () => {
    const life = settled()
    const [town] = life.people.settlements()
    const before = new Set(life.folk.residents().map(person => person.id))
    life.impact({ kind: 'shock', x: town.x, z: town.z, radius: 900, force: 5 })
    life.advance(1, land)
    expect(life.folk.residents().filter(person => before.has(person.id))).toHaveLength(0)
    expect(life.people.settlements().every(settlement => settlement.id !== town.id)).toBe(true)
    expect(before.size).toBeGreaterThan(5)
    expect(life.deaths().filter(death => death.cause === 'стихия').length).toBe(before.size)
  })

  it('takes the sick and the old first when hunger thins a village, and records why', () => {
    const life = settled()
    const [town] = life.people.settlements()
    const citizens = life.folk.residents().filter(person => person.town === town.id)
    citizens[0].age = 70
    citizens[1].ill = 30
    life.people.lose(town.id, 2, 'голод')
    life.advance(0.1, land)
    const gone = life.deaths().slice(-2)
    expect(new Set(gone.map(death => death.id))).toEqual(new Set([citizens[0].id, citizens[1].id]))
    expect(gone.every(death => death.cause === 'голод')).toBe(true)
    expect(life.people.settlements()[0].deaths!['голод']).toBe(2)
  })

  it('takes only the one a beast caught, not the namesakes', () => {
    const life = settled()
    const [first, second] = life.folk.residents()
    second.name = first.name
    life.folk.kill(first.id)
    expect(life.folk.residents().some(person => person.id === second.id)).toBe(true)
  })

  it('gives every person a sex and every child known parents by number', () => {
    const life = settled()
    for (let t = 0; t < 2000; t++) {
      life.advance(1, land)
    }
    const residents = life.folk.residents()
    expect(residents.every(person => person.sex === 'male' || person.sex === 'female')).toBe(true)
    const born = residents.filter(person => person.parents)
    expect(born.length).toBeGreaterThan(0)
    expect(born.every(person => typeof person.motherId === 'number' && typeof person.fatherId === 'number' && person.motherId !== person.fatherId)).toBe(true)
  }, 60_000)
})

describe('names of villages', () => {
  it('never run out', () => {
    const random = createRandom(2)
    const used: string[] = []
    for (let i = 0; i < 80; i++) {
      used.push(villageName(random, used))
    }
    expect(new Set(used).size).toBe(80)
    expect(used.every(name => typeof name === 'string' && name.length > 2)).toBe(true)
  })
})

describe('named streams of chance', () => {
  it('give each part its own sequence that survives saving', () => {
    const hub = new RngHub(7)
    const weather = hub.fork('weather')
    const alone = [new RngHub(7).fork('weather')(), 0][0]
    hub.fork('folk')()
    expect(weather()).toBe(alone)
    const saved = hub.snapshot()
    const next = [weather(), weather()]
    hub.restoreAll(saved)
    expect([weather(), weather()]).toEqual(next)
    expect(new RngHub(8).fork('weather')()).not.toBe(alone)
  })
})
