import { describe, expect, it } from 'vitest'
import { ClimateEpochs } from '../src/domain/climate/ClimateEpochs'
import { fogChance, fogLevel } from '../src/domain/climate/MorningFog'
import { Gases } from '../src/domain/climate/Gases'
import { WorldSession } from '../src/application/WorldSession'
import { flowOf } from '../src/domain/time/pace'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { TOOLS } from '../src/domain/tools/tools'
import { generateWorld } from '../src/domain/world/generateWorld'
import type { GridSpec } from '../src/domain/world/GridSpec'
import { createRandom } from '../src/domain/world/noise'
import { presetById } from '../src/domain/world/presets'
import type { SimulationEngine } from '../src/application/ports/SimulationEngine'
import type { StepParams } from '../src/domain/sim/StepParams'

describe('long climates', () => {
  it('never turn the whole summer into a frost, and last for decades', () => {
    const epochs = new ClimateEpochs(createRandom(3))
    let coldest = 0
    let changes = 0
    let title = epochs.title()
    for (let year = 0; year < 400; year++) {
      epochs.advance(0.25)
      coldest = Math.min(coldest, epochs.shift().temperature)
      if (epochs.title() !== title) {
        changes++
        title = epochs.title()
      }
    }
    expect(coldest).toBeGreaterThan(-7)
    expect(changes).toBeLessThan(40)
  })

  it('are not made colder than a few degrees by smoke', () => {
    const gases = new Gases()
    gases.advance(1000, { burning: 50, molten: 0, green: 0.5, eruptions: 3 })
    expect(gases.effects().temperature).toBeGreaterThan(-5)
  })
})

describe('morning fog', () => {
  const still = { cloud: 0.1, wind: 0.4, humidity: 1 }

  it('comes before sunrise and is gone by midday', () => {
    expect(fogLevel(0.97, true)).toBeGreaterThan(0.5)
    expect(fogLevel(0.02, true)).toBe(1)
    expect(fogLevel(0.1, true)).toBeLessThan(fogLevel(0.02, true))
    expect(fogLevel(0.3, true)).toBe(0)
    expect(fogLevel(0.6, true)).toBe(0)
    expect(fogLevel(0.02, false)).toBe(0)
  })

  it('is rarer in summer than in autumn, and needs a still, clear, damp night', () => {
    expect(fogChance(1, still)).toBeLessThan(fogChance(2, still) / 2)
    expect(fogChance(2, { ...still, cloud: 0.9 })).toBeLessThan(fogChance(2, still) / 2)
    expect(fogChance(2, { ...still, wind: 2 })).toBe(0)
    expect(fogChance(2, { ...still, humidity: 0.2 })).toBeLessThan(fogChance(2, still) / 2)
    expect(fogChance(2, still)).toBeLessThan(0.9)
  })
})

describe('seasons on every scale of time', () => {
  const grid: GridSpec = { size: 128, cellMeters: 8 }
  const seen: StepParams[] = []
  const engine = { load() {}, step: (params: StepParams) => void seen.push(params), checkpoint: () => ({ release() {} }), restore() {}, async summary() { return { size: 4, data: new Float32Array(4 * 4 * 16) } } } as unknown as SimulationEngine
  const generator = { generate: async (id: string, seed: number) => generateWorld(grid, presetById(id), seed) }

  it('make the summer warmer than the winter even while the years race by', async () => {
    const session = new WorldSession(engine, generator, grid)
    await session.create('valley', 1)
    await session.observe(0.3)
    session.setSpeed(flowOf('month'))
    const byMonth: number[] = []
    for (let frame = 0; frame < 900 && byMonth.filter(value => value !== undefined).length < 12; frame++) {
      session.tick(0.05, { tool: TOOLS[0], radius: 10, strength: 1 })
      const month = Math.floor((session.elapsed() % YEAR_SECONDS) / (YEAR_SECONDS / 12))
      byMonth[month] = seen.at(-1)!.baseTemperature
    }
    const warmest = Math.max(...byMonth.filter(value => value !== undefined))
    const coldest = Math.min(...byMonth.filter(value => value !== undefined))
    expect(warmest - coldest).toBeGreaterThan(15)
  }, 60_000)

  it('bring more moisture in winter, so snow piles up for the spring melt', async () => {
    const session = new WorldSession(engine, generator, grid)
    await session.create('valley', 1)
    await session.observe(0.3)
    session.setSpeed(flowOf('month'))
    const byMonth: number[] = []
    for (let frame = 0; frame < 900 && byMonth.filter(value => value !== undefined).length < 12; frame++) {
      session.tick(0.05, { tool: TOOLS[0], radius: 10, strength: 1 })
      const month = Math.floor((session.elapsed() % YEAR_SECONDS) / (YEAR_SECONDS / 12))
      byMonth[month] = seen.at(-1)!.humidity
    }
    const known = byMonth.filter(value => value !== undefined)
    expect(Math.max(...known)).toBeGreaterThan(Math.min(...known) * 2)
  }, 60_000)
})
