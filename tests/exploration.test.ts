import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { placeAt } from '../src/domain/civilization/exploration'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 16 }
const rocky: Land = { plotMeters: 1024, sample: x => (x > 700 ? { ...meadow, grass: 0, height: 20 + (x - 700) * 0.9 } : meadow) }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 400, z: 500, people: 20, food: 2000, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: 410 + i * 12, z: 540, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['scouting'], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}

describe('the unknown land', () => {
  it('holds caves and ore in the rocks, not in the meadows', () => {
    const found = new Set<string>()
    for (let x = 100; x < 1000; x += 17) {
      for (let z = 100; z < 900; z += 17) {
        const place = placeAt({ x, z }, rocky, [])
        if (place) {
          expect(place.kind === 'cave' || place.kind === 'ore' ? x > 690 : true).toBe(true)
          found.add(place.kind)
        }
      }
    }
    expect(found).toContain('cave')
    expect(found).toContain('ore')
    expect(found).toContain('meadow')
  })

  it('remembers a herd it has seen', () => {
    expect(placeAt({ x: 300, z: 300 }, { ...rocky, wildlife: [{ kind: 'horse', x: 310, z: 300 }] }, [])).toMatchObject({ kind: 'herd', beast: 'horse' })
  })

  it('sends a scout far beyond the village, who reports what is there', () => {
    const folk = new Folk(createRandom(2))
    const village = town()
    const seen: { x: number; z: number }[] = []
    for (let t = 0; t < 1200; t++) {
      folk.move(0.5, rocky)
      seen.push(...folk.advance(0.5, rocky, [village], [], false).scouted)
    }
    expect(folk.residents().filter(person => person.job === 'scout')).toHaveLength(1)
    expect(seen.some(point => Math.hypot(point.x - village.x, point.z - village.z) > 150)).toBe(true)
  })

  it('writes down what was found and tells about it once', () => {
    const people = society(town())
    const first = people.explore(0, { x: 300, z: 300 }, { ...rocky, wildlife: [{ kind: 'horse', x: 310, z: 300 }] })
    const again = people.explore(0, { x: 305, z: 300 }, { ...rocky, wildlife: [{ kind: 'horse', x: 310, z: 300 }] })
    expect(first?.text).toContain('разведчик')
    expect(again).toBeNull()
    expect(people.settlements()[0].places).toHaveLength(1)
  })

  it('moves new settlers to a meadow the scouts have found', () => {
    const people = society(town({ people: 60, places: [{ kind: 'meadow', x: 250, z: 250 }] }))
    const wet: Land = { plotMeters: 1024, sample: (x, z) => (Math.hypot(x - 250, z - 340) < 25 || Math.hypot(x - 400, z - 640) < 25 ? { ...meadow, water: 2 } : meadow) }
    for (let t = 0; t < 4000 && people.settlements().length < 2; t++) {
      people.advance(1, wet)
    }
    const child = people.settlements()[1]
    expect(Math.hypot(child.x - 250, child.z - 250)).toBeLessThan(40)
  })
})
