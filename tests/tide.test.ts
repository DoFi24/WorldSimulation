import { describe, expect, it } from 'vitest'
import { DAY_SECONDS, tide } from '../src/domain/time/Calendar'

describe('приливы', () => {
  it('уровень колеблется в пределах метра и меняет знак', () => {
    const samples = Array.from({ length: 400 }, (_, i) => tide(i * 0.5))
    expect(Math.max(...samples)).toBeGreaterThan(0.2)
    expect(Math.min(...samples)).toBeLessThan(-0.2)
    expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(0.35)
  })

  it('два прилива в лунные сутки', () => {
    const period = DAY_SECONDS * 0.517
    expect(Math.abs(tide(period / 4) - tide(period / 4 + period))).toBeLessThan(0.05)
  })
})
