import { describe, expect, it } from 'vitest'
import { pose } from '../src/infrastructure/render/pose'

const still = { stride: 3, speed: 0, time: 1, seed: 0 }

describe('pose', () => {
  it('keeps the legs straight while standing', () => {
    expect(pose('walk', still).legs).toEqual([0, 0, 0, 0])
    expect(pose('walk', still).lift).toBe(0)
  })
  it('swings diagonal legs together and the others opposite', () => {
    const [frontLeft, frontRight, backLeft, backRight] = pose('walk', { ...still, stride: 0.9, speed: 5 }).legs
    expect(frontLeft).toBeCloseTo(backRight)
    expect(frontRight).toBeCloseTo(backLeft)
    expect(frontLeft).toBeCloseTo(-frontRight)
    expect(Math.abs(frontLeft)).toBeGreaterThan(0.1)
  })
  it('hops with both pairs of legs', () => {
    const hop = pose('hop', { ...still, stride: 1.2, speed: 4 })
    expect(hop.lift).toBeGreaterThan(0)
    expect(hop.legs[0]).toBeCloseTo(hop.legs[1])
    expect(hop.legs[2]).toBeCloseTo(hop.legs[3])
  })
  it('flaps wings in the air even at a slow speed', () => {
    const a = pose('fly', { ...still, time: 0.1 }).wing
    const b = pose('fly', { ...still, time: 0.25 }).wing
    expect(a).not.toBeCloseTo(b)
  })
  it('waves a fish tail', () => {
    const a = pose('swim', { ...still, stride: 0.3, speed: 4 }).tail
    const b = pose('swim', { ...still, stride: 1, speed: 4 }).tail
    expect(a).not.toBeCloseTo(b)
  })
})
