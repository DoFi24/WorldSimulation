import { describe, expect, it } from 'vitest'
import { reckoning } from '../src/domain/civilization/era'
import type { Settlement } from '../src/domain/civilization/Civilization'

const town = (id: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x: id * 100, z: 100, people: 40, food: 400, wood: 10, houses: [{ x: 0, z: 0, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const entry = (id: number, year: number, topic: string) => ({ id, year, season: 'лето', text: topic, topic }) as never

describe('reckoning of an age', () => {
  it('names the era by the most advanced village and counts states and people', () => {
    const sum = reckoning([town(1), town(2, { tech: 3, parent: 1 }), town(3, { houses: [] })], [], 10)
    expect(sum.title).toBe('Эпоха металла')
    expect(sum.towns).toBe(2)
    expect(sum.people).toBe(80)
    expect(sum.states).toBe(1)
  })

  it('a hall makes it an age of cities', () => {
    expect(reckoning([town(1, { hall: true })], [], 10).title).toBe('Эпоха городов')
  })

  it('sums up only the last fifty years of the chronicle', () => {
    const entries = [entry(1, 10, 'founded'), entry(2, 90, 'founded'), entry(3, 95, 'abandoned'), entry(4, 99, 'conflict')]
    const sum = reckoning([town(1)], entries, 100)
    expect(sum.lately).toContain('основано 1')
    expect(sum.lately).toContain('опустело 1')
    expect(sum.lately).toContain('схваток 1')
  })
})
