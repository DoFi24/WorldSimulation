import { describe, expect, it } from 'vitest'
import { advanceCalendar, calendarInfo, startCalendar, YEAR_SECONDS } from '../src/domain/time/Calendar'
import { TOOLS, toolStamp } from '../src/domain/tools/tools'
import { StampMode } from '../src/domain/sim/Stamp'
import { EventSystem, EVENTS } from '../src/domain/events/EventSystem'
import { Weather } from '../src/domain/events/Weather'
import { SnapshotRing } from '../src/domain/history/SnapshotRing'
import { Life, type LandSample } from '../src/domain/life/Life'
import { createRandom } from '../src/domain/world/noise'
import { SPECIES } from '../src/domain/life/species'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0.2, snow: 0, temperature: 15 }
const river: LandSample = { ...meadow, water: 0.6, grass: 0 }
const land = (sample: (x: number, z: number) => LandSample) => ({ plotMeters: 1024, sample })

describe('Calendar', () => {
  it('starts in spring of year one and rolls over', () => {
    const start = startCalendar()
    expect(calendarInfo(start)).toMatchObject({ year: 1, season: 'Весна' })
    expect(calendarInfo(advanceCalendar(start, YEAR_SECONDS)).year).toBe(2)
  })
  it('is warmer in summer than in winter', () => {
    const summer = calendarInfo(advanceCalendar(startCalendar(), YEAR_SECONDS * 0.375))
    const winter = calendarInfo(advanceCalendar(startCalendar(), YEAR_SECONDS * 0.875))
    expect(summer.temperatureShift).toBeGreaterThan(winter.temperatureShift)
  })
})

describe('tools', () => {
  it('scales amount with strength and time', () => {
    const raise = TOOLS.find(tool => tool.id === 'raise')!
    const stamp = toolStamp(raise, { x: 1, z: 2, radius: 10, strength: 0.5, startHeight: 5, seconds: 2, dirX: 1, dirZ: 0 })
    expect(stamp.mode).toBe(StampMode.raise)
    expect(stamp.amount).toBeCloseTo(raise.rate * 0.5 * 2)
  })
  it('has unique ids', () => {
    expect(new Set(TOOLS.map(tool => tool.id)).size).toBe(TOOLS.length)
  })
})

describe('events', () => {
  it('every event runs and finishes', () => {
    for (const event of EVENTS) {
      const system = new EventSystem(createRandom(1), 1024)
      system.trigger(event.id, { x: 500, z: 500 }, 1)
      let stamps = 0
      for (let i = 0; i < 2000 && system.active().length > 0; i++) {
        stamps += system.advance(0.1).stamps.length
      }
      expect(system.active()).toHaveLength(0)
      expect(stamps).toBeGreaterThan(0)
    }
  })
  it('random events only happen with positive frequency', () => {
    const quiet = new EventSystem(createRandom(2), 1024)
    for (let i = 0; i < 5000; i++) {
      expect(quiet.maybeSpawn(0.1, 0)).toBeNull()
    }
    const wild = new EventSystem(createRandom(2), 1024)
    const spawned = Array.from({ length: 5000 }, () => wild.maybeSpawn(0.1, 1)).filter(Boolean)
    expect(spawned.length).toBeGreaterThan(0)
  })
  it('weather keeps rain within bounds and honours a forced kind', () => {
    const weather = new Weather()
    weather.force('storm')
    for (let i = 0; i < 50; i++) {
      weather.advance(0.1)
    }
    expect(weather.state().kind).toBe('storm')
    expect(weather.state().rain).toBeGreaterThan(0)
    expect(weather.state().rain).toBeLessThanOrEqual(1)
  })
})

describe('SnapshotRing', () => {
  it('keeps the newest entries and drops the future after rewind', () => {
    const ring = new SnapshotRing<number>(3)
    for (const value of [1, 2, 3, 4]) {
      ring.push(value)
    }
    expect(ring.items()).toEqual([2, 3, 4])
    expect(ring.rewind(1)).toBe(3)
    expect(ring.items()).toEqual([2, 3])
  })
})

describe('Life', () => {
  it('founds a village on dry land near water and grows it', () => {
    const life = new Life(createRandom(4))
    for (let i = 0; i < 600; i++) {
      life.advance(0.5, land(x => (x < 500 ? river : meadow)))
    }
    expect(life.houses().length).toBeGreaterThan(0)
    expect(life.houses().every(house => house.x >= 500)).toBe(true)
    expect(life.animals().length).toBeGreaterThan(0)
  })
  it('loses houses to lava', () => {
    const life = new Life(createRandom(5))
    for (let i = 0; i < 600; i++) {
      life.advance(0.5, land(x => (x < 500 ? river : meadow)))
    }
    const report = life.advance(0.5, land(() => ({ ...meadow, lava: 2 })))
    expect(life.houses()).toHaveLength(0)
    expect(life.animals().filter(animal => SPECIES[animal.kind].gait.ground !== 'air')).toHaveLength(0)
    expect(report.destroyedHouses).toBeGreaterThan(0)
  })
})
