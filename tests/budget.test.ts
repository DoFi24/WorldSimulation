import { describe, expect, it } from 'vitest'
import { BROAD_PIXEL, DETAIL_PIXEL, metersPerPixel, shadowStride, shadowTier } from '../src/infrastructure/render/budget'

describe('shadow budget', () => {
  it('measures how much ground one screen pixel covers', () => {
    expect(metersPerPixel(1000, 60, 1000)).toBeCloseTo(1.155, 2)
    expect(metersPerPixel(2000, 60, 1000)).toBeCloseTo(2.309, 2)
  })
  it('keeps detailed shadows only while small things are wider than a pixel', () => {
    expect(shadowTier(DETAIL_PIXEL * 0.5, 'distant')).toBe('detailed')
    expect(shadowTier((DETAIL_PIXEL + BROAD_PIXEL) / 2, 'detailed')).toBe('broad')
    expect(shadowTier(BROAD_PIXEL * 1.5, 'broad')).toBe('distant')
  })
  it('does not flicker around a threshold', () => {
    expect(shadowTier(DETAIL_PIXEL * 1.1, 'detailed')).toBe('detailed')
    expect(shadowTier(DETAIL_PIXEL * 1.1, 'broad')).toBe('broad')
  })
  it('refreshes the shadow map less often when it cannot be seen', () => {
    expect(shadowStride('detailed')).toBeLessThan(shadowStride('broad'))
    expect(shadowStride('broad')).toBeLessThan(shadowStride('distant'))
  })
})
