import { describe, expect, it } from 'vitest'
import type { ChronicleEntry } from '../src/domain/chronicle/Chronicle'
import { yearScale } from '../src/domain/chronicle/yearScale'

const entry = (id: number, year: number, topic: ChronicleEntry['topic'], season = 'Весна'): ChronicleEntry => ({ id, year, season, topic, text: `запись ${id}`, point: { x: id, z: id } })

describe('the scale of years', () => {
  it('starts at the first year and leaves room ahead while the world is young', () => {
    const scale = yearScale([], 3, null)
    expect([scale.from, scale.to]).toEqual([1, 21])
    expect(scale.ticks).toEqual([1, 5, 10, 15, 20])
    expect(scale.now).toBeCloseTo(0.1)
  })

  it('keeps the last forty years of an old world', () => {
    const scale = yearScale([], 90, null)
    expect([scale.from, scale.to]).toEqual([50, 90])
    expect(scale.now).toBe(1)
  })

  it('reaches to the goal of a skip and shows how far it has gone', () => {
    const scale = yearScale([], 20, { from: 10, to: 60 })
    expect(scale.to).toBe(60)
    expect(scale.journey).toEqual({ start: expect.closeTo((10 - scale.from) / (scale.to - scale.from)), done: 10, total: 50 })
  })

  it('marks troubles and achievements where they happened, one mark of a kind a year', () => {
    const scale = yearScale([entry(1, 4, 'quake'), entry(2, 4, 'disease'), entry(3, 4, 'founded'), entry(4, 8, 'world'), entry(5, 6, 'technology', 'Осень')], 11, null)
    expect(scale.marks.map(mark => [mark.kind, mark.year, mark.count])).toEqual([['good', 4, 1], ['trouble', 4, 2], ['good', 6, 1]])
    expect(scale.marks[2].at).toBeCloseTo((6.5 - 1) / 20)
    expect(scale.marks[1].point).toEqual({ x: 1, z: 1 })
  })
})
