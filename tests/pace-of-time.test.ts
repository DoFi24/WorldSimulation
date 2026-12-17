import { describe, expect, it } from 'vitest'
import { Life } from '../src/domain/life/Life'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { dateOf, flowOf, isChronicle, LISTED_PACES, PACES } from '../src/domain/time/pace'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (season: number): Land => ({ plotMeters: 1024, season, sample: x => (x < 420 ? { ...meadow, water: 1.2, grass: 0 } : meadow) })
const season = (second: number) => Math.floor((second % YEAR_SECONDS) / (YEAR_SECONDS / 4))

describe('the ladder of time', () => {
  it('names how much world passes in one real second', () => {
    expect(PACES.map(pace => pace.id)).toEqual(['hour', 'day', 'week', 'month', 'year'])
    expect(LISTED_PACES.map(pace => pace.id)).toEqual(['hour', 'day', 'week', 'month'])
    expect(flowOf('hour') * 24 * 365).toBeCloseTo(YEAR_SECONDS)
    expect(flowOf('day') * 365).toBeCloseTo(YEAR_SECONDS)
    expect(flowOf('year')).toBeCloseTo(YEAR_SECONDS)
    expect(PACES.filter(pace => isChronicle(pace.id)).map(pace => pace.id)).toEqual(['week', 'month', 'year'])
  })

  it('tells the date in months and days', () => {
    expect(dateOf(0)).toEqual({ year: 1, month: 'март', day: 1, hour: 0 })
    expect(dateOf(YEAR_SECONDS / 2).month).toBe('август')
    expect(dateOf(YEAR_SECONDS * 3 + 1).year).toBe(4)
  })
})

describe('chronicle mode', () => {
  const run = (seed: number, coarse: number | null, years: number) => {
    const life = new Life(createRandom(seed))
    const step = coarse ?? 1
    for (let second = 0; second < years * YEAR_SECONDS; second += step) {
      if (coarse === null) {
        life.advance(1, land(season(second)))
        life.move(1, land(season(second)))
      } else {
        life.chronicle(step, land(season(second)))
      }
    }
    return life
  }

  it('grows villages much as the detailed world does', () => {
    const people = (coarse: number | null) => [1, 2, 3].reduce((sum, seed) => sum + run(seed, coarse, 6).people.population(), 0)
    const detailed = people(null)
    const brief = people(12)
    expect(brief).toBeGreaterThan(detailed * 0.55)
    expect(brief).toBeLessThan(detailed * 1.8)
  }, 120_000)

  it('keeps learning, records the dead and leaves animals where they were', () => {
    const life = run(4, null, 1)
    const before = life.animals().map(animal => `${animal.id}:${animal.x}`).join()
    for (let second = YEAR_SECONDS; second < YEAR_SECONDS * 20; second += 12) {
      life.chronicle(12, land(season(second)))
    }
    expect(life.animals().map(animal => `${animal.id}:${animal.x}`).join()).toBe(before)
    const towns = life.people.settlements()
    expect(Math.max(...towns.map(town => town.knowledge!.known.length))).toBeGreaterThan(6)
    expect(towns.reduce((sum, town) => sum + (town.deaths?.['старость'] ?? 0), 0)).toBeGreaterThan(5)
  }, 60_000)

  it('gives back older people and grown children when the pace slows', () => {
    const life = run(2, null, 2)
    const folk = life.folk as Folk
    const child = folk.residents().find(person => person.job === 'child')
    const adults = folk.residents().filter(person => person.age > 20).map(person => person.id)
    folk.elapse(40)
    const left = folk.residents()
    expect(left.filter(person => adults.includes(person.id)).length).toBeLessThan(adults.length * 0.6)
    expect(left.every(person => person.job !== 'child' || person.age < 14)).toBe(true)
    if (child) {
      expect(left.find(person => person.id === child.id)?.age ?? 99).toBeGreaterThan(30)
    }
  }, 60_000)

  it('is cheap enough to pass a year in a second', () => {
    const life = run(1, 12, 12)
    const started = performance.now()
    for (let second = 0; second < YEAR_SECONDS * 5; second += 12) {
      life.chronicle(12, land(season(second)))
    }
    expect(performance.now() - started).toBeLessThan(2500)
  }, 60_000)
})
