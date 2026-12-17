import { describe, expect, it } from 'vitest'
import { ClimateEpochs } from '../src/domain/climate/ClimateEpochs'
import { Narrator, type Reading } from '../src/domain/chronicle/Narrator'
import { Director, type SkySample } from '../src/domain/events/Director'
import { Tectonics } from '../src/domain/geology/Tectonics'
import { createRandom } from '../src/domain/world/noise'

describe('ClimateEpochs', () => {
  it('moves through different epochs and changes smoothly', () => {
    const epochs = new ClimateEpochs(createRandom(1))
    const seen = new Set<string>()
    let previous = epochs.shift().temperature
    for (let year = 0; year < 400; year++) {
      epochs.advance(0.25)
      seen.add(epochs.title())
      expect(Math.abs(epochs.shift().temperature - previous)).toBeLessThan(2)
      previous = epochs.shift().temperature
    }
    expect(seen.size).toBeGreaterThan(2)
  })
})

describe('Tectonics', () => {
  it('lifts land with geology speed and releases stress as quakes and eruptions', () => {
    const tectonics = new Tectonics(createRandom(2), 1024)
    tectonics.reset([{ x: 500, z: 500 }])
    let stamps = 0
    const events: string[] = []
    for (let t = 0; t < 3000; t++) {
      const frame = tectonics.advance(0.5, 1, 1)
      stamps += frame.stamps.length
      events.push(...frame.events.map(event => event.id))
    }
    expect(stamps).toBeGreaterThan(0)
    expect(events).toContain('quake')
    expect(events).toContain('eruption')
  })
  it('stays still when geology and disasters are off', () => {
    const tectonics = new Tectonics(createRandom(2), 1024)
    tectonics.reset([])
    for (let t = 0; t < 2000; t++) {
      expect(tectonics.advance(0.5, 0, 0)).toEqual({ stamps: [], events: [] })
    }
  })
})

describe('Director', () => {
  const sky = (rain: number, temperature: number, grass: number): ((x: number, z: number) => SkySample) => () => ({ rain, temperature, grass, trees: grass, water: 0 })
  const count = (sample: (x: number, z: number) => SkySample) => {
    const director = new Director(createRandom(3), 1024)
    return Array.from({ length: 2000 }, () => director.advance(0.5, 1, sample)).flatMap(list => list.map(event => event.id))
  }
  it('throws lightning only from rain clouds', () => {
    expect(count(sky(0.002, 18, 0))).toContain('lightning')
    expect(count(sky(0, 18, 0))).toEqual([])
  })
  it('starts fires in hot dry vegetation', () => {
    expect(count(sky(0, 34, 0.8))).toContain('wildfire')
  })
})

describe('Narrator', () => {
  const calm: Reading = { burning: 0, water: 100000, aerosol: 0, co2: 420, rain: 0, green: 50 }
  it('reports a fire once and its end with the cause', () => {
    const narrator = new Narrator()
    expect(narrator.observe(calm)).toEqual([])
    expect(narrator.observe({ ...calm, burning: 0.01 })).toHaveLength(1)
    expect(narrator.observe({ ...calm, burning: 0.02 })).toEqual([])
    const end = narrator.observe({ ...calm, rain: 0.002 })
    expect(end.map(note => note.text)).toEqual(['Дождь потушил пожар'])
  })
  it('explains cooling under ash', () => {
    const narrator = new Narrator()
    narrator.observe(calm)
    expect(narrator.observe({ ...calm, aerosol: 0.5 })).toEqual([{ text: 'Пепел и дым закрыли небо: холодает', topic: 'ash' }])
  })
})
