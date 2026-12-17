import { describe, expect, it } from 'vitest'
import { EventSystem } from '../src/domain/events/EventSystem'
import { StampMode, type Stamp } from '../src/domain/sim/Stamp'
import { createRandom } from '../src/domain/world/noise'

const PLOT = 1024

const storm = (power: number) => {
  const events = new EventSystem(createRandom(1), PLOT)
  events.trigger('blizzard', { x: 150, z: 900 }, power)
  const stamps: Stamp[] = []
  for (let t = 0; t < 400; t++) {
    stamps.push(...events.advance(0.05).stamps)
  }
  return stamps
}
const weight = (stamp: Stamp, x: number, z: number) => Math.max(0, 1 - (Math.hypot(x - stamp.x, z - stamp.z) / stamp.radius) ** 2) ** 2

describe('a blizzard', () => {
  it('covers the whole land evenly instead of drawing rings round a village', () => {
    const stamps = storm(1).filter(stamp => stamp.mode === StampMode.snow || stamp.mode === StampMode.freeze)
    expect(stamps.length).toBeGreaterThan(0)
    const corners = [[0, 0], [PLOT, 0], [0, PLOT], [PLOT, PLOT], [150, 900], [PLOT / 2, PLOT / 2]]
    for (const stamp of stamps) {
      const weights = corners.map(([x, z]) => weight(stamp, x, z))
      expect(Math.min(...weights)).toBeGreaterThan(Math.max(...weights) * 0.75)
    }
  })

  it('brings a frost the grass can live through', () => {
    const chill = storm(1).filter(stamp => stamp.mode === StampMode.freeze).reduce((sum, stamp) => sum + stamp.amount, 0)
    expect(chill / 16).toBeGreaterThan(1)
    expect(chill / 16).toBeLessThan(5)
  })

  it('leaves a cover of snow, not drifts that bury houses', () => {
    for (const power of [0.3, 1]) {
      const depth = storm(power).filter(stamp => stamp.mode === StampMode.snow).reduce((sum, stamp) => sum + stamp.amount * weight(stamp, 150, 900), 0)
      expect(depth).toBeGreaterThan(0.1)
      expect(depth).toBeLessThan(0.8)
    }
  })
})
