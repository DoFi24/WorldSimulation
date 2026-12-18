import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { lotsOf } from '../src/domain/civilization/layout'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const flat: Land = { plotMeters: 1024, season: 1, sample: () => meadow }
const town = (id: number, x: number, known: DiscoveryId[], over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: 100, food: 9000, wood: 100, houses: lotsOf({ x, z: 500 }).slice(0, 20).map(lot => ({ ...lot, grand: false, built: 1 })), fields: [], mills: [], boats: [], mine: null, canals: [], parent: id === 0 ? null : 0, rank: 1, tech: 0, progress: 0, age: 2000, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: ['barter', ...known], trials: {} }, ...over })

const outbreak = (seed: number, known: DiscoveryId[]) => {
  const civilization = new Civilization(createRandom(seed))
  civilization.restore({ towns: [town(0, 300, known), town(1, 600, [])], created: 2 })
  civilization.outbreak(0, 0.2)
  const news: string[] = []
  for (let t = 0; t < YEAR_SECONDS * 2; t += 4) {
    civilization.settlements().forEach(item => (item.food = 9000))
    news.push(...civilization.advance(4, flat).news.map(item => item.text))
  }
  const [origin, neighbour] = civilization.settlements()
  return { origin, neighbour, news }
}

describe('a sickness that travels', () => {
  it('takes its share over a season, not in a moment', () => {
    const civilization = new Civilization(createRandom(1))
    civilization.restore({ towns: [town(0, 300, [], { parent: null })], created: 1 })
    civilization.outbreak(0, 0.2)
    expect(civilization.settlements()[0].people).toBeGreaterThan(99)
    for (let t = 0; t < YEAR_SECONDS * 2; t += 4) {
      civilization.settlements()[0].food = 9000
      civilization.advance(4, flat)
    }
    expect(civilization.settlements()[0].toll?.['болезнь'] ?? 0).toBeGreaterThan(14)
    expect(civilization.settlements()[0].toll?.['болезнь'] ?? 0).toBeLessThan(24)
  }, 60_000)

  it('goes down the trade road to the neighbour', () => {
    const { neighbour, news } = outbreak(2, [])
    expect(neighbour.plagued).toBeDefined()
    expect(news.some(text => text.includes('дошло'))).toBe(true)
  }, 60_000)

  it('is held back by those who know how to shut the roads', () => {
    const reached = (known: DiscoveryId[]) => [1, 2, 3, 4, 5, 6].filter(seed => outbreak(seed, known).neighbour.plagued !== undefined).length
    expect(reached(['healer', 'records'])).toBeLessThan(reached([]) - 1)
  }, 120_000)

  it('is talked about along the road before it arrives', () => {
    const { neighbour, news } = outbreak(2, [])
    expect(news.some(text => text.includes('слух о море'))).toBe(true)
    expect(neighbour.rumours?.some(rumour => rumour.kind === 'plague')).toBe(true)
  }, 60_000)
})
