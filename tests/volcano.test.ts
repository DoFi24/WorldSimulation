import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { EventSystem, type EventFrame } from '../src/domain/events/EventSystem'
import { Tectonics } from '../src/domain/geology/Tectonics'
import { StampMode } from '../src/domain/sim/Stamp'
import { createRandom } from '../src/domain/world/noise'

const erupt = (power = 0.8) => {
  const events = new EventSystem(createRandom(1), 1024)
  events.trigger('eruption', { x: 500, z: 500 }, power)
  const frames: EventFrame[] = []
  for (let second = 0; second < 30; second += 0.5) {
    frames.push(events.advance(0.5))
  }
  return { stamps: frames.flatMap(frame => frame.stamps), impacts: frames.flatMap(frame => frame.impacts) }
}

describe('a volcano', () => {
  it('erupts only where there is a vent', () => {
    const quiet = new Tectonics(createRandom(2), 1024)
    quiet.reset([])
    const fiery = new Tectonics(createRandom(2), 1024)
    fiery.reset([{ x: 300, z: 700 }])
    const eruptions = (tectonics: Tectonics) => Array.from({ length: 4000 }, () => tectonics.advance(1, 1, 1).events).flat().filter(event => event.id === 'eruption')
    expect(eruptions(quiet)).toHaveLength(0)
    const seen = eruptions(fiery)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every(event => event.point.x === 300 && event.point.z === 700)).toBe(true)
  })

  it('learns of vents set by hand and forgets the plugged ones', () => {
    const tectonics = new Tectonics(createRandom(3), 1024)
    tectonics.reset([])
    tectonics.addVent({ x: 200, z: 200 })
    tectonics.addVent({ x: 205, z: 200 })
    tectonics.addVent({ x: 800, z: 800 })
    expect(tectonics.vents()).toHaveLength(2)
    expect(tectonics.nearestVent({ x: 700, z: 700 })).toEqual({ x: 800, z: 800 })
    tectonics.removeVents({ x: 800, z: 800 }, 30)
    expect(tectonics.vents()).toEqual([{ x: 200, z: 200 }])
  })

  it('pours lava gently enough to run off instead of heaping into a spike', () => {
    const { stamps } = erupt()
    const lava = stamps.filter(stamp => stamp.mode === StampMode.lava).reduce((sum, stamp) => sum + stamp.amount, 0)
    expect(lava).toBeGreaterThan(5)
    expect(lava).toBeLessThan(30)
    expect(stamps.some(stamp => stamp.mode === StampMode.uplift && stamp.amount > 4)).toBe(false)
  })

  it('covers the country around with ash that reaches far beyond the lava', () => {
    const ash = erupt().stamps.filter(stamp => stamp.mode === StampMode.ash)
    expect(Math.max(...ash.map(stamp => Math.hypot(stamp.x - 500, stamp.z - 500)))).toBeGreaterThan(220)
    expect(ash.length).toBeGreaterThan(60)
    expect(erupt().impacts.some(impact => impact.kind === 'ash' && impact.radius > 250)).toBe(true)
  })

  it('smothers the fields under ash and leaves them richer', () => {
    const village: Settlement = { id: 0, name: 'Ключи', x: 500, z: 500, people: 20, food: 400, wood: 20, houses: [{ x: 500, z: 540, heading: 0, grand: false, built: 1 }], fields: [{ x: 560, z: 500, crop: 0.8, soil: 0.3 }, { x: 1000, z: 500, crop: 0.8, soil: 0.3 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, log: [] }
    const people = new Civilization(createRandom(1))
    people.restore({ towns: [village], created: 1 })
    people.impact({ kind: 'ash', x: 500, z: 500, radius: 300, force: 1.6 })
    const [near, far] = people.settlements()[0].fields
    expect(near.crop).toBe(0)
    expect(near.soil).toBeGreaterThan(0.8)
    expect(far.crop).toBe(0.8)
  })
})
