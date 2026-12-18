import { describe, expect, it } from 'vitest'
import { electChief, isStale, studious, trusting, warlike } from '../src/domain/civilization/chief'
import type { Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Life } from '../src/domain/life/Life'
import { Folk, type Resident } from '../src/domain/people/Folk'
import { nextSight } from '../src/domain/chronicle/weight'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land: Land = { plotMeters: 1024, sample: () => meadow }
const town = (over: Partial<Settlement> = {}): Settlement => ({ knowledge: { known: [], trials: {} }, id: 1, name: 'Ключи', x: 500, z: 500, people: 20, food: 300, wood: 5, houses: [0, 1, 2, 3].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [{ x: 540, z: 540 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const person = (id: number, over: Partial<Resident> = {}): Resident => ({ id, town: 1, name: `Ж${id}`, age: 35, job: 'farmer', state: 'work', house: 0, hx: 0, hz: 0, tx: null, tz: null, carrying: null, quarry: null, timer: 0, ill: 0, x: 0, z: 0, heading: 0, course: 0, speed: 0, pace: 0, stride: 0, nature: { bold: 0.5, social: 0.5, curious: 0.5, diligent: 0.5 }, ...over })

describe('chiefs', () => {
  it('the sociable and bold adult is chosen, never a child or an elder', () => {
    const charming = person(1, { nature: { bold: 0.8, social: 0.95, curious: 0.5, diligent: 0.6 } })
    const field = [person(2), person(3), person(4, { age: 70, nature: { bold: 1, social: 1, curious: 1, diligent: 1 } }), person(5, { job: 'child', age: 10, nature: { bold: 1, social: 1, curious: 1, diligent: 1 } }), charming]
    expect(electChief(field)?.id).toBe(1)
  })

  it('a chief who died or aged out is replaced', () => {
    const chief = { id: 1, name: 'Ж1', since: 0, nature: { bold: 0.5, social: 0.5, curious: 0.5, diligent: 0.5 } }
    expect(isStale(chief, [person(2)])).toBe(true)
    expect(isStale(chief, [person(1), person(2)])).toBe(false)
    expect(isStale(chief, [person(1, { age: 80 })])).toBe(true)
  })

  it('character steers the village: bold fights, curious studies, sociable trusts', () => {
    const brave = town({ chief: { id: 1, name: 'Ж', since: 0, nature: { bold: 1, social: 0, curious: 1, diligent: 0.5 } } })
    const meek = town({ chief: { id: 1, name: 'Ж', since: 0, nature: { bold: 0, social: 1, curious: 0, diligent: 0.5 } } })
    expect(warlike(brave)).toBeGreaterThan(warlike(meek))
    expect(studious(brave)).toBeGreaterThan(studious(meek))
    expect(trusting(meek)).toBeGreaterThan(trusting(brave))
    expect(warlike(town())).toBe(1)
    expect(studious(town())).toBe(1)
    expect(trusting(town())).toBe(1)
  })

  it('a village with people elects a chief and the news says so', () => {
    const life = new Life(createRandom(7))
    life.people.restore({ towns: [town({ people: 20 })], created: 1 })
    const news: string[] = []
    for (let t = 0; t < 30; t++) {
      news.push(...life.advance(1, land, 1).news.map(item => item.text))
      life.folk.move(1, land)
    }
    expect(life.people.settlements()[0].chief).toBeDefined()
    expect(news.some(text => text.includes('вождём выбрали'))).toBe(true)
  })
})

describe('families', () => {
  it('relatives grieve when a person is lost', () => {
    const folk = new Folk(createRandom(3))
    const towns = [town()]
    folk.advance(1, land, towns, [], false)
    const [mother, father] = folk.residents().filter(candidate => candidate.job !== 'child')
    const child = folk.residents().find(candidate => candidate.job === 'child')!
    child.motherId = mother.id
    mother.spouse = father.id
    father.spouse = mother.id
    folk.impact({ kind: 'shock', x: child.x, z: child.z, radius: 3, force: 100 })
    expect(mother.grief ?? 0).toBeGreaterThan(0)
  })

  it('a child stays near the mother while she works', () => {
    const folk = new Folk(createRandom(3))
    const towns = [town({ knowledge: { known: ['garden', 'fields'], trials: {} } })]
    folk.advance(1, land, towns, [], false)
    const mother = folk.residents().find(candidate => candidate.job === 'farmer')!
    const child = folk.residents().find(candidate => candidate.job === 'child')!
    child.motherId = mother.id
    mother.x = 540
    mother.z = 540
    let near = 0
    for (let t = 0; t < 60; t += 0.25) {
      folk.advance(0.25, land, towns, [], false)
      folk.move(0.25, land)
      mother.x = 540
      mother.z = 540
      mother.state = 'work'
      if (Math.hypot(child.x - mother.x, child.z - mother.z) < 25) {
        near++
      }
    }
    expect(near).toBeGreaterThan(40)
  })
})

describe('story camera', () => {
  it('the cinema camera goes to a new chief and to a march of war', () => {
    const entry = (id: number, text: string) => ({ id, year: 1, season: 'лето', text, point: { x: id, z: id } })
    expect(nextSight([entry(1, 'Дол: вождём выбрали Ивана, смелый')] as never, 0).point).toEqual({ x: 1, z: 1 })
    expect(nextSight([entry(2, 'Люди из «А» идут войной на «Б» за руду')] as never, 0).point).toEqual({ x: 2, z: 2 })
    expect(nextSight([entry(3, 'Дол: праздник урожая')] as never, 0).point).toBeNull()
  })

  it('guards on a raid carry a banner flag in the data', () => {
    const folk = new Folk(createRandom(3))
    const towns = [town({ raid: { target: 2, until: 1e9 } }), town({ id: 2, x: 800, z: 800, name: 'Враги' })]
    folk.advance(1, land, towns, [], false)
    for (let t = 0; t < 5; t += 0.25) {
      folk.advance(0.25, land, towns, [], false)
    }
    expect(folk.residents().some(candidate => candidate.job === 'guard' && candidate.raiding)).toBe(true)
  })
})
