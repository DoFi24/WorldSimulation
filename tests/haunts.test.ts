import { describe, expect, it } from 'vitest'
import type { Land, LandSample } from '../src/domain/life/Land'
import { dreaded, fadeHaunts, favoured, isKnown, noteHaunt, type Haunt } from '../src/domain/people/haunts'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => meadow }
const YEAR = 1000

describe('memory of places', () => {
  it('a death makes a known, named dangerous place at once', () => {
    const haunts = noteHaunt([], { town: 1, x: 100, z: 100, source: 'хищник' }, land)!
    expect(haunts).toHaveLength(1)
    expect(haunts[0].kind).toBe('danger')
    expect(haunts[0].name).toBe('Волчья поляна')
    expect(isKnown(haunts[0])).toBe(true)
  })

  it('deaths from old age and childbirth do not mark a place', () => {
    expect(noteHaunt([], { town: 1, x: 0, z: 0, source: 'старость' }, land)).toBeNull()
    expect(noteHaunt([], { town: 1, x: 0, z: 0, source: 'роды' }, land)).toBeNull()
  })

  it('a good catch has to repeat before the place is known', () => {
    let haunts: Haunt[] = []
    for (let k = 0; k < 3; k++) {
      haunts = noteHaunt(haunts, { town: 1, x: 200 + k, z: 200, source: 'hunt' }, land)!
    }
    expect(haunts).toHaveLength(1)
    expect(isKnown(haunts[0])).toBe(false)
    for (let k = 0; k < 4; k++) {
      haunts = noteHaunt(haunts, { town: 1, x: 200, z: 201, source: 'hunt' }, land)!
    }
    expect(favoured(haunts, 'hunt', 7)).toBeDefined()
    expect(favoured(haunts, 'fish', 7)).toBeUndefined()
  })

  it('the bold ignore a dangerous place and the timid keep away', () => {
    const haunts = noteHaunt([], { town: 1, x: 100, z: 100, source: 'хищник' }, land)!
    const nature = (bold: number) => ({ bold, social: 0.5, curious: 0.5, diligent: 0.5 })
    expect(dreaded(haunts, { x: 110, z: 100 }, nature(0.2))).toBe(true)
    expect(dreaded(haunts, { x: 110, z: 100 }, nature(0.9))).toBe(false)
    expect(dreaded(haunts, { x: 300, z: 100 }, nature(0.2))).toBe(false)
  })

  it('memories fade with the years', () => {
    const haunts = noteHaunt([], { town: 1, x: 100, z: 100, source: 'холод' }, land)!
    expect(fadeHaunts(haunts, YEAR, YEAR)[0].weight).toBeLessThan(haunts[0].weight)
    expect(fadeHaunts(haunts, YEAR * 30, YEAR)).toHaveLength(0)
  })
})
