import { describe, expect, it } from 'vitest'
import { WorldSession } from '../src/application/WorldSession'
import { Yearbook } from '../src/domain/history/Yearbook'
import { flowOf } from '../src/domain/time/pace'
import { TOOLS } from '../src/domain/tools/tools'
import { generateWorld } from '../src/domain/world/generateWorld'
import type { GridSpec } from '../src/domain/world/GridSpec'
import { presetById } from '../src/domain/world/presets'
import type { SimulationEngine } from '../src/application/ports/SimulationEngine'

describe('a book of years', () => {
  it('keeps one line for each year', () => {
    const book = new Yearbook()
    book.record({ year: 1, people: 8, towns: 1, houses: 2 })
    book.record({ year: 2, people: 12, towns: 1, houses: 3 })
    book.record({ year: 2, people: 14, towns: 2, houses: 4 })
    expect(book.years()).toEqual([{ year: 1, people: 8, towns: 1, houses: 2 }, { year: 2, people: 14, towns: 2, houses: 4 }])
  })

  it('forgets the oldest lines when it grows too long', () => {
    const book = new Yearbook(5)
    for (let year = 1; year <= 9; year++) {
      book.record({ year, people: year, towns: 1, houses: 1 })
    }
    expect(book.years().map(line => line.year)).toEqual([5, 6, 7, 8, 9])
  })

  it('can be written down and read back', () => {
    const book = new Yearbook()
    book.record({ year: 3, people: 30, towns: 2, houses: 9 })
    const copy = new Yearbook()
    copy.restore(book.snapshot())
    expect(copy.years()).toEqual(book.years())
  })
})

const grid: GridSpec = { size: 128, cellMeters: 8 }
const engine = { load() {}, step() {}, async snapshot() { return new Float32Array(0) }, checkpoint: () => ({ release() {} }), restore() {}, async summary() { return { size: 4, data: new Float32Array(4 * 4 * 16) } } } as unknown as SimulationEngine
const generator = { generate: async (presetId: string, seed: number) => generateWorld(grid, presetById(presetId), seed) }

describe('the session', () => {
  it('writes a line for every year that passes, even at the fastest pace', async () => {
    const session = new WorldSession(engine, generator, grid)
    await session.create('valley', 1)
    await session.observe(0.3)
    session.skip(4)
    for (let frame = 0; frame < 400 && session.skipping(); frame++) {
      session.tick(0.05, { tool: TOOLS[0], radius: 10, strength: 1 })
      if (frame % 5 === 4) {
        await session.observe(0.25)
      }
    }
    expect(session.yearbook.years().map(line => line.year)).toEqual([1, 2, 3, 4, 5].slice(0, session.yearbook.years().length))
    expect(session.yearbook.years().length).toBeGreaterThanOrEqual(4)
    expect(session.currentSpeed()).toBe(flowOf('hour'))
  }, 120_000)
})
