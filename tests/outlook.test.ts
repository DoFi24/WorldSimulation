import { describe, expect, it } from 'vitest'
import type { ChronicleEntry } from '../src/domain/chronicle/Chronicle'
import { majorEntries, nextSight } from '../src/domain/chronicle/weight'
import type { Settlement } from '../src/domain/civilization/Civilization'
import { outlookOf } from '../src/domain/civilization/outlook'
import type { DiscoveryId } from '../src/domain/knowledge/discoveries'

const town = (id: number, over: Partial<Settlement> = {}): Settlement => ({ id, name: `Д${id}`, x: 500, z: 500, people: 100, food: 3000, wood: 50, houses: [], fields: [], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [] as DiscoveryId[], trials: {} }, ...over })
const calm = { towns: [], harvest: 1, deposits: [] }

describe('a village in a few words', () => {
  it('says how it feeds itself', () => {
    expect(outlookOf(town(0), calm).lives).toBe('Кормятся: собирательство и охота')
    expect(outlookOf(town(0, { fields: [{ x: 1, z: 1 }], boats: [{ x: 1, z: 1 }], knowledge: { known: ['herding'], trials: {} } }), calm).lives).toBe('Кормятся: поля, рыба, скот')
  })

  it('has nothing to complain of in a good time', () => {
    expect(outlookOf(town(0), calm).troubles).toEqual([])
  })

  it('names the worst three troubles, hunger first', () => {
    const foe = town(1, { name: 'Яр' })
    const hard = town(0, { hungry: true, food: 0, chill: 5, woodland: 0.1, ties: { 1: -1 } })
    const { troubles } = outlookOf(hard, { towns: [hard, foe], harvest: 0.25, deposits: [] })
    expect(troubles).toHaveLength(3)
    expect(troubles[0]).toBe('Голодают после неурожая')
    expect(troubles[1]).toBe('Враждуют с «Яр»')
  })

  it('says when the water has come up to the houses', () => {
    expect(outlookOf(town(0, { wet: 0.4 }), calm).troubles).toEqual(['Половодье: вода подошла к домам'])
    expect(outlookOf(town(0, { wet: 0.05 }), calm).troubles).toEqual([])
  })

  it('says when the mine is under water', () => {
    expect(outlookOf(town(0, { drowned: true }), calm).troubles).toEqual(['Рудник затоплен водой'])
  })

  it('says when a sickness is abroad and whether the roads are shut', () => {
    const ill = { left: 0.1, total: 0.2 }
    expect(outlookOf(town(0, { plague: ill }), calm).troubles).toEqual(['Болезнь в деревне'])
    expect(outlookOf(town(0, { plague: ill, knowledge: { known: ['healer'], trials: {} } }), calm).troubles).toEqual(['Болезнь: дороги закрыты'])
  })

  it('tells what the ground denies it', () => {
    const smiths = town(0, { supply: [], knowledge: { known: ['metal'], trials: {} } })
    expect(outlookOf(smiths, { ...calm, deposits: [{ kind: 'ore', x: 0, z: 0, stock: 10, reserve: 10 }] }).troubles).toContain('Нет руды: металл не даёт города роста')
  })

})

const entry = (id: number, year: number, topic: ChronicleEntry['topic'], text: string, because?: string): ChronicleEntry => ({ id, year, season: 'Весна', topic, text, because })

describe('the chronicle without the small talk', () => {
  it('keeps the great events and drops the everyday ones', () => {
    const list = [
      entry(6, 3, 'technology', 'Дол: сплели первую сеть'),
      entry(5, 3, 'growth', 'Дол разрастается: теперь это деревня'),
      entry(4, 3, 'growth', '«Дол» и «Яр» наладили обоз: везут соль'),
      entry(3, 2, 'hunger', 'Голод: Дол не может прокормить себя'),
      entry(2, 2, 'blight', 'Саранча на полях «Дол»', 'поля сплошняком'),
      entry(1, 1, 'founded', 'Люди основали поселение «Дол» у воды'),
    ]
    expect(majorEntries(list).map(item => item.id)).toEqual([4, 3, 2, 1])
  })

  it('does not repeat the same news year after year', () => {
    const list = [entry(3, 9, 'flood', 'Паводок'), entry(2, 4, 'flood', 'Паводок'), entry(1, 3, 'flood', 'Паводок')]
    expect(majorEntries(list).map(item => item.id)).toEqual([3, 1])
  })
})

describe('where the camera goes in the cinema', () => {
  const at = (id: number, topic: ChronicleEntry['topic'], text: string, x: number): ChronicleEntry => ({ ...entry(id, 5, topic, text), point: { x, z: 0 } })

  it('picks the newest great event with a place, ignoring the small ones', () => {
    const list = [at(5, 'technology', 'Дол: сплели сеть', 50), at(4, 'conflict', 'Война за соль', 40), at(3, 'growth', 'Дол разрастается', 30), at(2, 'hunger', 'Голод', 20)]
    expect(nextSight(list, 2)).toEqual({ point: { x: 40, z: 0 }, seen: 5 })
  })

  it('stays where it is when nothing great has happened since', () => {
    const list = [at(5, 'technology', 'Дол: сплели сеть', 50), at(2, 'hunger', 'Голод', 20)]
    expect(nextSight(list, 2)).toEqual({ point: null, seen: 5 })
  })
})
