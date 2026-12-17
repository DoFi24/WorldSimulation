import { describe, expect, it } from 'vitest'
import { QualityGovernor } from '../src/application/QualityGovernor'

const run = (governor: QualityGovernor, frame: number, seconds: number) => {
  for (let t = 0; t < seconds; t += frame) {
    governor.observe(frame)
  }
}

describe('QualityGovernor', () => {
  it('lowers quality when frames are slow and stops at the floor', () => {
    const governor = new QualityGovernor()
    const start = governor.current().pixels
    run(governor, 1 / 30, 3)
    expect(governor.current().pixels).toBeLessThan(start)
    run(governor, 1 / 20, 40)
    const floor = governor.current().pixels
    run(governor, 1 / 20, 10)
    expect(governor.current().pixels).toBe(floor)
  })
  it('raises quality only after a long calm stretch', () => {
    const governor = new QualityGovernor()
    const start = governor.current().pixels
    run(governor, 1 / 60, 4)
    expect(governor.current().pixels).toBe(start)
    run(governor, 1 / 60, 8)
    expect(governor.current().pixels).toBeGreaterThan(start)
  })
})
