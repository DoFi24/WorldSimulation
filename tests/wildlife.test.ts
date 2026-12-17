import { describe, expect, it } from 'vitest'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (over: Partial<LandSample> = {}): Land => ({ plotMeters: 1024, sample: () => ({ ...meadow, ...over }) })
const beast = (id: number, kind: SavedAnimal['kind'], x: number, over: Partial<SavedAnimal> = {}): SavedAnimal => ({ id, kind, x, z: 500, heading: 0, energy: 0.9, age: 900, sick: false, ...over })
const world = (...herd: SavedAnimal[]) => {
  const ecosystem = new Ecosystem(createRandom(1))
  ecosystem.restore({ herd, born: 0, next: 100 })
  return ecosystem
}

describe('scent', () => {
  it('leads a hungry wolf along the trail to prey it cannot see', () => {
    const ecosystem = world(beast(1, 'deer', 300))
    for (let x = 300; x <= 620; x += 8) {
      ecosystem.track({ x, z: 500 }, 1 - (x - 300) / 800)
    }
    const hunter = world(beast(2, 'wolf', 620, { energy: 0.3 }))
    ecosystem.restore({ herd: [...ecosystem.animals(), ...hunter.animals()], born: 0, next: 100 })
    for (let t = 0; t < 20; t += 0.25) {
      ecosystem.advance(0.25, land())
      ecosystem.move(0.25, land())
    }
    expect(ecosystem.animals().find(animal => animal.id === 2)!.x).toBeLessThan(540)
  })
})

describe('winter', () => {
  const energy = (snow: number) => {
    const ecosystem = world(beast(1, 'deer', 500, { energy: 0.5 }))
    for (let i = 0; i < 20; i++) {
      ecosystem.advance(0.5, land({ snow }))
    }
    return ecosystem.animals().find(animal => animal.id === 1)!.energy
  }
  it('lets grazers dig through thin snow but not through drifts', () => {
    expect(energy(0)).toBeGreaterThan(energy(0.5))
    expect(energy(0.5)).toBeGreaterThan(energy(2))
  })
  it('puts a bear to sleep till spring', () => {
    const ecosystem = world(beast(1, 'bear', 500))
    ecosystem.setSeason(3)
    for (let i = 0; i < 40; i++) {
      ecosystem.advance(0.5, land())
    }
    expect(ecosystem.animals().find(animal => animal.id === 1)!.state).toBe('sleep')
  })
})

describe('animal paths', () => {
  it('are worn by herds going the same way again and again', () => {
    const life = new Life(createRandom(1))
    for (let round = 0; round < 25; round++) {
      life.ecosystem.restore({ herd: [beast(1, 'deer', 500, { course: 0, pace: 6, speed: 6 })], born: 0, next: 100 })
      for (let t = 0; t < 3; t += 0.1) {
        life.move(0.1, land())
      }
    }
    expect(life.trails.paths().length).toBeGreaterThan(0)
  })
})
