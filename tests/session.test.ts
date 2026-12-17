import { describe, expect, it } from 'vitest'
import { WorldSession } from '../src/application/WorldSession'
import type { LandSummary, SimulationEngine } from '../src/application/ports/SimulationEngine'
import type { Stamp } from '../src/domain/sim/Stamp'
import type { StepParams } from '../src/domain/sim/StepParams'
import { flowOf } from '../src/domain/time/pace'
import { TOOLS } from '../src/domain/tools/tools'
import { generateWorld } from '../src/domain/world/generateWorld'
import { presetById } from '../src/domain/world/presets'

const grid = { size: 64, cellMeters: 2 }

class FakeEngine implements SimulationEngine {
  cells = new Float32Array(0)
  stamps: Stamp[] = []
  steps: StepParams[] = []
  load(cells: Float32Array) {
    this.cells = cells.slice()
  }
  step(params: StepParams, stamps: Stamp[]) {
    this.steps.push(params)
    this.stamps.push(...stamps)
    if (stamps.length > 0) {
      this.cells[0] += 1
    }
  }
  async snapshot() {
    return this.cells.slice()
  }
  checkpoint() {
    const cells = this.cells.slice()
    return { cells, release: () => {} }
  }
  restore(checkpoint: unknown) {
    this.cells = (checkpoint as { cells: Float32Array }).cells.slice()
  }
  async summary(): Promise<LandSummary> {
    return { size: 4, data: new Float32Array(4 * 4 * 16) }
  }
}

const generator = { generate: async (presetId: string, seed: number) => generateWorld(grid, presetById(presetId), seed) }
const make = (engine = new FakeEngine()) => new WorldSession(engine, generator, grid)

const brush = { tool: TOOLS[0], radius: 10, strength: 1 }

describe('WorldSession', () => {
  it('does not advance time while paused but still applies the brush', async () => {
    const engine = new FakeEngine()
    const session = make(engine)
    await session.create('valley', 1)
    session.setSpeed(0)
    session.beginStroke({ x: 20, z: 20 })
    session.tick(0.1, brush)
    expect(session.calendar().year).toBe(1)
    expect(engine.stamps).toHaveLength(1)
    expect(engine.steps.at(-1)?.seconds).toBe(0)
  })
  it('tells the engine how much calendar time each step covers', async () => {
    const engine = new FakeEngine()
    const session = make(engine)
    await session.create('valley', 1)
    session.setSpeed(flowOf('hour'))
    session.tick(0.05, brush)
    expect(engine.steps.at(-1)?.calendar).toBeCloseTo(0.05 * flowOf('hour'), 6)
    session.setSpeed(flowOf('day'))
    session.tick(0.05, brush)
    expect(engine.steps.at(-1)?.calendar).toBeCloseTo(0.05 * flowOf('day'), 6)
    session.setSpeed(0)
    session.tick(0.05, brush)
    expect(engine.steps.at(-1)?.calendar).toBe(0)
  })
  it('undoes a stroke', async () => {
    const engine = new FakeEngine()
    const session = make(engine)
    await session.create('valley', 1)
    const before = engine.cells.slice()
    session.beginStroke({ x: 20, z: 20 })
    session.tick(0.1, brush)
    session.endStroke()
    expect(engine.cells).not.toEqual(before)
    expect(session.undo()).toBe(true)
    expect(engine.cells).toEqual(before)
    expect(session.undo()).toBe(false)
  })
  it('stores history and rewinds to it', async () => {
    const engine = new FakeEngine()
    const session = make(engine)
    await session.create('valley', 1)
    session.capture()
    engine.cells[0] += 50
    session.capture()
    expect(session.history()).toHaveLength(2)
    const first = (session.history()[0].checkpoint as unknown as { cells: Float32Array }).cells[0]
    session.rewind(0)
    expect(engine.cells[0]).toBe(first)
    expect(session.history()).toHaveLength(1)
  })
  it('brings back settlements and animals on rewind', async () => {
    const session = make()
    await session.create('valley', 1)
    session.life.ecosystem.restore({ herd: [{ id: 1, kind: 'deer', x: 10, z: 10, heading: 0, energy: 1, age: 1, sick: false }], born: 0, next: 2 })
    session.capture()
    session.life.clear()
    session.rewind(0)
    expect(session.life.animals()).toHaveLength(1)
  })
})

describe('calm by default', () => {
  it('keeps catastrophes rare enough for a long year', () => {
    expect(make().settings().disasterFrequency).toBeLessThanOrEqual(0.08)
    expect(make().settings().disasterFrequency).toBeGreaterThan(0)
  })
})
