import type { Settlement } from '../civilization/Civilization'
import { forgeOf, kilnOf, penOf, wellOf, yardOf } from '../civilization/layout'
import { findRoute } from '../civilization/routes'
import type { DiscoveryId } from '../knowledge/discoveries'
import { knows } from '../knowledge/learning'
import { YEAR_SECONDS } from '../time/Calendar'
import type { Animal } from '../life/animal'
import { SPECIES } from '../life/species'
import type { Impact, Land, Point } from '../life/Land'
import { steer, type Body, type Gait } from '../life/motion'
import type { Random } from '../world/noise'
import type { Death, DeathCause } from './death'
import { dreaded, favoured, type Mark } from './haunts'
import { hazard } from './mortality'
import { gift, inherit, practise, seasoned } from './skill'
import { familyOf, isWoman, personName } from './names'
import { inheritNature, newNature, type Nature } from './nature'

export type Sex = 'female' | 'male'

export type Job = 'farmer' | 'hunter' | 'fisher' | 'lumberjack' | 'builder' | 'guard' | 'shepherd' | 'child' | 'smith' | 'potter' | 'miller' | 'scout' | 'healer' | 'trader'
export type Activity = 'sleep' | 'home' | 'walk' | 'work' | 'hunt' | 'carry' | 'flee' | 'douse' | 'gather' | 'chat' | 'water' | 'shelter' | 'dance'
export type Load = 'meat' | 'fish' | 'wood' | 'water' | 'grain' | 'timber'
export type Moment = 'morning' | 'evening'

export interface Resident extends Body {
  id: number
  town: number
  name: string
  age: number
  job: Job
  state: Activity
  house: number
  hx: number
  hz: number
  tx: number | null
  tz: number | null
  carrying: Load | null
  quarry: number | null
  timer: number
  ill: number
  fatigue?: number
  parents?: string[]
  sheaf?: number
  stocked?: boolean
  quiet?: number
  goal?: Point | null
  aboard?: { x: number; z: number } | null
  calling?: Job
  mounted?: boolean
  spouse?: number
  sex?: Sex
  motherId?: number
  fatherId?: number
  nature?: Nature
  grief?: number
  mood?: 'panic' | 'joy' | 'grief'
  thirst?: number
  hunger?: number
  cold?: number
  skill?: number
  raiding?: boolean
  errand?: { to: number; back: boolean }
}

export interface FolkReport {
  caught: number[]
  fed: number[]
  lost: { id: number; town: number; name: string; x: number; z: number }[]
  died: Death[]
  food: { town: number; amount: number; reaped?: boolean }[]
  wood: { town: number; amount: number }[]
  built: Point[]
  doused: Point[]
  fell: number[]
  departed: number[]
  reaped: { town: number; x: number; z: number; person: number }[]
  felled: Point[]
  scouted: (Point & { town: number })[]
  parched: number[]
  marks: Mark[]
  hay: { town: number; amount: number }[]
  helped: number[]
  huddled: (Point & { town: number })[]
  worn: number[]
  cistern: number[]
  traded: { from: number; to: number }[]
  mended: number[]
}

export interface FolkState {
  residents: Resident[]
  next: number
}

export const FOLK_LIMIT = 360
const JOBS: Job[] = ['farmer', 'hunter', 'farmer', 'lumberjack', 'builder', 'child', 'guard', 'farmer', 'fisher', 'hunter', 'farmer', 'shepherd', 'child', 'farmer', 'builder', 'guard', 'smith', 'farmer', 'potter', 'miller', 'child', 'farmer']
const SURVEYS = 3
const CHILDREN = 0.3
const FROST = -8
const STARVING = 0.15
const COMPANY = 12
const DARING = 0.2
const AUTUMN = 2
const SUMMER = 1
const NEIGHBOUR = 25
const BEDSIDE = 4
const DEVOUT = 0.5
const MARKET_REACH = 700
const MIN_CARAVAN_TOWN = 15
const STALL = 14
const BARREL_MIN = 0.1
const FAMILY_REACH = 70
const FAMILY_GRIEF = 0.5
const ELDER = 62
const LORE_REACH = 12
const LORE_RATE = 0.0006
const LORE_LIMIT = 0.3
const FAR_FROM_HOME = 80
const HAVEN_REACH = 120
const REMEDY_LIMIT = 8
const HERB_GROUNDS = [40, 70, 100, 140]
const NEEDY = 0.8
const WELL_OFF = 0.35
const GENEROUS = 0.3
const SHARING = 0.05
const HELPERS: Job[] = ['lumberjack', 'builder', 'potter', 'miller', 'shepherd']
const MEADOWS = [30, 50, 70, 100]
const TODDLER = 9
const GROWN = 14
export const LIFE_YEAR = YEAR_SECONDS / 4
const CRADLE = 10
const CHILDBED = 0.012
const GRIEF = 90
const TRADES: Job[] = ['farmer', 'hunter', 'farmer', 'lumberjack', 'builder', 'guard', 'farmer', 'fisher', 'farmer', 'shepherd', 'smith', 'potter', 'miller']
const WALK: Gait = { turn: 5, accel: 8, ground: 'land' }
const SPEED = 3.2
const GAME: Animal['kind'][] = ['rabbit', 'deer', 'boar', 'mouflon', 'aurochs']
const SPARED = 12
const DESPERATE = 1.5
const THIRSTY = 0.6
const PARCHED = 0.92
const HUNGRY = 0.65
const CHILLED = 0.7
const FRESH = 0.3
const SIP_REACH = 5
const BANK = 7
const SUPPER_REACH = 6

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

function go(person: Resident, to: Point, speed: number): void {
  person.goal = { x: to.x, z: to.z }
  person.course = Math.atan2(to.z - person.z, to.x - person.x)
  person.pace = speed
}

function stop(person: Resident): void {
  person.goal = null
  person.pace = 0
}

function ring(center: Point, radii: number[], fits: (point: Point) => boolean): Point | null {
  for (const radius of radii) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8
      const point = { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius }
      if (fits(point)) {
        return point
      }
    }
  }
  return null
}

const NEEDS: Partial<Record<Job, DiscoveryId[]>> = { scout: ['scouting'], farmer: ['garden', 'fields'], shepherd: ['herding', 'cattle', 'horses'], smith: ['metal'], potter: ['pottery'], miller: ['mill'], healer: ['herbs'], trader: ['barter'] }
const FALLBACK: Partial<Record<Job, Job>> = { scout: 'hunter', farmer: 'hunter', shepherd: 'hunter', smith: 'lumberjack', potter: 'builder', miller: 'fisher', healer: 'farmer', trader: 'farmer' }
const RIDERS: Job[] = ['hunter', 'guard', 'shepherd', 'scout', 'trader']
const VOYAGE = 420
const GALLOP = 1.7
const PAVED = 1.25
const WEDDABLE = 16
const MATCHING = 50

const able = (job: Job, town: Settlement): boolean => NEEDS[job]?.some(id => knows(town, id)) ?? true

const WATER_REACH = [20, 40, 60, 80, 100, 120, 150, 180, 220, 260]

export class Folk {
  private people: Resident[] = []
  private readonly journeys = new Map<number, { goal: Point; path: Point[] }>()
  private next = 0
  private targets = new Map<number, Point>()
  private neighbours: readonly Settlement[] = []
  
  constructor(private readonly random: Random) {}
  
  residents(): readonly Resident[] {
    return this.people
  }
  
  snapshot(): FolkState {
    return structuredClone({ residents: this.people, next: this.next })
  }
  
  restore(state: FolkState): void {
    const copy = structuredClone(state)
    this.people = copy.residents.map(person => ({ ...person, ill: person.ill ?? 0, sex: person.sex ?? (isWoman(person.name) ? 'female' : 'male'), nature: person.nature ?? newNature(this.random) }))
    this.next = copy.next
  }
  
  clear(): void {
    this.people = []
    this.next = 0
  }
  
  remove(id: number): void {
    this.people = this.people.filter(person => person.id !== id)
  }
  
  migrate(from: number, into: number): void {
    this.people.filter(person => person.town === from).forEach(person => (person.town = into))
  }
  
  kill(id: number): void {
    this.remove(id)
  }
  
  elapse(years: number): void {
    this.people = this.people.filter(person => {
      for (let lived = 0; lived < years; lived++) {
        person.age += 1
        if (this.random() < hazard(person.age)) {
          return false
        }
      }
      person.fatigue = 0
      person.ill = 0
      person.grief = 0
      person.carrying = null
      person.aboard = null
      person.tx = null
      person.goal = null
      if (person.job === 'child' && person.age >= GROWN) {
        const kin = this.people.filter(other => other.id === person.motherId || other.id === person.fatherId)
        const village = this.people.filter(other => other.town === person.town && other.job !== 'child')
        const heir = inherit(kin, village, this.random(), TRADES[person.id % TRADES.length], person.skill ?? 0)
        person.job = heir.job
        person.skill = heir.skill
        person.calling = undefined
      } else if (person.job !== 'child') {
        person.skill = Math.min(1, (person.skill ?? 0) + years * 0.04 * (0.5 + (person.nature?.diligent ?? 0.5)) * (1 - (person.skill ?? 0)))
      }
      return true
    })
    this.journeys.clear()
  }
  
  impact({ x, z, radius, force }: Impact): Death[] {
    const struck = this.people.filter(person => force * (1 - distance(person, { x, z }) / radius) > 0.9)
    const gone = new Set(struck.map(person => person.id))
    this.people = this.people.filter(person => !gone.has(person.id))
    this.startle({ x, z }, Math.min(radius, 120))
    return struck.map(person => this.record(person, 'стихия'))
  }
  
  private record(person: Resident, cause: DeathCause): Death {
    for (const kin of this.people) {
      if (kin !== person && (kin.spouse === person.id || kin.motherId === person.id || kin.fatherId === person.id || person.motherId === kin.id || person.fatherId === kin.id)) {
        kin.grief = Math.max(kin.grief ?? 0, GRIEF * (kin.spouse === person.id ? 1 : FAMILY_GRIEF))
      }
    }
    return { id: person.id, town: person.town, name: person.name, age: Math.floor(person.age), cause, x: person.x, z: person.z }
  }
  
  startle(point: Point, radius: number): void {
    for (const person of this.people) {
      const gap = distance(person, point)
      if (gap < radius + 10) {
        person.state = 'flee'
        person.timer = 3
        go(person, { x: person.x * 2 - point.x, z: person.z * 2 - point.z }, 5.5)
      }
    }
  }
  
  move(seconds: number, land: Land): void {
    for (const person of this.people) {
      if (!person.aboard) {
        steer(person, seconds, land, person.mounted ? { ...WALK, accel: WALK.accel * 1.3 } : WALK)
      }
    }
  }
  
  advance(seconds: number, land: Land, towns: readonly Settlement[], animals: readonly Animal[], night: boolean, moment?: Moment, rate = 1): FolkReport {
    const report: FolkReport = { died: [], caught: [], fed: [], lost: [], food: [], wood: [], built: [], doused: [], fell: [], departed: [], reaped: [], felled: [], scouted: [], parched: [], marks: [], hay: [], helped: [], huddled: [], worn: [], mended: [], cistern: [], traded: [] }
    this.age(seconds * rate, towns, report)
    this.settle(towns, report)
    const predators = animals.filter(animal => SPECIES[animal.kind].dangerous)
    const counts = new Map<Animal['kind'], number>()
    animals.forEach(animal => counts.set(animal.kind, (counts.get(animal.kind) ?? 0) + 1))
    const game = animals.filter(animal => GAME.includes(animal.kind))
    const plenty = game.filter(animal => counts.get(animal.kind)! >= SPARED)
    this.targets = new Map(towns.map(town => [town.id, { x: town.x, z: town.z }]))
    this.neighbours = towns
    for (const town of towns) {
      const citizens = this.people.filter(person => person.town === town.id)
      const blaze = town.houses.find(house => (house.fire ?? 0) > 0) ?? ring(town, [0, 20, 40, 60, 80], point => land.sample(point.x, point.z).fire > 0.2)
      const spring = blaze ? ring(town, WATER_REACH, point => land.sample(point.x, point.z).water > 0.2) : null
      const guards = citizens.filter(person => person.job === 'guard')
      const sip = this.sip(town, land)
      const barrel = sip === null && (town.cistern ?? 0) > town.people * BARREL_MIN ? wellOf(town) : null
      let dry = 0
      for (const person of citizens) {
        if (person.aboard) {
          this.sail(person, seconds, night)
          continue
        }
        const alarmed = ((town.alarm ?? 0) > town.age && (town.faith ?? 0) < DEVOUT) || town.houses.some(house => (house.fire ?? 0) > 0)
        person.mood = alarmed ? 'panic' : (town.cheer ?? 0) > town.age || (town.feast ?? 0) > town.age ? 'joy' : (person.grief ?? 0) > 0 ? 'grief' : undefined
        if (this.flee(person, land, predators)) {
          continue
        }
        if (blaze && spring && person.job !== 'child') {
          this.douse(person, land, blaze, spring, report)
          continue
        }
        if (alarmed && person.job !== 'guard') {
          this.scatter(person, town)
          continue
        }
        const spent = (person.fatigue ?? 0) >= 1 || (person.state === 'home' && (person.fatigue ?? 0) > 0.3) || (person.state === 'sleep' && !night && (person.fatigue ?? 0) > 0.3)
        this.tire(person, seconds)
        this.feel(person, town, land, seconds, sip !== null || barrel !== null)
        if ((person.thirst ?? 0) > PARCHED) {
          dry++
        }
        if (this.quench(person, sip ?? barrel, night, land, barrel !== null && sip === null ? () => report.cistern.push(town.id) : undefined) || this.eat(person, town, night) || this.warm(person, town, report)) {
          continue
        }
        if ((night || spent) && person.job !== 'guard' && !person.carrying) {
          this.rest(person)
          continue
        }
        if (person.job !== 'guard' && !person.carrying && this.foul(person, land)) {
          this.shelter(person, town, report)
          continue
        }
        if (this.revel(person, town) || this.chat(person, seconds) || this.tag(person, citizens) || this.fetch(person, town, land, moment) || this.assemble(person, town, moment)) {
          continue
        }
        this.work(person, seconds, land, town, town.food < town.people * DESPERATE ? game : plenty, predators, night, report)
      }
      if (dry * 3 >= citizens.length && citizens.length > 0) {
        report.parched.push(town.id)
      }
      this.lend(citizens, seconds, report)
      this.attacked(citizens, guards, predators, seconds * rate, report)
      this.infect(citizens, animals, (knows(town, 'herbs') ? 2 : 1) + (knows(town, 'healer') ? 1 : 0), seconds, report)
    }
    report.food.forEach(item => (item.amount *= item.reaped ? 1 : rate))
    report.wood.forEach(item => (item.amount *= rate))
    this.gallop()
    this.weaken()
    this.stride(towns)
    this.mingle(towns)
    this.navigate(land, towns)
    report.died.forEach(death => report.marks.push({ town: death.town, x: death.x ?? 0, z: death.z ?? 0, source: death.cause }))
    if (report.lost.length > 0) {
      this.people = this.people.filter(person => report.lost.every(gone => gone.id !== person.id))
    }
    return report
  }
  
  private sip(town: Settlement, land: Land): Point | null {
    if (knows(town, 'well')) {
      return wellOf(town)
    }
    return ring(town, WATER_REACH, point => {
      const spot = land.sample(point.x, point.z)
      return spot.water > FRESH && (spot.foul ?? 0) < FRESH && (spot.salt ?? 0) < FRESH
    })
  }
  
  private feel(person: Resident, town: Settlement, land: Land, seconds: number, watered: boolean): void {
    const here = land.sample(person.x, person.z)
    const heat = Math.min(1.5, Math.max(0, (here.temperature - 18) / 20))
    const resting = person.state === 'sleep'
    const toil = person.state === 'work' || person.state === 'hunt' || person.state === 'douse' ? 1.5 : 1
    person.thirst = Math.min(1, (person.thirst ?? 0) + seconds * 0.0035 * (1 + heat * 1.5) * toil * (resting ? 0.3 : 1))
    person.hunger = Math.min(1, (person.hunger ?? 0) + seconds * 0.0028 * toil * (resting ? 0.4 : 1) * (town.food < town.people ? 1.8 : 1))
    const exposed = person.state !== 'sleep' && person.state !== 'home' && person.state !== 'shelter' && distance(person, { x: person.hx, z: person.hz }) > SUPPER_REACH
    const frost = Math.max(0, 3 - here.temperature) / 12
    person.cold = Math.max(0, Math.min(1, (person.cold ?? 0) + seconds * (exposed ? 0.012 * frost * (town.chill ? 1.6 : 1) : -0.03)))
    if (!watered && (person.thirst ?? 0) >= 1 && person.ill <= 0 && this.random() < seconds * 0.01) {
      person.ill = 30
    }
  }
  
  private atWater(person: Resident, land: Land): boolean {
    return [0, 1, 2, 3].some(i => {
      const angle = (i * Math.PI) / 2
      const spot = land.sample(person.x + Math.cos(angle) * BANK, person.z + Math.sin(angle) * BANK)
      return spot.water > FRESH && (spot.foul ?? 0) < FRESH && (spot.salt ?? 0) < FRESH
    })
  }
  
  private quench(person: Resident, source: Point | null, night: boolean, land: Land, drawn?: () => void): boolean {
    const thirst = person.thirst ?? 0
    if (thirst < THIRSTY || !source || person.state === 'dance' || (night && person.job !== 'guard' && thirst < PARCHED) || (person.carrying && person.carrying !== 'water')) {
      return false
    }
    person.quarry = null
    person.state = 'water'
    if (distance(person, source) < SIP_REACH || this.atWater(person, land)) {
      drawn?.()
      person.thirst = 0
      person.carrying = null
      person.state = 'walk'
      person.quiet = 20
      stop(person)
      return true
    }
    go(person, source, SPEED)
    return true
  }
  
  private eat(person: Resident, town: Settlement, night: boolean): boolean {
    const hunger = person.hunger ?? 0
    if (hunger < HUNGRY || town.food <= 0 || (night && person.job !== 'guard' && hunger < PARCHED) || person.carrying) {
      return false
    }
    const home = { x: person.hx, z: person.hz }
    person.quarry = null
    if (distance(person, home) < SUPPER_REACH) {
      person.hunger = Math.max(0, hunger - 0.8)
      person.state = 'home'
      person.quiet = 20
      stop(person)
      return true
    }
    person.state = 'home'
    go(person, home, SPEED)
    return true
  }
  
  private warm(person: Resident, town: Settlement, report: FolkReport): boolean {
    if ((person.cold ?? 0) < CHILLED || person.job === 'guard' || person.carrying) {
      return false
    }
    this.shelter(person, town, report)
    return true
  }
  
  private weaken(): void {
    for (const person of this.people) {
      const weak = Math.max(person.thirst ?? 0, person.hunger ?? 0, person.cold ?? 0)
      if (weak > PARCHED && person.pace > 0) {
        person.pace *= 0.7
      }
    }
  }
  
  private stride(towns: readonly Settlement[]): void {
    const paved = towns.filter(town => knows(town, 'paving'))
    for (const person of this.people) {
      if (person.pace > 0 && paved.some(town => distance(person, town) < 140)) {
        person.pace *= PAVED
      }
    }
  }
  
  private gallop(): void {
    for (const person of this.people) {
      if (person.mounted && person.pace > 0 && person.state !== 'sleep') {
        person.pace *= GALLOP
      }
    }
  }
  
  private navigate(land: Land, towns: readonly Settlement[]): void {
    const roads = towns.flatMap(town => (town.route?.path ? [town.route.path] : []))
    let budget = SURVEYS
    for (const person of this.people) {
      const goal = person.goal
      if (!goal || person.aboard || person.pace <= 0 || distance(person, goal) < 30) {
        this.journeys.delete(person.id)
        continue
      }
      let journey = this.journeys.get(person.id)
      if (journey && distance(journey.goal, goal) > 25) {
        journey = undefined
      }
      if (!journey) {
        if (budget === 0 || !this.blocked(person, goal, land)) {
          continue
        }
        budget--
        const path = findRoute(person, goal, land, roads, true)
        journey = { goal, path: path ? path.slice(1) : [goal] }
        this.journeys.set(person.id, journey)
      }
      while (journey.path.length > 1 && distance(person, journey.path[0]) < 12) {
        journey.path.shift()
      }
      const next = journey.path[0]
      person.course = Math.atan2(next.z - person.z, next.x - person.x)
    }
  }
  
  private blocked(from: Point, to: Point, land: Land): boolean {
    const length = distance(from, to)
    for (let at = 8; at < length - 8; at += 8) {
      const x = from.x + ((to.x - from.x) * at) / length
      const z = from.z + ((to.z - from.z) * at) / length
      if (land.sample(x, z).water > 0.4 && !land.deck?.(x, z)) {
        return true
      }
    }
    return false
  }
  
  give(id: number, load: number): void {
    const person = this.people.find(candidate => candidate.id === id)
    if (person) {
      person.carrying = 'grain'
      person.sheaf = load
      person.tx = null
    }
  }
  
  private chat(person: Resident, seconds: number): boolean {
    person.quiet = Math.max(0, (person.quiet ?? 0) - seconds)
    if (person.state !== 'chat' || person.timer <= 0) {
      return false
    }
    person.timer -= seconds
    stop(person)
    if (person.timer <= 0) {
      person.state = 'walk'
    }
    return true
  }
  
  private mingle(towns: readonly Settlement[]): void {
    for (const town of towns) {
      const idle = this.people.filter(person => person.town === town.id && (person.state === 'walk' || person.state === 'gather') && !person.quiet && !person.carrying)
      for (const [i, person] of idle.entries()) {
        const other = idle.slice(i + 1).find(candidate => !candidate.quiet && distance(candidate, person) < 3)
        if (!other || this.random() > 0.08 + (person.nature?.social ?? 0.5) * 0.24) {
          continue
        }
        for (const [speaker, listener] of [[person, other], [other, person]]) {
          speaker.state = 'chat'
          speaker.timer = 4
          speaker.quiet = 30
          speaker.course = Math.atan2(listener.z - speaker.z, listener.x - speaker.x)
          stop(speaker)
        }
      }
    }
  }
  
  private tag(person: Resident, citizens: Resident[]): boolean {
    if (person.job !== 'child' || person.age >= TODDLER) {
      return false
    }
    const parent = citizens.find(other => person.parents?.includes(other.name) && other.state !== 'sleep' && other.state !== 'hunt' && !other.aboard)
    if (!parent) {
      return false
    }
    person.state = 'walk'
    if (distance(person, parent) > 4) {
      go(person, parent, 4)
    } else {
      stop(person)
    }
    return true
  }
  
  private fetch(person: Resident, town: Settlement, land: Land, moment?: Moment): boolean {
    const errand = person.job !== 'child' && person.job !== 'guard' && person.id % 3 === 0
    if (person.carrying === 'water' && person.state === 'water') {
      const home = { x: person.hx, z: person.hz }
      if (distance(person, home) > 6) {
        go(person, home, SPEED)
      } else {
        person.carrying = null
        person.state = 'home'
        person.quiet = 40
        stop(person)
      }
      return true
    }
    if (moment !== 'morning' || !errand || person.carrying || person.quiet) {
      return false
    }
    const well = knows(town, 'well') ? wellOf(town) : (ring(town, WATER_REACH, point => land.sample(point.x, point.z).water > 0.3) ?? wellOf(town))
    person.state = 'water'
    if (distance(person, well) < (knows(town, 'well') ? 4 : 10)) {
      person.carrying = 'water'
    } else {
      go(person, well, SPEED)
    }
    return true
  }
  
  private revel(person: Resident, town: Settlement): boolean {
    if (Math.max(town.feast ?? 0, town.cheer ?? 0) <= town.age || person.job === 'guard' || person.carrying) {
      return false
    }
    const well = wellOf(town)
    const ring = 6 + (person.id % 3) * 3
    const angle = person.id * 1.3 + (town.age * 3) / ring
    person.state = 'dance'
    go(person, { x: well.x + Math.cos(angle) * ring, z: well.z + Math.sin(angle) * ring }, SPEED)
    return true
  }
  
  private assemble(person: Resident, town: Settlement, moment?: Moment): boolean {
    if (moment !== 'evening' || person.job === 'guard' || person.carrying) {
      return false
    }
    const well = wellOf(town)
    const angle = person.id * 2.4
    const seat = { x: well.x + Math.cos(angle) * (3 + (person.id % 4)), z: well.z + Math.sin(angle) * (3 + (person.id % 4)) }
    person.state = 'gather'
    if (distance(person, seat) > 2) {
      go(person, seat, SPEED * 0.8)
    } else {
      stop(person)
    }
    return true
  }
  
  private tire(person: Resident, seconds: number): void {
    const resting = person.state === 'sleep'
    const effort = 1.3 - (person.nature?.diligent ?? 0.5) * 0.6 + ((person.grief ?? 0) > 0 ? 0.3 : 0)
    person.grief = Math.max(0, (person.grief ?? 0) - seconds)
    const toil = (person.state === 'work' || person.state === 'hunt' || person.state === 'douse' ? 0.012 : person.state === 'home' ? 0 : 0.005) * effort
    person.fatigue = Math.max(0, Math.min(1, (person.fatigue ?? 0) + seconds * (resting ? -0.05 : toil)))
  }
  
  private age(seconds: number, towns: readonly Settlement[], report: FolkReport): void {
    const sizes = new Map<number, number>()
    this.people.forEach(person => sizes.set(person.town, (sizes.get(person.town) ?? 0) + 1))
    const homes = new Map(towns.map(town => [town.id, town]))
    this.people = this.people.filter(person => {
      if (person.age < 0) {
        report.departed.push(person.town)
        report.died.push({ ...this.record(person, 'роды'), age: GROWN + 10 })
        return false
      }
      person.age += seconds / LIFE_YEAR
      if (person.job === 'child' && person.age >= GROWN) {
        const kin = this.people.filter(other => other.id === person.motherId || other.id === person.fatherId)
        const village = this.people.filter(other => other.town === person.town && other.job !== 'child')
        const heir = inherit(kin, village, this.random(), TRADES[person.id % TRADES.length], person.skill ?? 0)
        person.job = heir.job
        person.skill = heir.skill
      }
      const town = homes.get(person.town)
      if (!town || sizes.get(person.town)! <= CRADLE) {
        return true
      }
      const starved = town.food < town.people * 2
      const frozen = (town.chill ?? 0) > 0
      const dry = (person.thirst ?? 0) > PARCHED
      const famished = (person.hunger ?? 0) > PARCHED
      const frailty = (person.ill > 0 ? 3 : 1) * (starved ? 2 : 1) * (frozen ? 1.5 : 1) * (dry ? 120 : 1) * (famished ? 12 : 1) * (knows(town, 'healer') ? 0.7 : 1) * (knows(town, 'herbs') ? 0.85 : 1)
      if (this.random() > (hazard(person.age) * frailty * seconds) / LIFE_YEAR) {
        return true
      }
      const cause: DeathCause = dry ? 'жажда' : person.ill > 0 || person.age < 5 ? 'болезнь' : starved || famished ? 'голод' : frozen ? 'холод' : person.age >= 55 ? 'старость' : 'несчастный случай'
      sizes.set(person.town, sizes.get(person.town)! - 1)
      report.departed.push(person.town)
      report.died.push(this.record(person, cause))
      return false
    })
  }
  
  private lend(citizens: Resident[], seconds: number, report: FolkReport): void {
    const needy = citizens.filter(person => person.state !== 'sleep' && ((person.hunger ?? 0) > NEEDY || (person.cold ?? 0) > NEEDY))
    for (const person of needy) {
      if (this.random() > seconds * SHARING) {
        continue
      }
      const friend = citizens.find(other => other !== person && other.state !== 'sleep' && other.job !== 'child' && (other.nature?.social ?? 0.5) > GENEROUS && (other.hunger ?? 0) < WELL_OFF && (other.cold ?? 0) < WELL_OFF && distance(other, person) < NEIGHBOUR)
      if (!friend) {
        continue
      }
      const hungry = (person.hunger ?? 0) >= (person.cold ?? 0)
      if (hungry) {
        person.hunger = Math.max(0, (person.hunger ?? 0) - 0.4)
        friend.hunger = Math.min(1, (friend.hunger ?? 0) + 0.15)
      } else {
        person.cold = Math.max(0, (person.cold ?? 0) - 0.4)
      }
      person.quiet = 8
      friend.quiet = 8
      report.helped.push(person.town)
    }
  }
  
  private infect(citizens: Resident[], animals: readonly Animal[], healing: number, seconds: number, report: FolkReport): void {
    const carriers = animals.filter(animal => animal.sick)
    const patients = citizens.filter(person => person.ill > 0)
    if (carriers.length === 0 && patients.length === 0) {
      return
    }
    for (const person of citizens) {
      if (person.ill > 0) {
        person.ill = Math.max(0, person.ill - seconds * healing)
        person.speed = Math.min(person.speed, 2)
        continue
      }
      const exposed = carriers.some(animal => distance(animal, person) < 10) || patients.some(other => distance(other, person) < 5)
      if (exposed && this.random() < seconds * (carriers.length > 0 ? 0.03 : 0.012)) {
        person.ill = 30
        report.fell.push(person.town)
      }
    }
  }
  
  private settle(towns: readonly Settlement[], report: FolkReport): void {
    const total = towns.reduce((sum, town) => sum + Math.round(town.people), 0)
    const share = total > FOLK_LIMIT ? FOLK_LIMIT / total : 1
    const kept: Resident[] = []
    for (const town of towns) {
      if (town.houses.length === 0) {
        continue
      }
      const dying = report.departed.filter(id => id === town.id).length
      const quota = Math.max(0, Math.floor((Math.round(town.people) - dying) * share))
      const citizens = this.thin(this.people.filter(person => person.town === town.id), quota, town, report)
      const founding = citizens.length === 0
      for (let i = citizens.length; i < quota; i++) {
        citizens.push(this.birth(town, i, founding ? null : citizens))
      }
      citizens.forEach(person => {
        const house = town.houses[person.house % town.houses.length]
        person.hx = house.x
        person.hz = house.z
        if (person.job !== 'child') {
          person.calling ??= person.job
          person.job = able(person.calling, town) ? person.calling : FALLBACK[person.calling]!
        }
        person.mounted = RIDERS.includes(person.job) && knows(town, 'riding')
      })
      this.appoint(citizens, town)
      this.wed(citizens)
      this.adopt(citizens)
      kept.push(...citizens)
    }
    this.people = kept
  }
  
  private wed(citizens: Resident[]): void {
    const present = new Set(citizens.map(person => person.id))
    citizens.forEach(person => {
      if (person.spouse !== undefined && !present.has(person.spouse)) {
        person.spouse = undefined
        person.grief = GRIEF
      }
    })
    const single = citizens.filter(person => person.spouse === undefined && person.age >= WEDDABLE && person.age < MATCHING)
    const grooms = single.filter(person => person.sex === 'male')
    const kin = (a: Resident, b: Resident) => a.motherId === b.id || a.fatherId === b.id || (a.motherId !== undefined && a.motherId === b.motherId) || (a.fatherId !== undefined && a.fatherId === b.fatherId)
    for (const bride of single.filter(person => person.sex === 'female')) {
      const at = grooms.findIndex(groom => !kin(bride, groom) && !kin(groom, bride))
      if (at < 0) {
        continue
      }
      const [groom] = grooms.splice(at, 1)
      bride.spouse = groom.id
      groom.spouse = bride.id
      groom.house = bride.house
      groom.hx = bride.hx
      groom.hz = bride.hz
    }
  }
  
  private adopt(citizens: Resident[]): void {
    const grown = citizens.filter(person => person.job !== 'child')
    for (const child of citizens.filter(person => person.job === 'child')) {
      if (grown.some(adult => adult.house === child.house)) {
        continue
      }
      const kin = grown.find(adult => adult.id === child.motherId || adult.id === child.fatherId) ?? grown.find(adult => adult.motherId !== undefined && (adult.motherId === child.motherId || adult.fatherId === child.fatherId))
      const host = kin ?? [...grown].sort((a, b) => distance(a, child) - distance(b, child))[0]
      if (!host) {
        continue
      }
      child.house = host.house
      child.hx = host.hx
      child.hz = host.hz
      child.grief = child.grief ?? GRIEF
    }
  }
  
  private appoint(citizens: Resident[], town: Settlement): void {
    if (knows(town, 'barter') && town.people >= MIN_CARAVAN_TOWN && this.partner(town) && !citizens.some(person => person.job === 'trader')) {
      const merchant = citizens.filter(person => person.job !== 'child' && person.job !== 'guard' && person.job !== 'scout' && person.job !== 'healer').sort((a, b) => (b.nature?.social ?? 0) - (a.nature?.social ?? 0))[0]
      if (merchant) {
        merchant.job = 'trader'
        merchant.calling = 'trader'
        merchant.mounted = knows(town, 'riding') || knows(town, 'horses')
        merchant.timer = 0
        merchant.tx = null
      }
    }
    if (knows(town, 'herbs') && town.people >= 12 && !citizens.some(person => person.job === 'healer')) {
      const mender = citizens.filter(person => person.job !== 'child' && person.job !== 'guard' && person.job !== 'scout').sort((a, b) => (b.nature?.diligent ?? 0) + (b.nature?.social ?? 0) - (a.nature?.diligent ?? 0) - (a.nature?.social ?? 0))[0]
      if (mender) {
        mender.job = 'healer'
        mender.calling = 'healer'
        mender.tx = null
      }
    }
    if (!knows(town, 'scouting') || citizens.some(person => person.job === 'scout')) {
      return
    }
    const volunteer = citizens.filter(person => person.job !== 'child' && person.job !== 'guard').sort((a, b) => (b.nature?.curious ?? 0) - (a.nature?.curious ?? 0))[0]
    if (volunteer) {
      volunteer.job = 'scout'
      volunteer.calling = 'scout'
      volunteer.tx = null
      volunteer.mounted = knows(town, 'riding')
    }
  }
  
  private thin(citizens: Resident[], quota: number, town: Settlement, report: FolkReport): Resident[] {
    const toll = town.toll ?? {}
    let surplus = citizens.length - quota
    if (surplus <= 0) {
      return citizens
    }
    const frailty = (person: Resident) => (person.ill > 0 ? 1000 : 0) + (person.age >= 55 ? person.age * 8 : 0) + (person.age < 5 ? 300 : 0) + (person.fatigue ?? 0) * 50 + person.age / 10
    const weakest = [...citizens].sort((a, b) => frailty(b) - frailty(a) || a.id - b.id)
    const gone = new Set<number>()
    for (const person of weakest) {
      if (surplus <= 0) {
        break
      }
      const cause = (Object.keys(toll) as DeathCause[]).filter(key => toll[key]! >= 0.5).sort((a, b) => toll[b]! - toll[a]!)[0]
      if (cause) {
        toll[cause]! -= 1
        report.died.push(this.record(person, cause))
      }
      gone.add(person.id)
      surplus--
    }
    return citizens.filter(person => !gone.has(person.id))
  }
  
  private birth(town: Settlement, index: number, village: Resident[] | null): Resident {
    const adults = village?.filter(person => person.age >= GROWN && person.age < 45) ?? []
    const mothers = adults.filter(person => person.sex === 'female')
    const fathers = adults.filter(person => person.sex === 'male')
    const wives = mothers.filter(person => person.spouse !== undefined)
    const pool = wives.length > 0 ? wives : mothers
    const mother = pool[Math.floor(this.random() * pool.length)]
    const father = fathers.find(person => person.id === mother?.spouse) ?? fathers[Math.floor(this.random() * fathers.length)]
    const young = village?.filter(person => person.job === 'child').length ?? 0
    const born = mother !== undefined && father !== undefined && young < (village?.length ?? 0) * CHILDREN
    const house = born ? mother.house : index % town.houses.length
    const home = town.houses[house % town.houses.length]
    const trade: Job = JOBS[index % JOBS.length]
    const job: Job = born ? 'child' : village && trade === 'child' ? 'farmer' : trade
    const x = home.x + (this.random() - 0.5) * 6
    const z = home.z + (this.random() - 0.5) * 6
    const heading = this.random() * Math.PI * 2
    const age = born ? 0 : job === 'child' ? 4 + Math.floor(this.random() * 9) : 16 + Math.floor(this.random() * 45)
    const sex: Sex = this.random() < 0.5 ? 'female' : 'male'
    const name = born ? personName(this.random, house, sex === 'female', familyOf(father.name)) : personName(this.random, house + town.id * 5, sex === 'female')
    const nature = born && mother.nature && father.nature ? inheritNature(mother.nature, father.nature, this.random) : newNature(this.random)
    if (born && this.random() < CHILDBED * (knows(town, 'healer') ? 0.35 : 1) && (village?.length ?? 0) > CRADLE) {
      mother.age = -1
    }
    const skill = job === 'child' ? 0 : seasoned(age, this.random())
    return { nature, skill, sex, motherId: born ? mother.id : undefined, fatherId: born ? father.id : undefined, parents: born ? [mother.name, father.name] : undefined, id: this.next++, town: town.id, name, age, job, state: 'home', house, hx: home.x, hz: home.z, tx: null, tz: null, carrying: null, quarry: null, timer: 0, ill: 0, x, z, heading, course: heading, speed: 0, pace: 0, stride: 0 }
  }
  
  private flee(person: Resident, land: Land, predators: Animal[]): boolean {
    const here = land.sample(person.x, person.z)
    const drowning = here.water > 0.35 || here.lava > 0 || here.fire > 0.1
    if (drowning) {
      let best: Point | null = null
      let height = -Infinity
      for (const radius of [20, 45, 90]) {
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4
          const point = { x: person.x + Math.cos(angle) * radius, z: person.z + Math.sin(angle) * radius }
          const spot = land.sample(point.x, point.z)
          const score = spot.height - radius * 0.02
          if (spot.water < 0.2 && spot.lava === 0 && spot.fire < 0.1 && score > height) {
            best = point
            height = score
          }
        }
      }
      if (best) {
        person.state = 'flee'
        person.timer = 6
        go(person, best, 5.5)
        return true
      }
    }
    if (person.state === 'flee' && person.timer > 0) {
      person.timer -= 0.25
      return true
    }
    const wary = 14 * (1.3 - (person.nature?.bold ?? 0.5) * 0.6)
    const beast = person.job === 'guard' ? undefined : predators.find(animal => animal.state !== 'sleep' && distance(animal, person) < wary)
    if (beast) {
      person.state = 'flee'
      person.timer = 0.5
      go(person, { x: person.hx, z: person.hz }, 5.5)
      return true
    }
    return false
  }
  
  private scatter(person: Resident, town: Settlement): void {
    person.quarry = null
    person.state = 'flee'
    const turn = person.id * 2.4 + Math.floor(town.age / 4) * 1.9
    go(person, { x: person.hx + Math.cos(turn) * 12, z: person.hz + Math.sin(turn) * 12 }, 5.5)
  }
  
  private douse(person: Resident, land: Land, blaze: Point, spring: Point, report: FolkReport): void {
    person.state = 'douse'
    if (person.carrying === 'water') {
      if (distance(person, blaze) < 22) {
        report.doused.push(blaze)
        person.carrying = null
      } else {
        go(person, blaze, 4.5)
      }
      return
    }
    person.carrying = null
    if (distance(person, spring) < 12 || land.sample(person.x + Math.cos(person.heading) * 8, person.z + Math.sin(person.heading) * 8).water > 0.2) {
      person.carrying = 'water'
    } else {
      go(person, spring, 4.5)
    }
  }
  
  private foul(person: Resident, land: Land): boolean {
    return (land.rain ?? 0) > 0.6 || land.sample(person.hx, person.hz).temperature < FROST
  }
  
  private shelter(person: Resident, town: Settlement, report: FolkReport): void {
    person.quarry = null
    person.state = 'shelter'
    const home = { x: person.hx, z: person.hz }
    if (distance(person, home) < 4) {
      stop(person)
      return
    }
    if (distance(person, home) > FAR_FROM_HOME) {
      const haven = (town.shelters ?? []).filter(site => distance(person, site) < HAVEN_REACH).sort((a, b) => distance(person, a) - distance(person, b))[0]
      if (haven && distance(person, haven) > 5) {
        go(person, haven, 4.5)
        return
      }
      stop(person)
      report.huddled.push({ town: town.id, x: person.x, z: person.z })
      return
    }
    go(person, home, 4.5)
  }
  
  private rest(person: Resident): void {
    person.quarry = null
    const home = { x: person.hx, z: person.hz }
    if (distance(person, home) < 4) {
      person.state = 'sleep'
      stop(person)
      return
    }
    person.state = 'home'
    go(person, home, SPEED)
  }
  
  private work(person: Resident, seconds: number, land: Land, town: Settlement, game: Animal[], predators: Animal[], night: boolean, report: FolkReport): void {
    if (person.job === 'trader') {
      this.haul(person, seconds, town, report)
      return
    }
    if (person.carrying === 'meat' || person.carrying === 'fish' || person.carrying === 'wood' || person.carrying === 'grain') {
      this.deliver(person, town, report)
      return
    }
    if (person.carrying !== 'timber') {
      person.carrying = null
    }
    if (town.raid && person.job === 'guard') {
      this.assault(person, town.raid.target)
      return
    }
    if (person.age >= ELDER && person.job !== 'child' && person.job !== 'guard' && person.job !== 'healer') {
      this.counsel(person, seconds, town)
      return
    }
    switch (person.job) {
      case 'scout':
        this.roam(person, seconds, land, town, report)
        return
      case 'healer':
        this.tend(person, seconds, land, town)
        return
      case 'hunter':
        this.hunt(person, seconds, town, game, report)
        return
      case 'guard': {
        person.raiding = false
        const intruder = predators.find(animal => distance(animal, town) < 120)
        const angle = person.id + (night ? 0.2 : 0.6) * Math.floor(person.stride / 25)
        const post = intruder ?? { x: town.x + Math.cos(angle) * 40, z: town.z + Math.sin(angle) * 40 }
        person.state = 'work'
        go(person, post, intruder ? 5 : 2)
        return
      }
      case 'child': {
        const angle = person.id * 2.4 + Math.floor(person.stride / 14) * 2.1
        const parent = this.people.find(other => other.id === person.motherId && other.state !== 'sleep' && distance(other, { x: person.hx, z: person.hz }) < FAMILY_REACH)
        const base = parent ?? { x: person.hx, z: person.hz }
        person.state = 'walk'
        go(person, { x: base.x + Math.cos(angle) * (parent ? 4 : 9), z: base.z + Math.sin(angle) * (parent ? 4 : 9) }, parent ? 2.8 : 2.2)
        return
      }
      default:
        this.labour(person, seconds, land, town, report)
    }
  }
  
  private counsel(person: Resident, seconds: number, town: Settlement): void {
    const well = wellOf(town)
    const seat = { x: well.x + Math.cos(person.id * 2.1) * 4, z: well.z + Math.sin(person.id * 2.1) * 4 }
    person.state = 'gather'
    if (distance(person, seat) > 2) {
      go(person, seat, SPEED * 0.7)
    } else {
      stop(person)
    }
    for (const kid of this.people) {
      if (kid.town === town.id && kid.job === 'child' && distance(kid, person) < LORE_REACH) {
        kid.skill = Math.min(LORE_LIMIT, (kid.skill ?? 0) + seconds * LORE_RATE * (0.5 + (person.skill ?? 0.3)))
      }
    }
  }
  
  private partner(town: Settlement): Settlement | undefined {
    return this.neighbours
      .filter(other => other.id !== town.id && other.houses.length > 0 && Math.hypot(other.x - town.x, other.z - town.z) < MARKET_REACH && (town.ties?.[other.id] ?? 0) > -0.3)
      .sort((a, b) => Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z))[0]
  }
  
  private haul(person: Resident, seconds: number, town: Settlement, report: FolkReport): void {
    const home = { x: person.hx, z: person.hz }
    if (!person.errand) {
      const buyer = this.partner(town)
      person.timer -= seconds
      if (!buyer || person.timer > 0) {
        person.state = 'home'
        stop(person)
        return
      }
      person.errand = { to: buyer.id, back: false }
      person.carrying = 'grain'
    }
    const target = person.errand.back ? home : this.targets.get(person.errand.to)
    if (!target) {
      person.errand = undefined
      person.carrying = null
      return
    }
    person.state = 'carry'
    go(person, target, SPEED)
    if (distance(person, target) > (person.errand.back ? 8 : STALL)) {
      return
    }
    if (!person.errand.back) {
      report.traded.push({ from: town.id, to: person.errand.to })
      person.errand.back = true
      person.carrying = null
      return
    }
    person.errand = undefined
    person.timer = 45
  }
  
  private tend(person: Resident, seconds: number, land: Land, town: Settlement): void {
    const patient = this.people.filter(other => other.town === town.id && other.ill > 0 && other !== person).sort((a, b) => distance(person, a) - distance(person, b))[0]
    if (patient) {
      person.state = 'work'
      if (distance(person, patient) > BEDSIDE) {
        go(person, patient, SPEED * 1.2)
        return
      }
      stop(person)
      const remedy = (town.remedies ?? 0) >= seconds * 0.05
      patient.ill = Math.max(0, patient.ill - seconds * (remedy ? 4 : 1.5))
      if (remedy) {
        town.remedies = (town.remedies ?? 0) - seconds * 0.05
      }
      practise(person, [])
      return
    }
    if (person.tx === null || person.tz === null) {
      const grove = ring(town, HERB_GROUNDS, point => land.sample(point.x, point.z).water < 0.2 && land.sample(point.x, point.z).grass > 0.3 && !dreaded(town.haunts, point, person.nature))
      if (!grove) {
        person.state = 'home'
        stop(person)
        return
      }
      person.tx = grove.x
      person.tz = grove.z
      person.timer = 12
    }
    person.state = 'gather'
    if (distance(person, { x: person.tx, z: person.tz }) > 5) {
      go(person, { x: person.tx, z: person.tz }, SPEED)
      return
    }
    stop(person)
    person.timer -= seconds
    if (person.timer <= 0) {
      town.remedies = Math.min(REMEDY_LIMIT, (town.remedies ?? 0) + 1 + (person.skill ?? 0))
      practise(person, [])
      person.tx = null
    }
  }
  
  private assault(person: Resident, target: number): void {
    const enemy = this.targets.get(target)
    if (!enemy) {
      return
    }
    person.state = 'work'
    person.raiding = true
    go(person, { x: enemy.x + ((person.id % 5) - 2) * 6, z: enemy.z + ((person.id % 3) - 1) * 8 }, 5)
  }
  
  private roam(person: Resident, seconds: number, land: Land, town: Settlement, report: FolkReport): void {
    if (person.tx === null || person.tz === null) {
      const angle = this.random() * Math.PI * 2
      const reach = 150 + this.random() * (VOYAGE - 150)
      const x = Math.max(24, Math.min(land.plotMeters - 24, town.x + Math.cos(angle) * reach))
      const z = Math.max(24, Math.min(land.plotMeters - 24, town.z + Math.sin(angle) * reach))
      if (land.sample(x, z).water > 1 || land.sample(x, z).lava > 0 || dreaded(town.haunts, { x, z }, person.nature)) {
        return
      }
      person.tx = x
      person.tz = z
      person.timer = 150
    }
    person.state = 'walk'
    person.timer -= seconds
    const goal = { x: person.tx, z: person.tz }
    if (distance(person, goal) > 12 && person.timer > 0) {
      go(person, goal, SPEED)
      return
    }
    report.scouted.push({ town: town.id, x: person.x, z: person.z })
    person.tx = null
  }
  
  private deliver(person: Resident, town: Settlement, report: FolkReport): void {
    const home = { x: person.hx, z: person.hz }
    if (distance(person, home) > 6) {
      person.state = 'carry'
      go(person, home, SPEED)
      return
    }
    const mastery = gift(person) * (0.7 + 0.3 * (town.tools ?? 1))
    if (person.carrying === 'wood') {
      report.wood.push({ town: town.id, amount: 2 * mastery })
    } else if (person.carrying === 'grain') {
      report.food.push({ town: town.id, amount: (person.sheaf ?? 0) * mastery, reaped: true })
      person.sheaf = 0
    } else {
      report.food.push({ town: town.id, amount: (person.carrying === 'meat' ? 12 : knows(town, 'nets') ? 7 : 4) * mastery })
    }
    person.carrying = null
    person.tx = null
  }
  
  private hunt(person: Resident, seconds: number, town: Settlement, game: Animal[], report: FolkReport): void {
    const needed = town.food < town.people * 3
    const current = game.find(animal => animal.id === person.quarry)
    const shared = this.people.find(mate => mate.town === town.id && mate.job === 'hunter' && mate.quarry !== null)?.quarry
    const quarry = needed
      ? current ?? game.find(animal => animal.id === shared) ?? game.filter(animal => distance(animal, town) < 260 && !dreaded(town.haunts, animal, person.nature)).sort((a, b) => distance(person, a) - distance(person, b))[0]
      : undefined
    if (!quarry) {
      person.quarry = null
      person.state = 'walk'
      const angle = person.id + Math.floor(person.stride / 30)
      const ground = favoured(town.haunts, 'hunt', person.id)
      go(person, ground ? { x: ground.x + Math.cos(angle) * 12, z: ground.z + Math.sin(angle) * 12 } : { x: town.x + Math.cos(angle) * 50, z: town.z + Math.sin(angle) * 50 }, 2)
      return
    }
    person.quarry = quarry.id
    person.state = 'hunt'
    person.timer -= seconds
    go(person, quarry, distance(person, quarry) > 30 ? 5 : 3)
    if (distance(person, quarry) < 22 && person.timer <= 0) {
      person.timer = 2
      if (this.random() < 0.4 + (person.skill ?? 0) * 0.3 && !report.caught.includes(quarry.id)) {
        practise(person, this.people)
        report.caught.push(quarry.id)
        report.marks.push({ town: town.id, x: quarry.x, z: quarry.z, source: 'hunt' })
        person.carrying = 'meat'
        person.quarry = null
      }
    }
  }
  
  private sail(person: Resident, seconds: number, night: boolean): void {
    person.state = 'work'
    stop(person)
    person.timer -= seconds
    const shore = person.aboard!
    if (person.timer > 0 && !night) {
      return
    }
    person.x = shore.x
    person.z = shore.z
    person.aboard = null
    person.carrying = 'fish'
    person.tx = null
  }
  
  private embark(person: Resident, boat: Point): void {
    person.aboard = { x: person.x, z: person.z }
    person.x = boat.x
    person.z = boat.z
    person.speed = 0
    person.pace = 0
    person.state = 'work'
  }
  
  private labour(person: Resident, seconds: number, land: Land, town: Settlement, report: FolkReport): void {
    const harvesting = land.season === AUTUMN && (person.job === 'farmer' || (HELPERS.includes(person.job) && person.id % 2 === 0))
    const mowing = land.season === SUMMER && (person.job === 'farmer' || person.job === 'shepherd') && person.id % 2 === 1
    const ripe = harvesting ? town.fields.filter(field => (field.crop ?? 0) > 0) : []
    if (ripe.length > 0 && (person.tx === null || !ripe.some(field => Math.hypot(field.x - person.tx!, field.z - person.tz!) < 8))) {
      const field = ripe[person.id % ripe.length]
      person.tx = field.x
      person.tz = field.z
      person.timer = 5
    }
    if (person.tx === null || person.tz === null) {
      const site = mowing ? this.meadow(person, land, town) ?? this.site(person, land, town) : this.site(person, land, town)
      person.tx = site.x
      person.tz = site.z
      person.timer = 8 + this.random() * 10
    }
    const site = { x: person.tx, z: person.tz }
    if (person.job === 'builder' && town.houses.some(house => house.built < 1) && !person.stocked) {
      const yard = yardOf(town)
      if (person.carrying !== 'timber') {
        person.state = 'walk'
        if (distance(person, yard) < 5) {
          person.carrying = 'timber'
        } else {
          go(person, yard, SPEED)
        }
        return
      }
      person.state = 'carry'
      if (distance(person, site) > 6) {
        go(person, site, SPEED * 0.8)
        return
      }
      person.carrying = null
      person.stocked = true
    }
    const shore = person.job === 'fisher' && [6, 11].some(reach => land.sample(person.x + Math.cos(person.course) * reach, person.z + Math.sin(person.course) * reach).water > 0.2)
    if (distance(person, site) > 6 && !shore) {
      person.state = 'walk'
      go(person, site, SPEED)
      return
    }
    const boat = person.job === 'fisher' ? town.boats[person.id % Math.max(1, town.boats.length)] : undefined
    if (boat && distance(person, boat) < 30) {
      this.embark(person, boat)
      return
    }
    person.state = 'work'
    stop(person)
    person.timer -= seconds
    if (person.job === 'builder') {
      report.built.push(site)
    }
    if (person.timer > 0) {
      return
    }
    person.tx = null
    person.stocked = false
    practise(person, this.people)
    report.worn.push(town.id)
    if (person.job === 'smith') {
      report.mended.push(town.id)
    }
    if (person.job === 'fisher') {
      person.carrying = 'fish'
      report.marks.push({ town: town.id, x: site.x, z: site.z, source: 'fish' })
    }
    if (person.job === 'lumberjack') {
      person.carrying = 'wood'
      report.felled.push(site)
      report.marks.push({ town: town.id, x: site.x, z: site.z, source: 'wood' })
    }
    if (mowing) {
      report.hay.push({ town: town.id, amount: 1.5 * gift(person) })
    }
    if (harvesting && ripe.length > 0) {
      report.reaped.push({ town: town.id, x: site.x, z: site.z, person: person.id })
    }
  }
  
  private meadow(person: Resident, land: Land, town: Settlement): Point | null {
    return ring(town, MEADOWS, point => {
      const spot = land.sample(point.x, point.z)
      return spot.grass > 0.5 && spot.water < 0.1 && spot.trees < 0.2 && !dreaded(town.haunts, point, person.nature)
    })
  }
  
  private site(person: Resident, land: Land, town: Settlement): Point {
    const spread = (point: Point, reach: number) => ({ x: point.x + (this.random() - 0.5) * reach, z: point.z + (this.random() - 0.5) * reach })
    const pick = <T>(items: T[]): T | undefined => items[person.id % Math.max(1, items.length)]
    switch (person.job) {
      case 'fisher':
        return pick(town.boats) ?? ring(town, WATER_REACH, point => land.sample(point.x, point.z).water > 0.3 && !dreaded(town.haunts, point, person.nature)) ?? spread(town, 60)
      case 'lumberjack': {
        const grove = favoured(town.haunts, 'wood', person.id)
        return (grove && this.random() < 0.6 ? spread(grove, 24) : null) ?? ring(town, [40, 60, 80, 110, 150], point => land.sample(point.x, point.z).trees > 0.2 && land.sample(point.x, point.z).water < 0.2 && !dreaded(town.haunts, point, person.nature)) ?? spread(town, 100)
      }
      case 'builder':
        return spread(town.houses.find(house => house.built < 1) ?? pick(town.houses) ?? town, 7)
      case 'shepherd':
        return spread(penOf(town), 12)
      case 'smith':
        return spread(forgeOf(town), 6)
      case 'potter':
        return spread(kilnOf(town), 6)
      case 'miller':
        return spread(town.mills[0] ?? yardOf(town), 6)
      default:
        return spread(pick(town.fields) ?? town, 8)
    }
  }
  
  private attacked(citizens: Resident[], guards: Resident[], predators: Animal[], seconds: number, report: FolkReport): void {
    for (const beast of predators) {
      if (beast.energy >= STARVING || beast.state === 'sleep') {
        continue
      }
      const victim = citizens.find(person => person.job !== 'guard' && distance(person, beast) < 6 && !(person.state === 'sleep'))
      const alone = victim && !citizens.some(other => other !== victim && distance(other, victim) < COMPANY)
      if (!victim || !alone || guards.some(guard => distance(guard, beast) < 14) || this.random() > seconds * DARING) {
        continue
      }
      report.lost.push({ id: victim.id, town: victim.town, name: victim.name, x: victim.x, z: victim.z })
      report.died.push(this.record(victim, 'хищник'))
      report.fed.push(beast.id)
    }
  }
}
