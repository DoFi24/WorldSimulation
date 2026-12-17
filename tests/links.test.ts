import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { linksOf } from '../src/domain/civilization/links'
import { bond } from '../src/domain/civilization/relations'

const town = (id: number, x: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x, z: 500, people: 50, food: 900, wood: 10, houses: [], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], ...over })

describe('the ties between villages', () => {
  it('are drawn only between neighbours that have something between them', () => {
    const [a, b, c, d] = [town(0, 100), town(1, 300), town(2, 500), town(3, 2000)]
    bond(a, b, 0.8)
    bond(b, c, -0.8)
    bond(a, d, 0.8)
    expect(linksOf([a, b, c, d]).map(link => [link.from.id, link.to.id, link.kind])).toEqual([[0, 1, 'friend'], [1, 2, 'foe']])
  })

  it('show where a caravan is carrying goods', () => {
    const seller = town(0, 100)
    const buyer = town(1, 300, { parent: 0, shipment: { cargo: 'salt', until: 500 } })
    expect(linksOf([seller, buyer]).map(link => [link.kind, link.cargo])).toEqual([['trade', 'salt']])
  })
})
