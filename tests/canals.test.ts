import { describe, expect, it } from 'vitest'
import { Civilization, type Canal, type Settlement } from '../src/domain/civilization/Civilization'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.25, trees: 0, snow: 0, temperature: 15 }
const town = (id: number, x: number, houses = 12, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Дол${id}`, x, z: 500, people: houses * 6, food: 900, wood: 20, houses: Array.from({ length: houses }, (_, i) => ({ x: x + (i % 4) * 12, z: 520 + Math.floor(i / 4) * 12, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: YEAR_SECONDS * 3, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [], trials: {} }, ...over })

const shore = (riseBeyond: number): Land => ({
  plotMeters: 1024,
  season: 2,
  sample: (x: number) => (x < 440 ? { ...meadow, water: 1.2, grass: 0 } : { ...meadow, height: 20 + Math.max(0, x - 440) * riseBeyond }),
})

const dig = (land: Land): Canal[] => {
  const people = new Civilization(createRandom(4))
  people.restore({ towns: [town(0, 560, 12, { knowledge: { known: ['garden', 'fields', 'irrigation'], trials: {} }, fields: [{ x: 560, z: 520, crop: 1, soil: 1 }, { x: 570, z: 540, crop: 1, soil: 1 }, { x: 550, z: 500, crop: 1, soil: 1 }] })], created: 1 })
  const canals: Canal[] = []
  for (let t = 0; t < 4000; t++) {
    canals.push(...people.advance(0.5, land).canals)
  }
  return canals
}

describe('canals', () => {
  it('run downhill from the river to the field they feed', () => {
    const canals = dig(shore(0))
    expect(canals.length).toBeGreaterThan(0)
    canals.forEach(canal => {
      const length = Math.hypot(canal.to.x - canal.from.x, canal.to.z - canal.from.z)
      expect(canal.fall).toBeGreaterThan(0.001)
      expect(canal.fall).toBeLessThan(0.03)
      expect(canal.level - canal.fall * length).toBeCloseTo(20 - 0.1, 0)
      expect(canal.level).toBeLessThan(21.2)
    })
  })

  it('are not dug to a field far above the river', () => {
    expect(dig(shore(0.08))).toHaveLength(0)
  })
})

describe('canal upkeep', () => {
  const canal: Canal = { from: { x: 400, z: 500 }, to: { x: 560, z: 500 }, level: 20.9, fall: 0.006 }
  const upkeep = (flowing: boolean, crew = 70) => {
    const land: Land = {
      plotMeters: 1024,
      season: 2,
      sample: (x: number) => (x < 440 ? { ...meadow, water: 1.2, grass: 0 } : flowing && x > 440 && x < 600 ? { ...meadow, water: 0.25 } : meadow),
    }
    const society = new Civilization(createRandom(4))
    society.restore({ towns: [town(0, 560, 12, { people: crew, food: crew > 20 ? 900 : 0, canals: [{ ...canal }] })], created: 1 })
    const dredged: Canal[] = []
    const news: string[] = []
    for (let t = 0; t < YEAR_SECONDS * 2; t++) {
      const report = society.advance(1, land)
      dredged.push(...report.canals)
      news.push(...report.news.map(item => item.text))
    }
    return { dredged, news }
  }

  it('clears a canal the silt has choked', () => {
    const { dredged, news } = upkeep(false)
    expect(dredged.length).toBeGreaterThan(0)
    expect(news.some(text => text.includes('прочистили'))).toBe(true)
  })

  it('leaves a canal that still carries water alone', () => {
    expect(upkeep(true).dredged).toHaveLength(0)
  })

  it('is neglected by a settlement too small to do the work', () => {
    expect(upkeep(false, 4).dredged).toHaveLength(0)
  })
})

