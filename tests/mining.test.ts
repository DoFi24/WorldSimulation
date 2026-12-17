import { describe, expect, it } from 'vitest'
import { Civilization, MINE_CUT, MINE_DEPTH, type Settlement } from '../src/domain/civilization/Civilization'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import type { Land, LandSample } from '../src/domain/life/Land'
import { createRandom } from '../src/domain/world/noise'

const hill: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0, snow: 0, temperature: 15 }
const slope: Land = { plotMeters: 1024, season: 2, sample: (x, z) => ({ ...hill, height: 20 + x * 0.4 + Math.sin(z / 20) * 6 }) }
const town = (id: number, x: number, houses = 12, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Дол${id}`, x, z: 500, people: houses * 6, food: 900, wood: 20, houses: Array.from({ length: houses }, (_, i) => ({ x: x + (i % 4) * 12, z: 520 + Math.floor(i / 4) * 12, heading: 0, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: YEAR_SECONDS * 3, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [], trials: {} }, ...over })

describe('mines', () => {
  const dig = (years: number) => {
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [town(0, 500, 20, { knowledge: { known: ['metal', 'stone', 'woodwork'], trials: {} } })], created: 1 })
    let strokes = 0
    for (let t = 0; t < YEAR_SECONDS * years; t++) {
      strokes += people.advance(1, slope).mined.length
    }
    return strokes
  }

  it('dig in the first years', () => {
    expect(dig(1)).toBeGreaterThan(20)
  })

  it('stop at a depth the miners could really reach', () => {
    expect(dig(15) * MINE_CUT).toBeLessThanOrEqual(MINE_DEPTH + 0.5)
  }, 60_000)
})
