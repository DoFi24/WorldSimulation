import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { inspect } from '../src/domain/civilization/inspect'
import { lotsOf, penOf, streetsOf } from '../src/domain/civilization/layout'
import { findRoute } from '../src/domain/civilization/routes'
import { aqueductPath, sanctuaries, wallPlan } from '../src/domain/civilization/works'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1536, sample: () => meadow }
const pitted: Land = { plotMeters: 1536, sample: (x, z) => (Math.hypot(x - 560, z - 500) < 18 ? { ...meadow, height: 6 } : meadow) }
const town = (id: number, x: number, houses: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: houses * 5, food: houses * 100, wood: 100, houses: lotsOf({ x, z: 500 }).slice(0, houses).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: true, axis: 0, log: [], knowledge: { known: ['walls'] as DiscoveryId[], trials: {} }, ...over })

describe('walls', () => {
  it('follow the shape of the houses instead of drawing a circle', () => {
    const village = town(0, 500, 40)
    const reaches = wallPlan(village, [village], flat).map(piece => Math.hypot(piece.x - 500, piece.z - 500))
    expect(Math.max(...reaches) - Math.min(...reaches)).toBeGreaterThan(20)
    expect(village.houses.every(house => wallPlan(village, [village], flat).every(piece => Math.hypot(piece.x - house.x, piece.z - house.z) > 5))).toBe(true)
  })

  it('leave a gap over a pit and over water', () => {
    const village = town(0, 500, 60)
    const pieces = wallPlan(village, [village], pitted)
    expect(pieces.some(piece => Math.hypot(piece.x - 560, piece.z - 500) < 20)).toBe(false)
    const wet: Land = { plotMeters: 1536, sample: x => (x > 540 ? { ...meadow, water: 2 } : meadow) }
    expect(wallPlan(village, [village], wet).every(piece => wet.sample(piece.x, piece.z).water < 0.1)).toBe(true)
  })

  it('stop at the border with a neighbour', () => {
    const first = town(0, 500, 60)
    const second = town(1, 700, 60)
    const towns = [first, second]
    expect(wallPlan(first, towns, flat).every(piece => piece.x <= 601)).toBe(true)
    expect(wallPlan(second, towns, flat).every(piece => piece.x >= 599)).toBe(true)
  })
})

describe('the streets of a big town', () => {
  it('are shunned by wild beasts out to the last house', () => {
    const village = town(0, 500, 180)
    const farthest = Math.max(...village.houses.map(house => Math.hypot(house.x - 500, house.z - 500)))
    expect(sanctuaries([village], false)[0].radius).toBeGreaterThan(farthest)
    expect(sanctuaries([town(1, 900, 4, { palisade: false })], false)).toEqual([])
  })
})

describe('wall remains', () => {
  it('leave the pen open and make a gate for the road', () => {
    const village = town(0, 500, 60)
    const whole = wallPlan(village, [village], flat)
    const pen = whole[0]
    const road = whole[Math.floor(whole.length / 2)]
    village.penSite = { x: pen.x, z: pen.z }
    village.route = { surveyed: 0, path: [{ x: 500, z: 500 }, { x: road.x + (road.x - 500), z: road.z + (road.z - 500) }] }
    const pieces = wallPlan(village, [village], flat)
    expect(pieces.every(piece => Math.hypot(piece.x - pen.x, piece.z - pen.z) >= 13)).toBe(true)
    expect(pieces.every(piece => Math.hypot(piece.x - road.x, piece.z - road.z) >= 4)).toBe(true)
  })

  it('never stand as a lone block or two', () => {
    const village = town(0, 500, 60)
    const broken: Land = { plotMeters: 1536, sample: x => (Math.floor(x / 15) % 2 === 0 ? { ...meadow, water: 2 } : meadow) }
    const pieces = wallPlan(village, [village], broken)
    const linked = (from: (typeof pieces)[number]) => {
      const found = new Set([from])
      for (const piece of found) {
        pieces.filter(other => Math.hypot(other.x - piece.x, other.z - piece.z) < 10).forEach(other => found.add(other))
      }
      return found.size
    }
    expect(pieces.every(piece => linked(piece) >= 3)).toBe(true)
  })

  it('are shared along a border instead of doubled', () => {
    const first = town(0, 500, 60)
    const second = town(1, 700, 60)
    const towns = [first, second]
    first.wall = wallPlan(first, towns, flat)
    expect(wallPlan(second, towns, flat).every(piece => first.wall!.every(other => Math.hypot(other.x - piece.x, other.z - piece.z) >= 20))).toBe(true)
  })
})

describe('an aqueduct', () => {
  it('keeps well away from the houses when there is room to go round', () => {
    const village = town(0, 500, 20)
    const between = town(1, 760, 20)
    const path = aqueductPath(village, [village, between], { x: 1000, z: 500 }, flat)!
    const steps = path.slice(1).flatMap((end, i) => Array.from({ length: 40 }, (_, step) => ({ x: path[i].x + ((end.x - path[i].x) * step) / 40, z: path[i].z + ((end.z - path[i].z) * step) / 40 })))
    expect(between.houses.every(house => steps.every(point => Math.hypot(point.x - house.x, point.z - house.z) > 11))).toBe(true)
  })

  it('does not cross the aqueduct of another town', () => {
    const village = town(0, 500, 20)
    const other = town(1, 500, 10, { z: 900, houses: [], channel: [{ x: 700, z: 300 }, { x: 700, z: 700 }] })
    const path = aqueductPath(village, [village, other], { x: 900, z: 500 }, flat)!
    const steps = path.slice(1).flatMap((end, i) => Array.from({ length: 80 }, (_, step) => ({ x: path[i].x + ((end.x - path[i].x) * step) / 80, z: path[i].z + ((end.z - path[i].z) * step) / 80 })))
    expect(steps.every(point => !(Math.abs(point.x - 700) < 4 && point.z > 300 && point.z < 700))).toBe(true)
  })

  it('runs straight where nothing stands in the way', () => {
    const village = town(0, 500, 20)
    expect(aqueductPath(village, [village], { x: 900, z: 700 }, flat)).toHaveLength(2)
  })

  it('goes round the houses and ends at the edge of the town', () => {
    const village = town(0, 500, 40)
    const between = town(1, 760, 20)
    const path = aqueductPath(village, [village, between], { x: 1000, z: 500 }, flat)!
    expect(path.length).toBeGreaterThanOrEqual(2)
    const walked = path.slice(1).flatMap((end, i) => Array.from({ length: 20 }, (_, step) => ({ x: path[i].x + ((end.x - path[i].x) * step) / 20, z: path[i].z + ((end.z - path[i].z) * step) / 20 })))
    expect([...village.houses, ...between.houses].every(house => walked.every(point => Math.hypot(point.x - house.x, point.z - house.z) > 4))).toBe(true)
    expect(Math.hypot(path.at(-1)!.x - 500, path.at(-1)!.z - 500)).toBeGreaterThan(30)
  })
})

describe('roads', () => {
  it('go round a deep pit', () => {
    const ravine: Land = { plotMeters: 1024, sample: (x, z) => (Math.hypot(x - 500, z - 500) < 60 ? { ...meadow, height: 2 } : meadow) }
    const road = findRoute({ x: 300, z: 500 }, { x: 700, z: 500 }, ravine)!
    expect(road.every(point => ravine.sample(point.x, point.z).height > 10)).toBe(true)
  })
})

describe('neighbouring towns', () => {
  const live = (people: Civilization, seconds: number) => {
    const news: string[] = []
    for (let second = 0; second < seconds; second++) {
      news.push(...people.advance(1, flat).news.map(item => item.text))
    }
    return news
  }

  it('grow together into one when their houses meet', () => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town(0, 500, 40), town(1, 630, 30)], created: 2 })
    const before = people.population()
    const news = live(people, 5)
    expect(people.settlements()).toHaveLength(1)
    const [city] = people.settlements()
    expect(city.houses.length).toBeGreaterThanOrEqual(70)
    expect(city.quarters).toHaveLength(1)
    expect(streetsOf(city).length).toBeGreaterThan(streetsOf({ ...city, quarters: [] }).length)
    expect(people.population()).toBeGreaterThan(before * 0.95)
    expect(news.some(text => text.includes('срослись'))).toBe(true)
  })

  it('keep a border when they are enemies', () => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town(0, 500, 40, { ties: { 1: -0.9 } }), town(1, 630, 30, { ties: { 0: -0.9 } })], created: 2 })
    live(people, 5)
    expect(people.settlements()).toHaveLength(2)
  })

  it('do not build on the far side of their border', () => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town(0, 500, 6, { people: 90, ties: { 1: -0.9 } }), town(1, 760, 6, { people: 90, ties: { 0: -0.9 } })], created: 2 })
    live(people, 600)
    const [west, east] = people.settlements()
    expect(west.houses.every(house => house.x < 640)).toBe(true)
    expect(east.houses.every(house => house.x > 620)).toBe(true)
  })
})

describe('settlers', () => {
  it('do not found a village on the doorstep of a town, only to melt back into it', () => {
    const people = new Civilization(createRandom(2))
    people.restore({ towns: [town(0, 500, 120, { people: 700, food: 9000 })], created: 1 })
    let joined = 0
    for (let second = 0; second < 960 * 20; second += 4) {
      joined += people.advance(4, { ...flat, season: Math.floor((second % 960) / 240) }).merged?.length ?? 0
    }
    expect(joined).toBeLessThan(10)
    expect(Math.max(...people.settlements().map(settlement => settlement.quarters?.length ?? 0))).toBeLessThanOrEqual(3)
  }, 200_000)
})

describe('a world checked for nonsense', () => {
  it('finds what is wrong in a crowded place', () => {
    const village = town(0, 500, 20)
    const house = village.houses[0]
    village.fields = [{ x: house.x, z: house.z }]
    village.houses.push({ ...house })
    const issues = inspect([village], flat).map(issue => issue.kind)
    expect(issues).toContain('поле под домом')
    expect(issues).toContain('дом на доме')
  })

  it('keeps pens and workshops outside the houses', () => {
    const city = town(0, 500, 200)
    const pen = penOf(city)
    expect(city.houses.every(house => Math.hypot(house.x - pen.x, house.z - pen.z) > 10)).toBe(true)
  })

  it('stays free of nonsense after years of growth on rough land', () => {
    const rough: Land = {
      plotMeters: 1536,
      season: 1,
      sample: (x, z) => {
        if (Math.hypot(x - 900, z - 700) < 70) {
          return { ...meadow, water: 2, grass: 0 }
        }
        if (Math.abs(x - 420) < 16) {
          return { ...meadow, water: 1.5, grass: 0 }
        }
        const pit = [[620, 560], [820, 420], [560, 880]].some(([px, pz]) => Math.hypot(x - px, z - pz) < 34)
        return { ...meadow, height: pit ? 8 : 20 + Math.sin(x / 130) * 3 }
      },
    }
    const people = new Civilization(createRandom(5))
    for (let second = 0; second < 960 * 48; second += 4) {
      people.advance(4, { ...rough, season: Math.floor((second % 960) / 240) })
    }
    const found = inspect(people.settlements(), rough, people.roads())
    expect(people.houses().length).toBeGreaterThan(90)
    expect(found).toEqual([])
  }, 120_000)
})
