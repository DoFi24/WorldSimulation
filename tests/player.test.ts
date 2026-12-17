import { describe, expect, it } from 'vitest'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { label } from '../src/domain/life/labels'
import { revive } from '../src/domain/life/animal'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const barren = land(() => ({ ...meadow, grass: 0, trees: 0 }))
const fertile = land(x => (x < 500 ? { ...meadow, water: 1.2, grass: 0, trees: 0 } : meadow))
const beast = (id: number, kind: SavedAnimal['kind'], x: number, z: number, over: Partial<SavedAnimal> = {}): SavedAnimal => ({ id, kind, x, z, heading: 0, energy: 0.9, age: 100, sick: false, ...over })
const run = (ecosystem: Ecosystem, ground: Land, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.25) {
    ecosystem.advance(0.25, ground)
    ecosystem.move(0.25, ground)
  }
}
const settled = () => {
  const life = new Life(createRandom(4))
  for (let i = 0; i < 1000; i++) {
    life.advance(0.5, fertile)
    life.move(0.5, fertile)
  }
  return life
}

describe('player and animals', () => {
  it('releases an animal where asked and takes it back', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.release('deer', { x: 300, z: 300 })
    expect(ecosystem.count('deer')).toBe(1)
    expect(ecosystem.remove({ x: 301, z: 300 }, 20)).toBe(1)
    expect(ecosystem.count('deer')).toBe(0)
  })
  it('draws hungry grazers to scattered food', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.restore({ herd: [beast(1, 'deer', 500, 500, { energy: 0.4 })], born: 0, next: 100 })
    ecosystem.scatter({ x: 540, z: 500 })
    run(ecosystem, barren, 14)
    expect(ecosystem.animals().find(animal => animal.id === 1)!.energy).toBeGreaterThan(0.6)
  })
  it('scatters animals away from a disturbance', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.restore({ herd: [beast(1, 'deer', 500, 500)], born: 0, next: 100 })
    ecosystem.startle({ x: 485, z: 500 }, 20)
    run(ecosystem, land(), 3)
    expect(ecosystem.animals().find(animal => animal.id === 1)!.x).toBeGreaterThan(508)
  })
  it('leaves breeding of livestock to the village', () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.restore({ herd: Array.from({ length: 6 }, (_, i) => beast(i, 'chicken', 500 + i, 500, { energy: 1 })), born: 0, next: 100 })
    run(ecosystem, land(), 60)
    expect(ecosystem.count('chicken')).toBe(6)
  })
})

describe('player and people', () => {
  it('settles a newcomer into the nearest village and takes one away', () => {
    const life = settled()
    const town = life.people.settlements()[0]
    const before = Math.round(town.people)
    expect(life.welcome({ x: town.x, z: town.z })).toBe(town.name)
    expect(Math.round(town.people)).toBe(before + 1)
    const person = life.folk.residents()[0]
    const count = life.folk.residents().length
    expect(life.dismiss(person, 3)).toBe(true)
    expect(life.folk.residents().length).toBe(count - 1)
  }, 60_000)
  it('says there is nobody to join when there are no villages', () => {
    expect(new Life(createRandom(1)).welcome({ x: 100, z: 100 })).toBeNull()
  })
})

describe('labels', () => {
  const animal = (over: Partial<SavedAnimal>) => revive(beast(1, 'deer', 0, 0, over))
  it('names what matters most above the head', () => {
    expect(label(animal({ state: 'flee', energy: 0.1 }))).toBe('боится')
    expect(label(animal({ energy: 0.1 }))).toBe('голоден')
    expect(label(animal({ state: 'sleep' }))).toBe('спит')
    expect(label(animal({ state: 'hunt' }))).toBe('охотится')
    expect(label(animal({}))).toBeNull()
  })
})
