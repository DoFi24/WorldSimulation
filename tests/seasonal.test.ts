import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (season: number): Land => ({ plotMeters: 1024, season, sample: () => meadow })
const skilled = { known: ['garden', 'fields', 'herding', 'mill'] as const, trials: {} }
const town = (): Settlement => ({ knowledge: { known: [...skilled.known], trials: {} }, id: 1, name: 'Ключи', x: 500, z: 500, people: 24, food: 400, wood: 5, houses: [0, 1, 2, 3].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [{ x: 540, z: 540, crop: 1 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [] })

const season = (index: number, seconds: number) => {
  const folk = new Folk(createRandom(3))
  const towns = [town()]
  const reports = []
  const ground = land(index)
  for (let t = 0; t < seconds; t += 0.25) {
    reports.push(folk.advance(0.25, ground, towns, [], false))
    folk.move(0.25, ground)
  }
  return reports
}

describe('seasonal work', () => {
  it('summer villagers cut hay and other seasons do not', () => {
    const summer = season(1, 240).flatMap(report => report.hay)
    expect(summer.length).toBeGreaterThan(0)
    expect(season(0, 240).flatMap(report => report.hay)).toHaveLength(0)
  })

  it('at harvest more than the farmers go to the ripe fields', () => {
    const folk = new Folk(createRandom(3))
    const towns = [town()]
    const ground = land(2)
    const reaped = new Set<number>()
    for (let t = 0; t < 400; t += 0.25) {
      folk.advance(0.25, ground, towns, [], false).reaped.forEach(cut => reaped.add(cut.person))
      folk.move(0.25, ground)
    }
    const trades = new Set([...reaped].map(id => folk.residents().find(person => person.id === id)?.job))
    expect(trades.has('farmer')).toBe(true)
    expect(trades.size).toBeGreaterThan(1)
  })
})

describe('tools', () => {
  it('work wears the tools and a smith mends them', () => {
    const folk = new Folk(createRandom(3))
    const smithy = { ...town(), knowledge: { known: ['garden', 'fields', 'metal'] as never[], trials: {} } }
    const ground = land(0)
    const reports = []
    for (let t = 0; t < 400; t += 0.25) {
      reports.push(folk.advance(0.25, ground, [smithy], [], false))
      folk.move(0.25, ground)
    }
    expect(reports.flatMap(report => report.worn).length).toBeGreaterThan(0)
    expect(reports.flatMap(report => report.mended).length).toBeGreaterThan(0)
  })
})
