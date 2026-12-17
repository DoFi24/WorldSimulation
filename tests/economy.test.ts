import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { forgeOf, kilnOf, penOf } from '../src/domain/civilization/layout'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { SPECIES } from '../src/domain/life/species'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => meadow }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 32, food: 300, wood: 20, houses: Array.from({ length: 8 }, (_, i) => ({ x: 530 + i * 12, z: 520, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 1, progress: 20, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], ...over })
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('crafts', () => {
  it('puts smiths and potters to work at their own yards', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town({ tech: 3 })]
    for (let t = 0; t < 90; t += 0.25) {
      folk.advance(0.25, land, towns, [], false)
      folk.move(0.25, land)
    }
    const smith = folk.residents().find(person => person.job === 'smith')!
    const potter = folk.residents().find(person => person.job === 'potter')!
    expect(near(smith, forgeOf(towns[0]))).toBeLessThan(12)
    expect(near(potter, kilnOf(towns[0]))).toBeLessThan(12)
  })
})

describe('caravans', () => {
  it('take spare firewood to the neighbour that lacks it and show their cargo', () => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town({ wood: 60 }), town({ id: 1, name: 'Броды', x: 800, wood: 0, parent: 0, houses: [{ x: 830, z: 520, heading: 0, grand: false, built: 1 }] })], created: 2 })
    people.advance(5, land)
    const [rich, poor] = people.settlements()
    expect(poor.wood).toBeGreaterThan(0)
    expect(rich.wood).toBeLessThan(60)
    expect(poor.shipment?.cargo).toBe('wood')
  })
})

describe('livestock pens', () => {
  it('keeps village animals in a pen at the edge', () => {
    const life = new Life(createRandom(4))
    life.restore({ ecosystem: { herd: [], born: 0, next: 0 }, people: { towns: [town()], created: 1 } })
    for (let t = 0; t < 120; t += 0.5) {
      life.advance(0.5, land)
      life.move(0.5, land)
    }
    const stock = life.animals().filter(animal => SPECIES[animal.kind].domestic && animal.kind !== 'dog')
    const pen = penOf(life.people.settlements()[0])
    expect(stock.length).toBeGreaterThan(3)
    expect(stock.every(animal => near({ x: animal.hx, z: animal.hz }, pen) < 1)).toBe(true)
  })
})
