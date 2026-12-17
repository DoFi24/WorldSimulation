import { describe, expect, it } from 'vitest'
import { houseStyle, stageOf } from '../src/infrastructure/render/houseStyle'

const house = (x: number, over: Partial<{ grand: boolean; built: number }> = {}) => ({ x, z: x * 1.7, grand: false, built: 1, ...over })
const many = Array.from({ length: 60 }, (_, i) => house(300 + i * 13.3))

describe('houseStyle', () => {
  it('keeps the same look for the same house', () => {
    expect(houseStyle(house(412), 1)).toBe(houseStyle(house(412), 1))
  })
  it('mixes several looks in one village', () => {
    expect(new Set(many.map(item => houseStyle(item, 1))).size).toBeGreaterThanOrEqual(3)
  })
  it('builds only simple houses in a hamlet', () => {
    expect(many.every(item => ['izba', 'hut', 'barn'].includes(houseStyle(item, 0)))).toBe(true)
  })
  it('gives rich households a tall house', () => {
    expect(many.every(item => ['terem'].includes(houseStyle({ ...item, grand: true }, 2)))).toBe(true)
  })
})

describe('stageOf', () => {
  it('goes from a frame through bare walls to a finished house', () => {
    expect([0, 0.2, 0.5, 0.9, 1].map(stageOf)).toEqual(['frame', 'frame', 'walls', 'done', 'done'])
  })
})
