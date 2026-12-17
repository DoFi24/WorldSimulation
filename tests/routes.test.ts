import { describe, expect, it } from 'vitest'
import { findRoute } from '../src/domain/civilization/routes'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { steer, type Body } from '../src/domain/life/motion'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const water = { ...meadow, water: 2 }
const lake = land((x, z) => (Math.hypot(x - 500, z - 500) < 90 ? water : meadow))
const river = land(x => (Math.abs(x - 500) < 14 ? water : meadow))
const wet = (ground: Land, path: { x: number; z: number }[]) => path.filter(point => ground.sample(point.x, point.z).water > 0.15).length
const length = (path: { x: number; z: number }[]) => path.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - path[i].x, point.z - path[i].z), 0)
const from = { x: 300, z: 500 }
const to = { x: 700, z: 500 }

describe('findRoute', () => {
  it('goes straight over open ground', () => {
    expect(length(findRoute(from, to, land())!)).toBeLessThan(420)
  })
  it('walks around a lake instead of bridging it', () => {
    const path = findRoute(from, to, lake)!
    expect(wet(lake, path)).toBe(0)
    expect(path.at(-1)).toEqual(to)
  })
  it('crosses a river that cannot be walked around, by the shortest way', () => {
    const path = findRoute(from, to, river)!
    expect(wet(river, path)).toBeGreaterThan(0)
    expect(wet(river, path)).toBeLessThanOrEqual(2)
  })
  it('picks a pass instead of climbing a ridge', () => {
    const ridge = land((x, z) => ({ ...meadow, height: Math.abs(x - 500) < 40 && Math.abs(z - 700) > 30 ? 80 : 20 }))
    const path = findRoute(from, to, ridge)!
    expect(Math.max(...path.map(point => ridge.sample(point.x, point.z).height))).toBe(20)
  })
  it('joins an existing road rather than running beside it', () => {
    const trunk = findRoute({ x: 300, z: 540 }, { x: 700, z: 540 }, land())!
    const branch = findRoute(from, to, land(), [trunk])!
    const shared = branch.filter(point => Math.abs(point.z - 540) < 9).length
    expect(shared).toBeGreaterThan(branch.length / 2)
  })
  it('gives up when lava blocks every way', () => {
    const wall = land(x => (Math.abs(x - 500) < 20 ? { ...meadow, lava: 2 } : meadow))
    expect(findRoute(from, to, wall)).toBeNull()
  })
})

describe('village roads', () => {
  const town = (id: number, x: number): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: 8, food: 40, wood: 0, houses: [{ x, z: 500, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: id === 0 ? null : 0, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [] })
  it('lays the road along the shore', () => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town(0, 300), town(1, 700)], created: 2 })
    people.advance(0.5, lake)
    const [road] = people.roads()
    expect(road.path.length).toBeGreaterThan(10)
    expect(wet(lake, road.path)).toBe(0)
  })
})

describe('bridges', () => {
  it('lets walkers cross where a deck is', () => {
    const decked: Land = { ...river, deck: (_, z) => Math.abs(z - 500) < 6 }
    const walker: Body = { x: 460, z: 500, heading: 0, course: 0, speed: 0, pace: 6, stride: 0 }
    for (let t = 0; t < 20; t += 0.1) {
      steer(walker, 0.1, decked, { turn: 3, accel: 4, ground: 'land' })
    }
    expect(walker.x).toBeGreaterThan(530)
  })
})

describe('long walks', () => {
  it('leads a resident out of a dead end to work', () => {
    const cup = land((x, z) => {
      const wall = x > 500 && x < 530 && z > 420 && z < 580
      const sides = x > 410 && x < 530 && (Math.abs(z - 420) < 14 || Math.abs(z - 580) < 14)
      return wall || sides ? water : meadow
    })
    const folk = new Folk(createRandom(1))
    const village: Settlement = { id: 1, name: 'Ключи', x: 450, z: 500, people: 3, food: 500, wood: 5, houses: [{ x: 440, z: 500, heading: 0, grand: false, built: 1 }], fields: [{ x: 640, z: 500 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [] }
    let closest = 1000
    let soaked = 0
    for (let t = 0; t < 150; t += 0.25) {
      folk.advance(0.25, cup, [village], [], false)
      folk.move(0.25, cup)
      const farmer = folk.residents().find(person => person.job === 'farmer')!
      closest = Math.min(closest, Math.hypot(farmer.x - 640, farmer.z - 500))
      soaked = Math.max(soaked, cup.sample(farmer.x, farmer.z).water)
    }
    expect(closest).toBeLessThan(15)
    expect(soaked).toBeLessThan(0.4)
  })
})
