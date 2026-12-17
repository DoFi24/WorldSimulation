import { describe, expect, it } from 'vitest'
import { isPanScroll, panStep } from '../src/infrastructure/render/pan'

describe('isPanScroll', () => {
  it('moves the camera on plain scrolling', () => {
    expect(isPanScroll({ metaKey: false, ctrlKey: false })).toBe(true)
  })
  it('zooms with Command held or on a pinch', () => {
    expect(isPanScroll({ metaKey: true, ctrlKey: false })).toBe(false)
    expect(isPanScroll({ metaKey: false, ctrlKey: true })).toBe(false)
  })
})

describe('panStep', () => {
  it('moves along the screen whatever way the camera looks', () => {
    const north = panStep({ x: 0, z: 100 }, 10, 0)
    expect([north.x, north.z]).toEqual([10, expect.closeTo(0)])
    const forward = panStep({ x: 0, z: 100 }, 0, -10)
    expect([forward.x, forward.z]).toEqual([expect.closeTo(0), -10])
    const turned = panStep({ x: 100, z: 0 }, 10, 0)
    expect([turned.x, turned.z]).toEqual([expect.closeTo(0), -10])
  })
})
