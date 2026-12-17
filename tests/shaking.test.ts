import { describe, expect, it } from 'vitest'
import { WorldSession } from '../src/application/WorldSession'
import { flowOf, type PaceId } from '../src/domain/time/pace'
import { TOOLS } from '../src/domain/tools/tools'
import { presetById } from '../src/domain/world/presets'
import { generateWorld } from '../src/domain/world/generateWorld'
import type { GridSpec } from '../src/domain/world/GridSpec'
import type { SimulationEngine } from '../src/application/ports/SimulationEngine'

const grid: GridSpec = { size: 128, cellMeters: 8 }
const engine = { load() {}, step() {}, async snapshot() { return new Float32Array(0) }, checkpoint: () => ({ release() {} }), restore() {}, async summary() { return { size: 4, data: new Float32Array(4 * 4 * 16) } } } as unknown as SimulationEngine
const generator = { generate: async (presetId: string, seed: number) => generateWorld(grid, presetById(presetId), seed) }
const brush = { tool: TOOLS[0], radius: 10, strength: 1 }

const quakeAt = async (pace: PaceId) => {
  const session = new WorldSession(engine, generator, grid)
  await session.create('valley', 1)
  session.setSpeed(flowOf(pace))
  session.trigger('quake', { x: 500, z: 500 }, 1)
  let shaking = 0
  for (let frame = 0; frame < 10; frame++) {
    shaking = Math.max(shaking, session.tick(0.05, brush).shaking)
  }
  return { shaking, shown: session.shownEvents().some(event => event.id === 'quake') }
}

describe('an earthquake on screen', () => {
  it.each(['hour', 'day', 'week'] as PaceId[])('is shown while time runs by the %s', async pace => {
    const seen = await quakeAt(pace)
    expect(seen.shaking).toBeGreaterThan(0)
    expect(seen.shown).toBe(true)
  }, 60_000)

  it.each(['month', 'year'] as PaceId[])('is not animated while time runs by the %s', async pace => {
    expect(await quakeAt(pace)).toEqual({ shaking: 0, shown: false })
  }, 60_000)
})
