import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { CELL_FLOATS, Field } from '../src/domain/world/CellLayout'
import { generateWorld } from '../src/domain/world/generateWorld'
import { createRandom } from '../src/domain/world/noise'
import { presetById } from '../src/domain/world/presets'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const barren: LandSample = { ...meadow, grass: 0 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })

describe('winter stores', () => {
  const rabbit: SavedAnimal = { id: 1, kind: 'rabbit', x: 500, z: 500, heading: 0, energy: 0.9, age: 40, sick: false }
  const world = () => {
    const ecosystem = new Ecosystem(createRandom(1))
    ecosystem.restore({ herd: [rabbit], born: 0, next: 100 })
    return ecosystem
  }
  const forest = land(() => ({ ...meadow, trees: 0.8 }))
  const run = (ecosystem: Ecosystem, ground: Land, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.5) {
      ecosystem.advance(0.5, ground)
    }
  }
  const mine = (ecosystem: Ecosystem) => ecosystem.animals().find(animal => animal.id === 1)!
  it('gathers a store in autumn and lives on it in winter', () => {
    const ecosystem = world()
    ecosystem.setSeason(2)
    run(ecosystem, forest, 30)
    expect(mine(ecosystem).store).toBeGreaterThan(0.3)
    ecosystem.setSeason(3)
    const stored = mine(ecosystem).store
    run(ecosystem, land(() => barren), 60)
    expect(mine(ecosystem).energy).toBeGreaterThan(0.6)
    expect(mine(ecosystem).store).toBeLessThan(stored)
  })
})

describe('fishing from a boat', () => {
  const river = land(x => (x < 420 ? { ...meadow, water: 1.2, grass: 0 } : meadow))
  const town: Settlement = { id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 20, wood: 5, houses: [0, 1, 2].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [{ x: 405, z: 500 }], mine: null, canals: [], parent: null, rank: 0, tech: 2, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [] }
  it('rows out, fishes on the water and comes back ashore with the catch', () => {
    const folk = new Folk(createRandom(1))
    let aboard = false
    let landed = false
    let wet = false
    for (let t = 0; t < 120; t += 0.25) {
      folk.advance(0.25, river, [town], [], false)
      folk.move(0.25, river)
      const fisher = folk.residents().find(person => person.job === 'fisher')!
      if (fisher.aboard) {
        aboard = true
        wet = Math.hypot(fisher.x - 405, fisher.z - 500) < 3
      } else if (aboard && fisher.carrying === 'fish') {
        landed = river.sample(fisher.x, fisher.z).water < 0.4
      }
    }
    expect([aboard, wet, landed]).toEqual([true, true, true])
  })
})

describe('oxbow lakes', () => {
  it('leaves crescent ponds beside the river bed of the valley', () => {
    const size = 128
    const cells = generateWorld({ size, cellMeters: 8 }, presetById('valley'), 7)
    let pools = 0
    for (let i = 0; i < size * size; i++) {
      if (cells[i * CELL_FLOATS + Field.water] > 1) {
        pools++
      }
    }
    expect(pools).toBeGreaterThan(20)
    expect(pools).toBeLessThan(size * size * 0.05)
  })
})
