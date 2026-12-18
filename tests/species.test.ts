import { describe, expect, it } from 'vitest'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { SPECIES } from '../src/domain/life/species'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'
import { former } from '../src/domain/knowledge/learning'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.4, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const fertile = land(x => (x < 420 ? { ...meadow, water: x > 395 ? 0.2 : 1.2, grass: 0 } : meadow))
const beast = (id: number, kind: SavedAnimal['kind'], x: number, z: number, over: Partial<SavedAnimal> = {}): SavedAnimal => ({ id, kind, x, z, heading: 0, energy: 0.9, age: 100, sick: false, ...over })
const world = (...herd: SavedAnimal[]) => {
  const ecosystem = new Ecosystem(createRandom(1))
  ecosystem.restore({ herd, born: 0, next: 100 })
  return ecosystem
}
const run = (ecosystem: Ecosystem, ground: Land, seconds: number, visit: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += 0.25) {
    ecosystem.advance(0.25, ground)
    ecosystem.move(0.25, ground)
    visit()
  }
}

describe('food web', () => {
  it('knows the new animals', () => {
    for (const kind of ['bear', 'fox', 'boar', 'hawk', 'eagle', 'frog', 'crow', 'bee', 'chicken', 'sheep', 'cow', 'dog'] as const) {
      expect(SPECIES[kind].limit, kind).toBeGreaterThan(0)
    }
  })
  it.each([
    ['fox', 'rabbit'],
    ['hawk', 'frog'],
    ['bear', 'boar'],
    ['eagle', 'fox'],
  ] as const)('lets a hungry %s hunt a %s', (hunter, quarry) => {
    const ecosystem = world(beast(1, quarry, 520, 500, { energy: 0.9 }), beast(2, hunter, 500, 500, { energy: 0.2 }))
    let chased = false
    run(ecosystem, land(), 6, () => {
      const found = ecosystem.animals().find(animal => animal.id === 2)
      chased ||= found?.target === 1 || ecosystem.carcasses().some(carcass => carcass.id === 1)
    })
    expect(chased).toBe(true)
  })
  it('sends crows to a carcass', () => {
    const ecosystem = world(beast(1, 'crow', 500, 500, { energy: 0.4 }))
    ecosystem.restore({ herd: ecosystem.animals().slice(), born: 0, next: 100, carcasses: [{ id: 9, x: 580, z: 500, meat: 1, age: 0 }] })
    run(ecosystem, land(), 12)
    expect(ecosystem.animals().find(animal => animal.id === 1)!.energy).toBeGreaterThan(0.5)
  })
  it('spreads disease from one kind to another', () => {
    const ecosystem = world(...[1, 7, 8].map(id => beast(id, 'rabbit', 500 + id, 502, { sick: true })), ...[2, 3, 4, 5, 6].map(id => beast(id, 'sheep', 500 + id, 500)))
    let caught = false
    run(ecosystem, land(), 60, () => (caught ||= ecosystem.animals().some(animal => animal.kind === 'sheep' && animal.sick)))
    expect(caught).toBe(true)
  })
})

describe('village animals', () => {
  const settle = (seconds: number) => {
    const life = new Life(createRandom(4))
    for (let t = 0; t < seconds; t += 0.5) {
      life.advance(0.5, fertile)
      school(life.people)
      life.move(0.5, fertile)
    }
    return life
  }
  it('keeps livestock near the village', () => {
    const kinds = new Set<string>()
    const life = settle(300)
    for (let t = 0; t < 200; t += 0.5) {
      life.advance(0.5, fertile)
      school(life.people)
      life.move(0.5, fertile)
      life.animals().forEach(animal => kinds.add(animal.kind))
    }
    const town = life.people.settlements()[0]
    const stock = life.animals().filter(animal => SPECIES[animal.kind].domestic)
    expect(kinds).toContain('sheep')
    expect(kinds).toContain('chicken')
    expect(stock.some(animal => Math.hypot(animal.x - town.x, animal.z - town.z) < 150)).toBe(true)
  }, 60_000)
  it('tames a fed wolf that stays by the village into a dog', () => {
    const life = settle(300)
    const town = life.people.settlements()[0]
    town.knowledge = former(1)
    let tamed = false
    for (let i = 0; i < 2400 && !tamed; i++) {
      const state = life.ecosystem.snapshot()
      if (!state.herd.some(animal => animal.id === 9999)) {
        state.herd.push({ ...state.herd[0], id: 9999, kind: 'wolf', x: town.x + 45, z: town.z, energy: 0.9, age: 100, state: 'wander' })
        life.ecosystem.restore(state)
      }
      life.advance(0.5, fertile)
      tamed = life.animals().some(animal => animal.kind === 'dog')
    }
    expect(tamed).toBe(true)
  }, 60_000)
})

describe('guard dogs', () => {
  it('keeps a wolf away from where the dog stands', () => {
    const life = new Life(createRandom(1))
    life.ecosystem.restore({ herd: [beast(1, 'wolf', 515, 500, { energy: 0.8 }), beast(2, 'dog', 500, 500)], born: 0, next: 100 })
    life.advance(0.25, land())
    expect(life.animal(1)!.state).toBe('flee')
  })
})

describe('long run', () => {
  it('keeps the richer food web alive', () => {
    const life = new Life(createRandom(9))
    const seen = new Set<string>()
    for (let i = 0; i < 4000; i++) {
      life.advance(1, fertile)
      life.move(1, fertile)
      if (i % 100 === 0) {
        life.animals().forEach(animal => seen.add(animal.kind))
      }
    }
    for (const kind of ['rabbit', 'deer', 'boar', 'fish', 'frog', 'bee'] as const) {
      expect(life.ecosystem.count(kind), kind).toBeGreaterThan(0)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['wolf', 'bear', 'fox', 'hawk', 'eagle', 'crow']))
  }, 180_000)
})
