import { describe, expect, it } from 'vitest'
import { Civilization, type Settlement } from '../src/domain/civilization/Civilization'
import { DISCOVERIES, type DiscoveryId } from '../src/domain/knowledge/discoveries'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.9, trees: 0.3, snow: 0, temperature: 15 }
const land = (season: number, waterFrom = 260): Land => ({ plotMeters: 1024, season, sample: x => (x < waterFrom ? { ...meadow, water: 2, grass: 0 } : meadow) })
const town = (known: DiscoveryId[], over: Partial<Settlement> = {}): Settlement => ({ id: 0, name: 'Ключи', x: 400, z: 512, people: 20, food: 400, wood: 60, houses: [0, 1, 2, 3, 4].map(i => ({ x: 410 + i * 14, z: 540, heading: 0, grand: false, built: 1 })), fields: [{ x: 600, z: 600 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 1, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: true, palisade: false, axis: 0, log: [], knowledge: { known: [...known], trials: {} }, ...over })
const society = (...towns: Settlement[]) => {
  const people = new Civilization(createRandom(1))
  people.restore({ towns, created: towns.length })
  return people
}

describe('further progress', () => {
  it('reaches well beyond metal', () => {
    const ids = DISCOVERIES.map(item => item.id)
    for (const id of ['calendar', 'watermill', 'brick', 'paving', 'walls', 'aqueduct', 'healer', 'baths', 'writing', 'school', 'market']) {
      expect(ids).toContain(id)
    }
  })

  it('wins a richer harvest with each craft of the field', () => {
    const harvest = (known: DiscoveryId[]) => {
      const people = society(town(known, { food: 0, houses: [], fields: [{ x: 600, z: 600, crop: 1, soil: 1 }] }))
      return people.reap(0, { x: 600, z: 600 })
    }
    expect(harvest(['fields', 'calendar'])).toBeGreaterThan(harvest(['fields']) * 1.05)
    expect(harvest(['fields', 'calendar', 'plough', 'watermill'])).toBeGreaterThan(harvest(['fields']) * 1.4)
  })

  it('cannot fill the barns from plain fields alone', () => {
    const [village] = (() => {
      const people = society(town(['fields']))
      const before = people.settlements()[0]
      return [before]
    })()
    const people = society({ ...village, fields: [{ x: 600, z: 600, crop: 1, soil: 1 }] })
    let gathered = 0
    for (let i = 0; i < 5; i++) {
      gathered += people.reap(0, { x: 600, z: 600 })
    }
    expect(gathered).toBeLessThan(2.5 * 19 * 2.5)
    expect(gathered).toBeGreaterThan(2.5 * 19)
  })

  it('brings water to a dry city by aqueduct', () => {
    const grown = (known: DiscoveryId[]) => {
      const people = society(town(known, { people: 60, houses: Array.from({ length: 12 }, (_, i) => ({ x: 410 + (i % 6) * 14, z: 540 + Math.floor(i / 6) * 14, heading: 0, grand: false, built: 1 })) }))
      for (let t = 0; t < 5000; t++) {
        const [village] = people.settlements()
        village.wood = 200
        village.food = Math.max(village.food, village.people * 25)
        village.knowledge!.known = [...known]
        people.advance(1, land(1, 40))
      }
      return people.settlements()[0].houses.length
    }
    const skills: DiscoveryId[] = ['fields', 'irrigation', 'stone', 'well', 'records', 'metal', 'plough']
    expect(grown([...skills, 'aqueduct'])).toBeGreaterThan(grown(skills) * 1.08)
  }, 120_000)

  it('learns faster with writing and schools', () => {
    const waited = (known: DiscoveryId[]) => {
      let total = 0
      for (let seed = 0; seed < 4; seed++) {
        const people = new Civilization(createRandom(seed))
        people.restore({ towns: [town(known, { food: 0 })], created: 1 })
        let t = 0
        while (!people.settlements()[0].knowledge!.known.includes('garden') && t < 5000) {
          people.settlements()[0].food = 0
          people.settlements()[0].people = 20
          people.advance(1, land(1, 340))
          t++
        }
        total += t
      }
      return total
    }
    expect(waited(['writing', 'school'])).toBeLessThan(waited([]) * 0.75)
  }, 60_000)

  it('celebrates a good harvest when autumn ends', () => {
    const feast = (food: number) => {
      const people = society(town(['fields'], { food }))
      people.advance(1, land(2))
      const news = people.advance(1, land(3)).news.map(item => item.text)
      return { news, village: people.settlements()[0] }
    }
    expect(feast(900).news.some(text => text.includes('праздник урожая'))).toBe(true)
    expect(feast(900).village.feast).toBeGreaterThan(100)
    expect(feast(10).news.some(text => text.includes('праздник'))).toBe(false)
  })

  it('names the one who thought of something new', () => {
    const people = society(town([], { food: 0, thinker: 'Марфа Соколова' }))
    const news: string[] = []
    for (let t = 0; t < 3000 && news.length === 0; t++) {
      people.settlements()[0].thinker = 'Марфа Соколова'
      news.push(...people.advance(1, land(1, 340)).news.filter(item => item.topic === 'technology').map(item => item.text))
    }
    expect(news[0]).toContain('Марфа Соколова')
  })
})

describe('family life', () => {
  const settle = (seconds: number, village = town([], { people: 24 })) => {
    const folk = new Folk(createRandom(3))
    for (let t = 0; t < seconds; t += 0.5) {
      folk.advance(0.5, land(1), [village], [], false)
      folk.move(0.5, land(1))
    }
    return { folk, village }
  }

  it('marries grown people into pairs who share a house', () => {
    const residents = settle(200).folk.residents()
    const married = residents.filter(person => person.spouse !== undefined)
    expect(married.length).toBeGreaterThan(4)
    for (const person of married) {
      const other = residents.find(candidate => candidate.id === person.spouse)!
      expect(other.spouse).toBe(person.id)
      expect(other.house).toBe(person.house)
    }
  })

  it('dances around the square on a feast day', () => {
    const { folk, village } = settle(120, town([], { people: 16, feast: 600 }))
    const dancers = folk.residents().filter(person => person.state === 'dance')
    expect(dancers.length).toBeGreaterThan(6)
    expect(village.feast).toBe(600)
  })
})
