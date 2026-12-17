import { describe, expect, it } from 'vitest'
import { Ecosystem, type SavedAnimal } from '../src/domain/life/Ecosystem'
import type { Land, LandSample } from '../src/domain/life/Land'
import { notices } from '../src/domain/life/senses'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const pond = land((x, z) => (Math.hypot(x - 600, z - 500) < 25 ? { ...meadow, water: 1, grass: 0 } : meadow))
const beast = (id: number, kind: SavedAnimal['kind'], x: number, z: number, over: Partial<SavedAnimal> = {}): SavedAnimal => ({ id, kind, x, z, heading: 0, energy: 0.9, age: 100, sick: false, ...over })
const world = (...herd: SavedAnimal[]) => {
  const ecosystem = new Ecosystem(createRandom(1))
  ecosystem.restore({ herd, born: 0, next: 100 })
  return ecosystem
}
const run = (ecosystem: Ecosystem, ground: Land, seconds: number, visit: () => void = () => {}) => {
  const reports = []
  for (let t = 0; t < seconds; t += 0.25) {
    reports.push(ecosystem.advance(0.25, ground))
    ecosystem.move(0.25, ground)
    visit()
  }
  return reports
}
const find = (ecosystem: Ecosystem, id: number) => ecosystem.animals().find(animal => animal.id === id)!
const apart = (ecosystem: Ecosystem, a: number, b: number) => Math.hypot(find(ecosystem, a).x - find(ecosystem, b).x, find(ecosystem, a).z - find(ecosystem, b).z)

describe('senses', () => {
  const at = { x: 0, z: 0 }
  const far = { x: 50, z: 0 }
  it('sees less at night and among trees', () => {
    expect(notices(at, far, { sight: 60, night: false, cover: 0 })).toBe(true)
    expect(notices(at, far, { sight: 60, night: true, cover: 0 })).toBe(false)
    expect(notices(at, far, { sight: 60, night: false, cover: 0.8 })).toBe(false)
  })
  it('smells what is upwind beyond sight', () => {
    expect(notices(at, far, { sight: 40, night: false, cover: 0, wind: { x: -1, z: 0 } })).toBe(true)
    expect(notices(at, far, { sight: 40, night: false, cover: 0, wind: { x: 1, z: 0 } })).toBe(false)
  })
})

describe('prey and predators', () => {
  it('runs away from a wolf it notices', () => {
    const ecosystem = world(beast(1, 'deer', 500, 500), beast(2, 'wolf', 470, 500, { energy: 0.3 }))
    ecosystem.advance(0.25, land())
    expect(find(ecosystem, 1).state).toBe('flee')
    run(ecosystem, land(), 2)
    expect(find(ecosystem, 1).x).toBeGreaterThan(506)
  })
  it('raises the alarm for the rest of the herd', () => {
    const ecosystem = world(beast(1, 'deer', 500, 500), beast(3, 'deer', 525, 500), beast(2, 'wolf', 445, 500, { energy: 0.3, state: 'hunt' }))
    ecosystem.advance(0.25, land())
    expect(find(ecosystem, 3).state).toBe('flee')
  })
  it('stalks first and then chases with tiring legs', () => {
    const ecosystem = world(beast(1, 'deer', 560, 500), beast(2, 'wolf', 470, 500, { energy: 0.3 }))
    ecosystem.advance(0.25, land())
    expect(find(ecosystem, 2).state).toBe('stalk')
    const seen = new Set<string>()
    let tired = 1
    run(ecosystem, land(), 20, () => {
      const wolf = ecosystem.animals().find(animal => animal.kind === 'wolf')!
      seen.add(wolf.state)
      tired = Math.min(tired, wolf.stamina)
    })
    expect(seen.has('hunt')).toBe(true)
    expect(tired).toBeLessThan(0.9)
  })
  it('leaves a carcass that feeds the pack and then enriches the soil', () => {
    const ecosystem = world(beast(1, 'rabbit', 503, 500, { energy: 0.05, stamina: 0 }), beast(2, 'wolf', 500, 500, { energy: 0.3 }), beast(3, 'wolf', 490, 505, { energy: 0.3 }))
    let carcasses = 0
    let fed = 0
    const reports = run(ecosystem, land(), 40, () => {
      carcasses = Math.max(carcasses, ecosystem.carcasses().length)
      fed = Math.max(fed, find(ecosystem, 3)?.energy ?? 0)
    })
    expect(carcasses).toBeGreaterThan(0)
    expect(fed).toBeGreaterThan(0.35)
    expect(reports.flatMap(report => report.fertilized).length).toBeGreaterThan(0)
  })
})

describe('needs', () => {
  it('walks to water when thirsty and drinks', () => {
    const ecosystem = world(beast(1, 'deer', 520, 500, { water: 0.2 }))
    ecosystem.advance(0.25, pond)
    expect(find(ecosystem, 1).state).toBe('drink')
    run(ecosystem, pond, 30)
    expect(find(ecosystem, 1).water).toBeGreaterThan(0.8)
  })
  it('goes home and sleeps at night', () => {
    const ecosystem = world(beast(1, 'deer', 540, 500, { hx: 500, hz: 500 }))
    ecosystem.setNight(true)
    run(ecosystem, land(), 30)
    expect(find(ecosystem, 1).state).toBe('sleep')
    expect(find(ecosystem, 1).speed).toBe(0)
    expect(Math.hypot(find(ecosystem, 1).x - 500, find(ecosystem, 1).z - 500)).toBeLessThan(20)
  })
})

describe('herds and families', () => {
  it('draws stragglers back to the herd', () => {
    const ecosystem = world(beast(1, 'deer', 500, 500), beast(2, 'deer', 555, 500))
    run(ecosystem, land(), 20)
    expect(apart(ecosystem, 1, 2)).toBeLessThan(35)
  })
  it('follows the direction of the eldest', () => {
    const ecosystem = world(beast(1, 'deer', 500, 500, { age: 200, heading: Math.PI / 2 }), beast(2, 'deer', 508, 500, { age: 60, heading: -Math.PI / 2 }))
    run(ecosystem, land(), 1)
    const gap = find(ecosystem, 2).course - find(ecosystem, 1).course
    expect(Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap)))).toBeLessThan(0.6)
  })
  it('keeps the young beside their mother', () => {
    const ecosystem = world(beast(1, 'deer', 500, 500), beast(2, 'deer', 540, 540, { age: 1, mother: 1 }))
    run(ecosystem, land(), 20)
    expect(apart(ecosystem, 1, 2)).toBeLessThan(12)
  })
  it('passes traits to the young with small changes', () => {
    const ecosystem = world(...[1, 2, 3, 4].map(id => beast(id, 'rabbit', 500 + id, 500, { energy: 1, genes: { speed: 1.3, sight: 1, size: 1 } })))
    run(ecosystem, land(), 60)
    const young = ecosystem.animals().filter(animal => animal.id >= 100 && animal.kind === 'rabbit' && animal.age < 100)
    expect(young.length).toBeGreaterThan(0)
    expect(young.every(animal => animal.genes.speed > 1.05 && animal.mother !== null)).toBe(true)
  })
  it('breeds far less in winter', () => {
    const born = (season: number) => {
      const ecosystem = world(...Array.from({ length: 10 }, (_, i) => beast(i, 'rabbit', 500 + i * 2, 500, { energy: 1 })))
      ecosystem.setSeason(season)
      run(ecosystem, land(), 40)
      return ecosystem.births()
    }
    expect(born(0)).toBeGreaterThan(born(3) * 2)
  })
})
