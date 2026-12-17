import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { yardOf } from '../src/domain/civilization/layout'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'
import { deedOf } from '../src/infrastructure/render/deed'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.3, snow: 0, temperature: 15 }
const land = (over: Partial<Land> = {}, spot: Partial<LandSample> = {}): Land => ({ plotMeters: 1024, sample: () => ({ ...meadow, ...spot }), ...over })
const town = (): Settlement => ({ id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 200, wood: 20, houses: [0, 1, 2, 3].map(i => ({ x: 540 + i * 12, z: 530, heading: 0, grand: false, built: i === 3 ? 0.1 : 1 })), fields: [{ x: 600, z: 600 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [] })
const run = (folk: Folk, ground: Land, towns: Settlement[], seconds: number, visit: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += 0.25) {
    folk.advance(0.25, ground, towns, [], false)
    folk.move(0.25, ground)
    visit()
  }
}
const ready = () => {
  const folk = new Folk(createRandom(1))
  const towns = [town()]
  run(folk, land(), towns, 1)
  return { folk, towns }
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('building by hand', () => {
  it('takes timber from the woodpile to the unfinished house before hammering', () => {
    const { folk, towns } = ready()
    let fetched = false
    let delivered = false
    run(folk, land(), towns, 80, () => {
      const builder = folk.residents().find(person => person.job === 'builder')!
      fetched ||= builder.carrying === 'timber' && near(builder, yardOf(towns[0])) < 8
      delivered ||= fetched && builder.state === 'work' && near(builder, towns[0].houses[3]) < 10
    })
    expect([fetched, delivered]).toEqual([true, true])
  })
})

describe('bad weather', () => {
  it.each([
    ['rain', land({ rain: 1 })],
    ['hard frost', land({}, { temperature: -20 })],
  ])('sends people under a roof in %s', (_, ground) => {
    const { folk, towns } = ready()
    run(folk, ground, towns, 60)
    const hidden = folk.residents().filter(person => person.job !== 'guard' && person.state === 'shelter')
    expect(hidden.length).toBeGreaterThan(folk.residents().length * 0.6)
  })
})

describe('deedOf', () => {
  const worker = (job: string, state = 'work', aboard: unknown = null) => ({ job, state, aboard }) as never
  it('names the motion that fits the job and the season', () => {
    expect(deedOf(worker('lumberjack'), 1)).toBe('chop')
    expect(deedOf(worker('builder'), 1)).toBe('hammer')
    expect(deedOf(worker('farmer'), 0)).toBe('hoe')
    expect(deedOf(worker('farmer'), 2)).toBe('reap')
    expect(deedOf(worker('fisher', 'work', { x: 0, z: 0 }), 1)).toBe('angle')
    expect(deedOf(worker('farmer', 'walk'), 1)).toBeNull()
  })
})
