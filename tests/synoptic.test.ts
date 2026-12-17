import { describe, expect, it } from 'vitest'
import { Synoptic, describeMass, describeWind, massAt, pressureAt, rotationAt, windAt } from '../src/domain/climate/Synoptic'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'
import { createRandom } from '../src/domain/world/noise'

const phases = () => Synoptic.from(createRandom(7))
const PLOT = 1024
const frameAt = (synoptic: Synoptic, time: number, shift = 0, wind = 1) => synoptic.frame(time, shift, wind, PLOT)

describe('the weather of the great air', () => {
  it('is the same every time for the same world and the same moment', () => {
    expect(frameAt(phases(), 500)).toEqual(frameAt(phases(), 500))
    expect(frameAt(phases(), 500)).not.toEqual(frameAt(Synoptic.from(createRandom(8)), 500))
  })

  it('brings warm and cold air in turn', () => {
    const synoptic = phases()
    const signs = new Set<number>()
    for (let time = 0; time < YEAR_SECONDS * 0.6; time += 4) {
      signs.add(Math.sign(massAt(frameAt(synoptic, time), PLOT / 2, PLOT / 2)))
    }
    expect(signs.has(1)).toBe(true)
    expect(signs.has(-1)).toBe(true)
  })

  it('carries the fronts along with the wind', () => {
    const synoptic = phases()
    const first = frameAt(synoptic, 100)
    const later = frameAt(synoptic, 110)
    const across = (frame: ReturnType<typeof frameAt>) => {
      const along = Array.from({ length: 400 }, (_, i) => ({ x: -1500 + i * 15, z: PLOT / 2 }))
      return along.filter((point, i) => i > 0 && Math.sign(massAt(frame, point.x, point.z)) !== Math.sign(massAt(frame, along[i - 1].x, along[i - 1].z))).map(point => point.x)
    }
    const before = across(first)
    const after = across(later)
    expect(before.length).toBeGreaterThan(0)
    expect(after).not.toEqual(before)
  })

  it('is warmer and damper in the warm air than in the cold', () => {
    const frame = frameAt(phases(), 0)
    expect(frame.front.warm.shift).toBeGreaterThan(frame.front.cold.shift + 4)
    expect(frame.front.warm.humidity).toBeGreaterThan(frame.front.cold.humidity * 1.5)
  })

  it('whirls the wind round a low, counter clockwise and inwards', () => {
    const frame = { ...frameAt(phases(), 0), lows: [{ x: 500, z: 500, radius: 400, strength: 1.2 }] }
    const east = windAt(frame, 900, 500)
    const north = windAt(frame, 500, 100)
    const calm = windAt({ ...frame, lows: [] }, 900, 500)
    expect(east.z - calm.z).toBeLessThan(-0.5)
    expect(north.x - calm.x).toBeLessThan(-0.5)
    expect((east.x - calm.x) < 0).toBe(true)
    expect(windAt(frame, 500, 500)).toEqual(windAt({ ...frame, lows: [] }, 500, 500))
  })

  it('puts the pressure lowest in the heart of a low', () => {
    const frame = { ...frameAt(phases(), 0), lows: [{ x: 500, z: 500, radius: 400, strength: 1.2 }] }
    expect(pressureAt(frame, 500, 500)).toBeLessThan(pressureAt(frame, 1000, 1000) - 5)
    expect(rotationAt(frame, 500 + 320, 500)).toBeGreaterThan(rotationAt(frame, 1000, 1000))
  })

  it('deepens its lows in winter and lets them fill in summer', () => {
    const synoptic = phases()
    const deepest = (shift: number) => Math.max(...Array.from({ length: 200 }, (_, i) => Math.max(0, ...frameAt(synoptic, i * 20, shift).lows.map(low => low.strength))))
    expect(deepest(-18)).toBeGreaterThan(deepest(8) * 1.4)
  })

  it('has damp years and dry years', () => {
    const synoptic = phases()
    const wet = Array.from({ length: 80 }, (_, i) => frameAt(synoptic, i * YEAR_SECONDS * 0.5).wetness)
    expect(Math.max(...wet)).toBeGreaterThan(Math.min(...wet) + 0.4)
  })
})

describe('the words for the air', () => {
  it('names where the wind blows from and how hard', () => {
    expect(describeWind({ x: 1.2, z: 0 })).toBe('свежий, с запада')
    expect(describeWind({ x: 0, z: 0.5 })).toBe('слабый, с севера')
    expect(describeWind({ x: -2, z: -2 })).toBe('сильный, с юго-востока')
    expect(describeWind({ x: 0.1, z: 0 })).toBe('штиль')
  })

  it('tells warm air from cold', () => {
    expect(describeMass(0.8)).toBe('тёплый и влажный')
    expect(describeMass(-0.8)).toBe('холодный и сухой')
    expect(describeMass(0)).toBe('на границе фронта')
  })
})
