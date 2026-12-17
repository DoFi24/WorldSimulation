import { describe, expect, it } from 'vitest'
import { Gases } from '../src/domain/climate/Gases'

const calm = { burning: 0, molten: 0, green: 0.5, eruptions: 0 }
const run = (gases: Gases, sources: typeof calm, seconds: number) => {
  for (let t = 0; t < seconds; t++) {
    gases.advance(1, sources)
  }
}

describe('Gases', () => {
  it('stays near the baseline in a quiet world', () => {
    const gases = new Gases()
    run(gases, calm, 600)
    expect(gases.state().co2).toBeCloseTo(420, 0)
    expect(gases.effects().temperature).toBeCloseTo(0, 1)
  })
  it('cools under volcanic aerosol and warms after it settles', () => {
    const gases = new Gases()
    run(gases, { ...calm, eruptions: 1 }, 40)
    expect(gases.effects().temperature).toBeLessThan(-1)
    expect(gases.effects().light).toBeLessThan(1)
    expect(gases.effects().acidity).toBeGreaterThan(0)
    run(gases, calm, 200)
    expect(gases.effects().temperature).toBeGreaterThan(0)
  })
  it('adds carbon from fire and lets forests draw it down', () => {
    const gases = new Gases()
    run(gases, { ...calm, burning: 0.05 }, 60)
    const peak = gases.state().co2
    expect(peak).toBeGreaterThan(450)
    run(gases, { ...calm, green: 0.9 }, 300)
    expect(gases.state().co2).toBeLessThan(peak)
  })
})
