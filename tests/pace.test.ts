import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { SPECIES } from '../src/domain/life/species'
import { calendarInfo, DAY_SECONDS, YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'
import { school } from './skilled'

const meadow: LandSample = { height: 24, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const fertile: Land = { plotMeters: 1024, sample: x => (x < 420 ? { ...meadow, height: 18, water: 4, grass: 0 } : meadow) }

describe('pace of the world', () => {
  it('gives a season several days', () => {
    expect(YEAR_SECONDS / 4 / DAY_SECONDS).toBeGreaterThanOrEqual(2)
  })
  it('lets a village grow over years, not days', () => {
    const people = new Civilization(createRandom(4))
    for (let t = 0; t < YEAR_SECONDS; t++) {
      people.advance(1, fertile)
      school(people)
    }
    const first = people.population()
    expect(first).toBeGreaterThan(12)
    expect(first).toBeLessThan(120)
  })
  it('does not even triple a village in a year', () => {
    const people = new Civilization(createRandom(4))
    for (let t = 0; t < YEAR_SECONDS * 2; t++) {
      people.advance(1, fertile)
      school(people)
    }
    const before = people.population()
    for (let t = 0; t < YEAR_SECONDS; t++) {
      people.advance(1, fertile)
      school(people)
    }
    expect(people.population()).toBeLessThan(before * 2.8)
  })
  it('gets through ordinary years without going hungry', () => {
    for (const seed of [1, 4, 9]) {
      const people = new Civilization(createRandom(seed))
      let peak = 0
      let worst = 1
      for (let t = 0; t < YEAR_SECONDS * 5; t++) {
        people.advance(1, fertile)
        school(people)
        peak = Math.max(peak, people.population())
        if (t > YEAR_SECONDS) {
          worst = Math.min(worst, people.population() / peak)
        }
      }
      expect(worst, `seed ${seed}`).toBeGreaterThanOrEqual(0.75)
    }
  }, 60_000)
  it('lets animals live longer than a year', () => {
    for (const kind of ['rabbit', 'deer', 'wolf', 'sheep'] as const) {
      expect(SPECIES[kind].lifespan, kind).toBeGreaterThan(YEAR_SECONDS)
    }
  })
})

describe('winter', () => {
  it('is cold enough for snow and ice in a mild valley', () => {
    const winter = calendarInfo({ elapsed: YEAR_SECONDS * 0.875 }).temperatureShift
    const summer = calendarInfo({ elapsed: YEAR_SECONDS * 0.375 }).temperatureShift
    expect(14 + winter).toBeLessThan(-2)
    expect(14 + summer).toBeLessThan(25)
  })
})
