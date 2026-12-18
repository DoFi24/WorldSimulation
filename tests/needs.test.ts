import { describe, expect, it } from 'vitest'
import type { Settlement } from '../src/domain/civilization/Civilization'
import type { Land, LandSample } from '../src/domain/life/Land'
import { Folk } from '../src/domain/people/Folk'
import { createRandom } from '../src/domain/world/noise'

const meadow: LandSample = { height: 20, water: 0, lava: 0, fire: 0, grass: 0.8, trees: 0, snow: 0, temperature: 15 }
const land = (sample: (x: number, z: number) => LandSample = () => meadow): Land => ({ plotMeters: 1024, sample })
const bare = { known: [], trials: {} }
const town = (over: Partial<Settlement> = {}): Settlement => ({ knowledge: bare, id: 1, name: 'Ключи', x: 500, z: 500, people: 16, food: 200, wood: 5, houses: [0, 1, 2, 3].map(i => ({ x: 500 + i * 12, z: 500, heading: 0, grand: false, built: 1 })), fields: [{ x: 540, z: 540 }], mills: [], boats: [], mine: null, canals: [], parent: null, rank: 0, tech: 0, progress: 0, age: 100, quarrel: 0, hungry: false, levee: false, palisade: false, log: [], ...over })
const run = (folk: Folk, ground: Land, towns: Settlement[], seconds: number, after: () => void = () => undefined) => {
  const reports = []
  for (let t = 0; t < seconds; t += 0.25) {
    reports.push(folk.advance(0.25, ground, towns, [], false))
    folk.move(0.25, ground)
    after()
  }
  return reports
}

describe('personal needs', () => {
  it('a thirsty townsman walks to fresh water and drinks', () => {
    const folk = new Folk(createRandom(1))
    const ground = land(x => (x < 420 ? { ...meadow, water: 1.2, grass: 0 } : meadow))
    const towns = [town()]
    run(folk, ground, towns, 1)
    const person = folk.residents().find(candidate => candidate.job !== 'child' && candidate.job !== 'guard' && candidate.job !== 'hunter')!
    person.thirst = 0.8
    let closest = Infinity
    let lowest = 1
    run(folk, ground, towns, 120, () => {
      closest = Math.min(closest, Math.max(0, person.x - 420))
      lowest = Math.min(lowest, person.thirst ?? 1)
    })
    expect(closest).toBeLessThan(10)
    expect(lowest).toBeLessThan(0.1)
  })

  it('people with no fresh water grow parched and the village is reported', () => {
    const folk = new Folk(createRandom(1))
    const hot = land(() => ({ ...meadow, temperature: 34 }))
    const reports = run(folk, hot, [town()], 600)
    expect(reports.some(report => report.parched.includes(1))).toBe(true)
    expect(Math.max(...folk.residents().map(person => person.thirst ?? 0))).toBeGreaterThan(0.9)
  })

  it('sea water and foul water are not drunk', () => {
    const folk = new Folk(createRandom(1))
    const brine = land(x => (x < 420 ? { ...meadow, water: 1.2, salt: 0.9 } : meadow))
    const reports = run(folk, brine, [town()], 600)
    expect(reports.some(report => report.parched.includes(1))).toBe(true)
  })

  it('a hungry townsman goes home to eat when the village has food', () => {
    const folk = new Folk(createRandom(1))
    const towns = [town()]
    run(folk, land(), towns, 1)
    const person = folk.residents().find(candidate => candidate.job !== 'child' && candidate.job !== 'guard' && candidate.job !== 'hunter')!
    person.hunger = 0.9
    run(folk, land(), towns, 90)
    expect(person.hunger ?? 1).toBeLessThan(0.65)
  })

  it('a person who thirsts to the end dies of thirst', () => {
    const folk = new Folk(createRandom(3))
    const hot = land(() => ({ ...meadow, temperature: 34 }))
    const towns = [town({ people: 30 })]
    const reports = run(folk, hot, towns, 1800)
    const causes = reports.flatMap(report => report.died.map(death => death.cause))
    expect(causes).toContain('жажда')
  })
})

describe('neighbour help', () => {
  it('a starving person is fed by a sociable neighbour who is well off', () => {
    const folk = new Folk(createRandom(2))
    const towns = [town({ food: 0 })]
    run(folk, land(), towns, 1)
    const grown = folk.residents().filter(candidate => candidate.job !== 'child')
    const [needy, friend] = grown
    folk.residents().forEach(person => {
      person.hunger = 0
      person.nature = { bold: 0.5, social: 0.9, curious: 0.5, diligent: 0.5 }
    })
    needy.hunger = 0.95
    friend.x = needy.x + 4
    friend.z = needy.z
    let helped = 0
    run(folk, land(), towns, 60, () => {
      friend.x = needy.x + 4
      friend.z = needy.z
      friend.state = 'walk'
      needy.state = 'walk'
    }).forEach(report => (helped += report.helped.length))
    expect(helped).toBeGreaterThan(0)
  })
})

describe('healer', () => {
  const known = (...ids: string[]) => ({ knowledge: { known: ids as never[], trials: {} } })

  it('a town that knows herbs appoints a healer who gathers remedies', () => {
    const folk = new Folk(createRandom(4))
    const towns = [town({ ...known('herbs'), people: 20 })]
    run(folk, land(), towns, 200)
    const healer = folk.residents().filter(person => person.job === 'healer')
    expect(healer).toHaveLength(1)
    expect(towns[0].remedies ?? 0).toBeGreaterThan(0)
  })

  it('the healer reaches the sick and the sick recover sooner', () => {
    const recovery = (ids: string[]) => {
      const folk = new Folk(createRandom(4))
      const towns = [town({ ...known(...ids), people: 20 })]
      run(folk, land(), towns, 60)
      const patient = folk.residents().find(person => person.job !== 'healer' && person.job !== 'child')!
      patient.ill = 30
      let seconds = 0
      run(folk, land(), towns, 120, () => {
        if (patient.ill > 0) {
          seconds += 0.25
        }
      })
      return seconds
    }
    expect(recovery(['herbs'])).toBeLessThan(recovery([]))
  })
})

describe('roadside shelter', () => {
  it('a hunter caught far from home in a storm stops and huddles, and the spot is reported', () => {
    const folk = new Folk(createRandom(5))
    const towns = [town()]
    run(folk, land(), towns, 1)
    const stormy: Land = { ...land(), rain: 1 }
    const person = folk.residents().find(candidate => candidate.job !== 'child' && candidate.job !== 'guard')!
    person.x = person.hx + 150
    person.z = person.hz
    person.state = 'walk'
    const huddled = run(folk, stormy, towns, 20).flatMap(report => report.huddled)
    expect(huddled.length).toBeGreaterThan(0)
    expect(Math.hypot(person.x - person.hx, person.z - person.hz)).toBeGreaterThan(100)
  })
})

describe('old age and orphans', () => {
  it('elders sit by the well and teach nearby children instead of working in the fields', () => {
    const folk = new Folk(createRandom(6))
    const towns = [town()]
    run(folk, land(), towns, 1)
    const elder = folk.residents().find(person => person.job !== 'child' && person.job !== 'guard')!
    const kid = folk.residents().find(person => person.job === 'child')!
    elder.age = 62
    elder.skill = 0.8
    run(folk, land(), towns, 60, () => {
      elder.age = 62
      kid.x = elder.x + 3
      kid.z = elder.z
      kid.job = 'child'
      kid.age = 8
    })
    expect(elder.state).toBe('gather')
    expect(kid.skill ?? 0).toBeGreaterThan(0.01)
  })

  it('a child left without any adult in the house is taken in by relatives', () => {
    const folk = new Folk(createRandom(6))
    const towns = [town()]
    run(folk, land(), towns, 1)
    const kid = folk.residents().find(person => person.job === 'child')!
    folk.residents().filter(person => person.house === kid.house && person.id !== kid.id).forEach(person => folk.remove(person.id))
    kid.motherId = 9999
    kid.house = 77
    run(folk, land(), towns, 2)
    expect(folk.residents().some(person => person.job !== 'child' && person.house === kid.house)).toBe(true)
  })
})

describe('rain barrels', () => {
  it('with a full barrel people drink at the well even where there is no water', () => {
    const folk = new Folk(createRandom(1))
    const hot = land(() => ({ ...meadow, temperature: 34 }))
    const reports = run(folk, hot, [town({ cistern: 60 })], 400)
    expect(reports.flatMap(report => report.cistern).length).toBeGreaterThan(0)
    expect(reports.some(report => report.parched.includes(1))).toBe(false)
  })

  it('an empty barrel does not help', () => {
    const folk = new Folk(createRandom(1))
    const hot = land(() => ({ ...meadow, temperature: 34 }))
    expect(run(folk, hot, [town()], 400).flatMap(report => report.cistern)).toHaveLength(0)
  })
})

describe('caravans', () => {
  it('a merchant walks to the neighbouring village, trades and comes back', () => {
    const folk = new Folk(createRandom(8))
    const barter = { knowledge: { known: ['barter'] as never[], trials: {} } }
    const towns = [town({ ...barter, people: 24 }), town({ ...barter, id: 2, name: 'Река', x: 800, z: 500, people: 24 })]
    towns[1].houses = towns[1].houses.map((house, i) => ({ ...house, x: 800 + i * 12 }))
    const reports = run(folk, land(), towns, 400)
    const merchant = folk.residents().find(person => person.job === 'trader' && person.town === 1)
    expect(merchant).toBeDefined()
    expect(reports.flatMap(report => report.traded).some(trip => trip.from === 1 && trip.to === 2)).toBe(true)
  })
})
