import { describe, expect, it } from 'vitest'
import { Synoptic } from '../src/domain/climate/Synoptic'
import { tornadoSite, type Cell } from '../src/domain/climate/Storms'
import { createRandom } from '../src/domain/world/noise'

const frame = { ...Synoptic.from(createRandom(5)).frame(0, 0, 1, 1024), lows: [{ x: 500, z: 500, radius: 400, strength: 1.4 }] }
const ring: Cell = { x: 500 + 320, z: 500, temperature: 24, rain: 0.004 }

describe('a tornado', () => {
  it('is born where hot, wet, thunderous air meets the spin of a low', () => {
    const site = tornadoSite(frame, [{ x: 100, z: 100, temperature: 24, rain: 0.004 }, ring])
    expect(site).not.toBeNull()
    expect(site!.x).toBeCloseTo(820, 0)
    expect(site!.power).toBeGreaterThan(0.35)
  })

  it('needs the storm: no rain, no tornado', () => {
    expect(tornadoSite(frame, [{ ...ring, rain: 0 }])).toBeNull()
  })

  it('needs the heat: no tornado out of a cold downpour', () => {
    expect(tornadoSite(frame, [{ ...ring, temperature: 4 }])).toBeNull()
  })

  it('needs the spin: no tornado far from a low', () => {
    expect(tornadoSite({ ...frame, lows: [] }, [ring])).toBeNull()
  })
})
