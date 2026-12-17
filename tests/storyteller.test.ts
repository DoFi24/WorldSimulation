import { describe, expect, it } from 'vitest'
import { EVENTS_OF_FATE } from '../src/domain/storyteller/catalogue'
import type { Pulse, TownPulse } from '../src/domain/storyteller/pulse'
import { Storyteller, TEMPERAMENTS, type StoryRecord, type StoryWorld, type Temperament } from '../src/domain/storyteller/Storyteller'
import { createStream } from '../src/domain/random/RngHub'

const village = (over: Partial<TownPulse> = {}): TownPulse => ({ id: 0, name: 'Ключи', x: 500, z: 500, people: 60, stores: 12, hunger: 0, crowding: 0.2, sickness: 0, fields: 12, houses: 14, friends: [], foes: [], neighbours: [1], ...over })
const pulse = (year: number, season: number, towns: TownPulse[] = [village(), village({ id: 1, name: 'Броды', x: 700, neighbours: [0] })]): Pulse => ({ year, season, towns, wolves: 4 })
const deeds: string[] = []
const world: StoryWorld = {
  disaster: id => void deeds.push(id),
  weather: kind => void deeds.push(kind),
  tie: () => void deeds.push('tie'),
  outbreak: () => void deeds.push('outbreak'),
  insight: () => true,
  newcomers: () => void deeds.push('newcomers'),
  split: () => true,
  blight: () => void deeds.push('blight'),
  windfall: () => void deeds.push('windfall'),
  release: () => void deeds.push('release'),
}
const tell = (seed: number, temperament: Temperament, years: number, state: Pulse | ((year: number, season: number) => Pulse) = pulse) => {
  const teller = new Storyteller(createStream(seed))
  teller.choose(temperament)
  const records: StoryRecord[] = []
  for (let second = 0; second < years * 960; second += 4) {
    const year = Math.floor(second / 960) + 1
    const season = Math.floor((second % 960) / 240)
    const record = teller.advance(4, typeof state === 'function' ? state(year, season) : state, world, 1)
    if (record) {
      records.push(record)
    }
  }
  return { records, teller }
}

describe('storyteller', () => {
  it('has a broad catalogue and explains every turn of fate with something it saw', () => {
    expect(EVENTS_OF_FATE.length).toBeGreaterThanOrEqual(13)
    const { records } = tell(1, 'balanced', 60)
    expect(records.length).toBeGreaterThan(20)
    expect(records.every(record => record.because.length > 10 && record.headline.length > 5)).toBe(true)
    expect(new Set(records.map(record => record.event)).size).toBeGreaterThanOrEqual(8)
  })

  it('writes a different fate for each seed and the same fate for the same one', () => {
    const chain = (seed: number) => tell(seed, 'balanced', 30).records.slice(0, 10).map(record => record.event).join()
    expect(chain(1)).toBe(chain(1))
    expect(chain(1)).not.toBe(chain(2))
    expect(chain(2)).not.toBe(chain(3))
  })

  it('is harsher when its temper is harsh', () => {
    const harm = (temperament: Temperament) => [1, 2, 3, 4].reduce((sum, seed) => sum + tell(seed, temperament, 40).records.filter(record => record.valence < 0).length, 0)
    expect(harm('harsh')).toBeGreaterThan(harm('calm') * 1.5)
    expect(TEMPERAMENTS).toHaveLength(5)
  })

  it('only does what the world allows', () => {
    const { records } = tell(5, 'harsh', 40, year => pulse(year, 1, [village({ fields: 0, people: 12, crowding: 0, neighbours: [] })]))
    const events = records.map(record => record.event)
    for (const impossible of ['blight', 'feud', 'alliance', 'schism', 'epidemic', 'bounty']) {
      expect(events).not.toContain(impossible)
    }
  })

  it('links consequences into sagas', () => {
    const sagas = [1, 2, 3, 4, 5, 6].flatMap(seed => tell(seed, 'harsh', 60, year => pulse(year, year % 4, [village({ hunger: 0.6 }), village({ id: 1, name: 'Броды', x: 700, hunger: 0.6, neighbours: [0] })])).records).filter(record => record.saga)
    expect(sagas.length).toBeGreaterThan(0)
  })

  it('goes on after saving exactly as it would have', () => {
    const first = tell(9, 'capricious', 10).teller
    const saved = first.snapshot()
    const copy = new Storyteller(createStream(123))
    copy.restore(saved)
    const next = (teller: Storyteller) => Array.from({ length: 2000 }, (_, i) => teller.advance(4, pulse(11 + Math.floor(i / 240), Math.floor(i / 60) % 4), world, 1)?.event).filter(Boolean)
    expect(next(copy)).toEqual(next(first))
  })
})
