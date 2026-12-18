import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { customFor } from '../src/domain/civilization/customs'

const town = (over: Partial<Settlement> = {}): Settlement => ({ knowledge: { known: [], trials: {} }, id: 1, name: 'Ключи', x: 0, z: 0, people: 30, food: 100, wood: 5, houses: [0, 1, 2, 3].map(i => ({ x: i, z: 0, heading: 0, grand: false, built: 1 })), fields: [{ x: 5, z: 5 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })

describe('customs', () => {
  it('a river village marks the thaw with a water festival, a forest one does not', () => {
    const titles = (terrain: Settlement['terrain']) => [0, 0.99].map(pick => customFor(town({ terrain }), 3, 0, pick)?.title)
    expect(titles('river')).toContain('Праздник воды')
    expect(titles('forest')).not.toContain('Праздник воды')
  })

  it('a forest village keeps a woodland feast in late autumn', () => {
    expect(customFor(town({ terrain: 'forest' }), 2, 3, 0)?.title).toBe('Лесной праздник')
  })

  it('there is no custom for a season change without one', () => {
    expect(customFor(town(), 1, 2, 0)?.title).toBe('Праздник первого снопа')
    expect(customFor(town({ fields: [] }), 1, 2, 0)).toBeNull()
  })

  it('shepherds drive out the herds in spring only when they keep any', () => {
    expect(customFor(town(), 0, 1, 0)).toBeNull()
    expect(customFor(town({ knowledge: { known: ['herding'], trials: {} } }), 0, 1, 0)?.title).toBe('Выгон стад')
  })
})
