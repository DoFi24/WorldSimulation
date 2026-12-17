import { describe, expect, it } from 'vitest'
import { thinningRadius } from '../src/infrastructure/render/thinning'

describe('tree thinning', () => {
  it('leaves trees at full size when switched off', () => {
    expect(thinningRadius(false, 40)).toBe(0)
    expect(thinningRadius(false, 150)).toBe(0)
  })

  it('shrinks trees around the focus of a close camera when switched on', () => {
    expect(thinningRadius(true, 100)).toBe(30)
    expect(thinningRadius(true, 20)).toBe(14)
  })

  it('does not shrink trees seen from afar', () => {
    expect(thinningRadius(true, 200)).toBe(0)
  })
})
