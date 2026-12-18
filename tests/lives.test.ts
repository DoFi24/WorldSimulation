import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import type { Death } from '../src/domain/people/death'
import { hazard } from '../src/domain/people/mortality'
import { describeNature, inheritNature } from '../src/domain/people/nature'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => meadow }
const town = (over: Partial<Settlement> = {}): Settlement => ({ id: 1, name: 'Ключи', x: 500, z: 500, people: 40, food: 2000, wood: 20, houses: Array.from({ length: 10 }, (_, i) => ({ x: 500 + i * 12, z: 520, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const years = (folk: Folk, village: Settlement, count: number) => {
  const deaths: Death[] = []
  for (let t = 0; t < count * 240; t += 1) {
    deaths.push(...folk.advance(1, land, [village], [], false).died)
    folk.move(1, land)
  }
  return deaths
}

describe('a human life', () => {
  it('is most fragile at birth and in old age', () => {
    expect(hazard(0)).toBeGreaterThan(hazard(10) * 10)
    expect(hazard(75)).toBeGreaterThan(hazard(30) * 5)
    const survival = Array.from({ length: 5 }, (_, age) => Math.exp(-hazard(age))).reduce((left, chance) => left * chance, 1)
    expect(1 - survival).toBeGreaterThan(0.12)
    expect(1 - survival).toBeLessThan(0.4)
  })

  it('passes one year with each season, so generations can be watched', () => {
    const folk = new Folk(createRandom(1))
    const village = town()
    folk.advance(1, land, [village], [], false)
    const person = folk.residents().find(candidate => candidate.age > 16 && candidate.age < 40)!
    const before = person.age
    years(folk, village, 2)
    expect(folk.residents().find(candidate => candidate.id === person.id)?.age ?? before + 2).toBeCloseTo(before + 2, 0)
  })

  it('ends for different reasons, and sooner in hunger', () => {
    const toll = (food: number) => {
      let total = 0
      const causes = new Set<string>()
      for (const seed of [1, 2, 3]) {
        const folk = new Folk(createRandom(seed))
        const deaths = years(folk, town({ food }), 25)
        total += deaths.length
        deaths.forEach(death => causes.add(death.cause))
      }
      return { total, causes }
    }
    const fed = toll(2000)
    expect(fed.causes.size).toBeGreaterThanOrEqual(3)
    expect(toll(10).total).toBeGreaterThan(fed.total * 1.2)
  }, 60_000)

  it('gives everyone a nature that children take after', () => {
    const random = createRandom(4)
    const parent = { bold: 0.9, social: 0.9, curious: 0.9, diligent: 0.9 }
    const child = Array.from({ length: 50 }, () => inheritNature(parent, parent, random))
    expect(child.reduce((sum, nature) => sum + nature.bold, 0) / child.length).toBeGreaterThan(0.75)
    expect(describeNature(parent)).toContain('смелый')
    const folk = new Folk(createRandom(5))
    folk.advance(1, land, [town()], [], false)
    expect(folk.residents().every(person => person.nature !== undefined)).toBe(true)
  })

  it('grieves for a lost spouse', () => {
    const folk = new Folk(createRandom(2))
    const village = town()
    for (let t = 0; t < 20; t++) {
      folk.advance(1, land, [village], [], false)
    }
    const widow = folk.residents().find(person => person.spouse !== undefined)!
    folk.kill(widow.spouse!)
    village.people -= 1
    folk.advance(1, land, [village], [], false)
    expect(folk.residents().find(person => person.id === widow.id)!.grief).toBeGreaterThan(0)
  })
})
