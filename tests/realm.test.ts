import { describe, expect, it } from 'vitest'
import { paintRealm, stateColor, statesOf } from '../src/domain/civilization/realm'
import type { Settlement } from '../src/domain/civilization/Civilization'

const town = (id: number, x: number, z: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x, z, people: 60, food: 600, wood: 10, houses: [{ x, z, heading: 0, grand: false, built: 1 }], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const SIZE = 128
const PLOT = 1024
const cellOf = (x: number, z: number) => (Math.floor((z * SIZE) / PLOT) * SIZE + Math.floor((x * SIZE) / PLOT)) * 4
const base = { roads: [], fields: [], relics: [], plot: PLOT, size: SIZE, layer: 'none' as const }

describe('realm map', () => {
  it('friends and daughters share one state, strangers do not', () => {
    const towns = [town(1, 200, 200), town(2, 400, 200, { ties: { 1: 0.8 } }), town(3, 800, 800), town(4, 700, 100, { parent: 3 })]
    const states = statesOf(towns)
    expect(states.get(1)).toBe(states.get(2))
    expect(states.get(3)).toBe(states.get(4))
    expect(states.get(1)).not.toBe(states.get(3))
    expect(stateColor(1)).not.toEqual(stateColor(2))
  })

  it('tints land around a village and draws a border where states meet empty land', () => {
    const sheets = paintRealm({ ...base, towns: [town(1, 500, 500)] })
    expect(sheets.tint[cellOf(500, 500) + 3]).toBeGreaterThan(200)
    expect(sheets.tint[cellOf(20, 20) + 3]).toBe(0)
    let borders = 0
    for (let at = 3; at < sheets.marks.length; at += 4) {
      borders += sheets.marks[at] > 0 ? 1 : 0
    }
    expect(borders).toBeGreaterThan(20)
  })

  it('a march of war paints a red line between the towns', () => {
    const sheets = paintRealm({ ...base, towns: [town(1, 200, 500, { raid: { target: 2, until: 1e9 } }), town(2, 800, 500)] })
    expect(sheets.marks[cellOf(500, 500) + 1]).toBeGreaterThan(200)
  })

  it('roads, fields, lights and ruins land in their own channels', () => {
    const sheets = paintRealm({
      ...base,
      towns: [town(1, 200, 200)],
      roads: [{ from: { x: 200, z: 200 }, to: { x: 700, z: 200 }, path: [{ x: 200, z: 200 }, { x: 700, z: 200 }] }] as never,
      fields: [{ x: 300, z: 400 }],
      relics: [{ x: 600, z: 700, heading: 0, grand: false, built: 1, age: 900 }] as never,
    })
    expect(sheets.marks[cellOf(450, 200)]).toBeGreaterThan(100)
    expect(sheets.marks[cellOf(300, 400) + 2]).toBeGreaterThan(150)
    expect(sheets.extra[cellOf(200, 200)]).toBeGreaterThan(100)
    expect(sheets.extra[cellOf(600, 700) + 1]).toBeGreaterThan(100)
  })

  it('a heat layer lights up the troubled village only', () => {
    const towns = [town(1, 200, 200, { plague: { left: 5, total: 10 } }), town(2, 800, 800)]
    const sheets = paintRealm({ ...base, towns, layer: 'disease' })
    expect(sheets.extra[cellOf(200, 200) + 3]).toBeGreaterThan(200)
    expect(sheets.extra[cellOf(800, 800) + 3]).toBe(0)
  })

  it('leaves scars only around villages that burned or starve', () => {
    const towns = [town(1, 200, 200, { burnt: 1 }), town(2, 800, 800, { hungry: true }), town(3, 200, 800)]
    const sheets = paintRealm({ ...base, towns })
    expect(sheets.scars[cellOf(200, 200)]).toBeGreaterThan(100)
    expect(sheets.scars[cellOf(800, 800) + 2]).toBeGreaterThan(100)
    expect(sheets.scars[cellOf(200, 800)]).toBe(0)
    expect(sheets.scars[cellOf(200, 800) + 2]).toBe(0)
  })
})
