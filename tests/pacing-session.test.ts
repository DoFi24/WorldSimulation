import { describe, expect, it } from 'vitest'
import { WorldSession } from '../src/application/WorldSession'
import { OCTOBER_FIRST } from '../src/domain/time/Calendar'
import { flowOf } from '../src/domain/time/pace'
import { TOOLS } from '../src/domain/tools/tools'
import { presetById } from '../src/domain/world/presets'
import { generateWorld } from '../src/domain/world/generateWorld'
import type { GridSpec } from '../src/domain/world/GridSpec'
import type { LandSummary, SimulationEngine } from '../src/application/ports/SimulationEngine'

const grid: GridSpec = { size: 128, cellMeters: 8 }

const meadows = (): LandSummary => {
  const data = new Float32Array(4 * 4 * 16)
  for (let cell = 0; cell < 16; cell++) {
    const wet = cell % 4 === 0
    data.set([20, wet ? 2 : 0, 0, 0, wet ? 0 : 0.8, wet ? 0 : 0.3, 0, 15], cell * 16)
  }
  return { size: 4, data }
}

class FakeEngine implements SimulationEngine {
  cells = new Float32Array(0)
  load(cells: Float32Array) {
    this.cells = cells.slice()
  }
  step() {}
  async snapshot() {
    return this.cells.slice()
  }
  checkpoint() {
    return { cells: this.cells, release: () => {} }
  }
  restore() {}
  async summary() {
    return meadows()
  }
}
const generator = { generate: async (presetId: string, seed: number) => generateWorld(grid, presetById(presetId), seed) }
const brush = { tool: TOOLS[0], radius: 10, strength: 1 }
const open = async () => {
  const session = new WorldSession(new FakeEngine(), generator, grid)
  await session.create('valley', 1)
  await session.observe(0.3)
  return session
}
const watch = async (session: WorldSession, seconds: number) => {
  for (let frame = 0; frame < seconds * 20; frame++) {
    session.tick(0.05, brush)
    if (frame % 5 === 4) {
      await session.observe(0.25)
    }
  }
}

describe('passing time', () => {
  it('runs an hour a second when watching and a year a second when skimming', async () => {
    const session = await open()
    await watch(session, 24)
    expect(session.elapsed() - OCTOBER_FIRST).toBeCloseTo(flowOf('hour') * 24, 1)
    session.setSpeed(flowOf('year'))
    const before = session.elapsed()
    await watch(session, 5)
    expect(session.elapsed() - before).toBeGreaterThan(flowOf('year') * 4.5)
  }, 120_000)

  it('skips a chosen number of years, returns to the former pace and tells what happened', async () => {
    const session = await open()
    session.skip(3)
    await watch(session, 6)
    expect(session.skipping()).toBe(false)
    expect(session.currentSpeed()).toBe(flowOf('hour'))
    expect(session.calendar().year).toBe(4)
    expect(session.chronicle.entries().some(entry => entry.text.startsWith('Прошло 3'))).toBe(true)
  }, 120_000)

  it('slows down by itself when something important happens', async () => {
    const session = await open()
    session.setVigil(true)
    session.setSpeed(flowOf('year'))
    await watch(session, 30)
    expect(session.currentSpeed()).toBe(flowOf('day'))
    expect(session.takeAlert()?.text.length).toBeGreaterThan(5)
    expect(session.takeAlert()).toBeNull()
  }, 120_000)
})
