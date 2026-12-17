import { describe, expect, it } from 'vitest'
import { Tectonics } from '../src/domain/geology/Tectonics'
import { StampMode } from '../src/domain/sim/Stamp'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

function heights(years: number): { highest: number; deepest: number } {
  const tectonics = new Tectonics(createRandom(4), 1024)
  tectonics.reset([])
  const step = 16
  const side = 1024 / step
  const ground = new Float64Array(side * side)
  for (let second = 0; second < years * YEAR_SECONDS; second++) {
    for (const stamp of tectonics.advance(1, 1, 0).stamps) {
      const sign = stamp.mode === StampMode.uplift ? 1 : -1
      for (let i = 0; i < ground.length; i++) {
        const t = Math.hypot((i % side) * step - stamp.x, Math.floor(i / side) * step - stamp.z) / stamp.radius
        if (t < 1) {
          ground[i] += sign * stamp.amount * (1 - t * t) ** 2
        }
      }
    }
  }
  return { highest: Math.max(...ground), deepest: Math.min(...ground) }
}

describe('pace of the earth', () => {
  it('barely raises land within a year, so houses and plains survive', () => {
    const { highest, deepest } = heights(1)
    expect(highest).toBeLessThan(0.6)
    expect(deepest).toBeGreaterThan(-0.4)
  })

  it('still builds relief over decades', () => {
    expect(heights(20).highest).toBeGreaterThan(1)
  }, 60_000)
})
