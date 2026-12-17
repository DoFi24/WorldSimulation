import { describe, expect, it } from 'vitest'
import { DISCOVERIES, type DiscoveryId } from '../src/domain/knowledge/discoveries'
import { beginnings, forget, knows, study, type Mind, type Situation } from '../src/domain/knowledge/learning'
import { calm } from './situation'
import { createRandom } from '../src/domain/world/noise'

const live = (mind: Mind, situation: Partial<Situation>, seconds: number, seed = 1) => {
  const random = createRandom(seed)
  const found: DiscoveryId[] = []
  for (let t = 0; t < seconds; t++) {
    found.push(...study(mind, { ...calm, ...situation }, 1, [], random).learned)
  }
  return found
}

describe('discoveries', () => {
  it('offers a wide choice, every one reachable and explained', () => {
    expect(DISCOVERIES.length).toBeGreaterThanOrEqual(30)
    const ids = new Set(DISCOVERIES.map(item => item.id))
    expect(ids.size).toBe(DISCOVERIES.length)
    for (const item of DISCOVERIES) {
      expect(item.requires.every(id => ids.has(id))).toBe(true)
      expect(item.title.length).toBeGreaterThan(3)
      expect(item.story.length).toBeGreaterThan(10)
    }
  })

  it('comes from need: hungry people start gardening far sooner than fed ones', () => {
    const waited = (hunger: number) => {
      let total = 0
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const random = createRandom(seed)
        const mind = beginnings()
        let t = 0
        while (!mind.known.includes('garden') && t < 60000) {
          study(mind, { ...calm, people: 8, hunger, water: true }, 1, [], random)
          t++
        }
        total += t
      }
      return total
    }
    expect(waited(1)).toBeLessThan(waited(0) / 3)
  })

  it('needs the opportunity, not only the wish', () => {
    expect(live(beginnings(), { hunger: 1 }, 6000)).not.toContain('herding')
    expect(live(beginnings(), { hunger: 1, wild: new Set(['mouflon']) }, 6000)).toContain('herding')
  })

  it('builds on what is already known', () => {
    const found = live(beginnings(), { hunger: 1, water: true, wild: new Set(['horse']), neighbours: 2, crowding: 1 }, 20000)
    expect(found).toContain('riding')
    expect(found.indexOf('horses')).toBeLessThan(found.indexOf('riding'))
    expect(found.indexOf('garden')).toBeLessThan(found.indexOf('fields'))
  })

  it('does not happen at the same moment in two villages', () => {
    const moment = (seed: number) => {
      const random = createRandom(seed)
      const mind = beginnings()
      let t = 0
      while (!knows({ knowledge: mind }, 'garden') && t < 5000) {
        study(mind, { ...calm, hunger: 1, water: true }, 1, [], random)
        t++
      }
      return t
    }
    expect(new Set([1, 2, 3, 4, 5].map(moment)).size).toBeGreaterThan(2)
  })

  it('is learnt much faster from a neighbour who already knows', () => {
    const teacher = beginnings()
    teacher.known.push('garden')
    const taught = (lessons: Mind[]) => {
      const random = createRandom(3)
      const mind = beginnings()
      let t = 0
      while (!mind.known.includes('garden') && t < 20000) {
        study(mind, { ...calm, hunger: 0.3, water: true }, 1, lessons, random)
        t++
      }
      return t
    }
    expect(taught([teacher])).toBeLessThan(taught([]) / 2)
  })

  it('is forgotten when too few people remain, unless written down', () => {
    const mind = beginnings()
    mind.known.push('garden', 'fields', 'mill')
    const lost = forget(mind, 3, 10000, createRandom(1))
    expect(lost).toBe('mill')
    expect(mind.known).not.toContain('mill')
    mind.known.push('records')
    expect(forget(mind, 3, 10000, createRandom(1))).toBeNull()
  })

  it('reads old settlements from their former level', () => {
    expect(knows({ tech: 0 }, 'fields')).toBe(true)
    expect(knows({ tech: 0 }, 'irrigation')).toBe(false)
    expect(knows({ tech: 1 }, 'irrigation')).toBe(true)
    expect(knows({ tech: 2 }, 'mill')).toBe(true)
    expect(knows({ tech: 3 }, 'metal')).toBe(true)
  })
})
