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
import { hazard } from './mortality'
import { familyOf, isWoman, personName } from './names'
import { inheritNature, newNature, type Nature } from './nature'

export type Sex = 'female' | 'male'

export type Job = 'farmer' | 'hunter' | 'fisher' | 'lumberjack' | 'builder' | 'guard' | 'shepherd' | 'child' | 'smith' | 'potter' | 'miller' | 'scout'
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

const NEEDS: Partial<Record<Job, DiscoveryId[]>> = { scout: ['scouting'], farmer: ['garden', 'fields'], shepherd: ['herding', 'cattle', 'horses'], smith: ['metal'], potter: ['pottery'], miller: ['mill'] }
const FALLBACK: Partial<Record<Job, Job>> = { scout: 'hunter', farmer: 'hunter', shepherd: 'hunter', smith: 'lumberjack', potter: 'builder', miller: 'fisher' }
const RIDERS: Job[] = ['hunter', 'guard', 'shepherd', 'scout']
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
        person.job = TRADES[person.id % TRADES.length]
        person.calling = undefined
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
    return { id: person.id, town: person.town, name: person.name, age: Math.floor(person.age), cause }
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
    const report: FolkReport = { died: [], caught: [], fed: [], lost: [], food: [], wood: [], built: [], doused: [], fell: [], departed: [], reaped: [], felled: [], scouted: [] }
    this.age(seconds * rate, towns, report)
    this.settle(towns, report)
    const predators = animals.filter(animal => SPECIES[animal.kind].dangerous)
    const counts = new Map<Animal['kind'], number>()
    animals.forEach(animal => counts.set(animal.kind, (counts.get(animal.kind) ?? 0) + 1))
    const game = animals.filter(animal => GAME.includes(animal.kind))
    const plenty = game.filter(animal => counts.get(animal.kind)! >= SPARED)
    this.targets = new Map(towns.map(town => [town.id, { x: town.x, z: town.z }]))
    for (const town of towns) {
      const citizens = this.people.filter(person => person.town === town.id)
      const blaze = town.houses.find(house => (house.fire ?? 0) > 0) ?? ring(town, [0, 20, 40, 60, 80], point => land.sample(point.x, point.z).fire > 0.2)
      const spring = blaze ? ring(town, WATER_REACH, point => land.sample(point.x, point.z).water > 0.2) : null
      const guards = citizens.filter(person => person.job === 'guard')
      for (const person of citizens) {
        if (person.aboard) {
          this.sail(person, seconds, night)
          continue
        }
        const alarmed = (town.alarm ?? 0) > town.age || town.houses.some(house => (house.fire ?? 0) > 0)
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
        if ((night || spent) && person.job !== 'guard' && !person.carrying) {
          this.rest(person)
          continue
        }
        if (person.job !== 'guard' && !person.carrying && this.foul(person, land)) {
          this.shelter(person)
          continue
        }
        if (this.revel(person, town) || this.chat(person, seconds) || this.tag(person, citizens) || this.fetch(person, town, land, moment) || this.assemble(person, town, moment)) {
          continue
        }
        this.work(person, seconds, land, town, town.food < town.people * DESPERATE ? game : plenty, predators, night, report)
      }
      this.attacked(citizens, guards, predators, seconds * rate, report)
      this.infect(citizens, animals, (knows(town, 'herbs') ? 2 : 1) + (knows(town, 'healer') ? 1 : 0), seconds, report)
    }
    report.food.forEach(item => (item.amount *= item.reaped ? 1 : rate))
    report.wood.forEach(item => (item.amount *= rate))
    this.gallop()
    this.stride(towns)
    this.mingle(towns)
    this.navigate(land, towns)
    if (report.lost.length > 0) {
      this.people = this.people.filter(person => report.lost.every(gone => gone.id !== person.id))
    }
    return report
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
        person.job = TRADES[person.id % TRADES.length]
      }
      const town = homes.get(person.town)
      if (!town || sizes.get(person.town)! <= CRADLE) {
        return true
      }
      const starved = town.food < town.people * 2
      const frozen = (town.chill ?? 0) > 0
      const frailty = (person.ill > 0 ? 3 : 1) * (starved ? 2 : 1) * (frozen ? 1.5 : 1) * (knows(town, 'healer') ? 0.7 : 1) * (knows(town, 'herbs') ? 0.85 : 1)
      if (this.random() > (hazard(person.age) * frailty * seconds) / LIFE_YEAR) {
        return true
      }
      const cause: DeathCause = person.ill > 0 || person.age < 5 ? 'болезнь' : starved ? 'голод' : frozen ? 'холод' : person.age >= 55 ? 'старость' : 'несчастный случай'
      sizes.set(person.town, sizes.get(person.town)! - 1)
      report.departed.push(person.town)
      report.died.push(this.record(person, cause))
      return false
    })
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
  
  private appoint(citizens: Resident[], town: Settlement): void {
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
    return { nature, sex, motherId: born ? mother.id : undefined, fatherId: born ? father.id : undefined, parents: born ? [mother.name, father.name] : undefined, id: this.next++, town: town.id, name, age, job, state: 'home', house, hx: home.x, hz: home.z, tx: null, tz: null, carrying: null, quarry: null, timer: 0, ill: 0, x, z, heading, course: heading, speed: 0, pace: 0, stride: 0 }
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
  
  private shelter(person: Resident): void {
    person.quarry = null
    person.state = 'shelter'
    const home = { x: person.hx, z: person.hz }
    if (distance(person, home) < 4) {
      stop(person)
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
    switch (person.job) {
      case 'scout':
        this.roam(person, seconds, land, town, report)
        return
      case 'hunter':
        this.hunt(person, seconds, town, game, report)
        return
      case 'guard': {
        const intruder = predators.find(animal => distance(animal, town) < 120)
        const angle = person.id + (night ? 0.2 : 0.6) * Math.floor(person.stride / 25)
        const post = intruder ?? { x: town.x + Math.cos(angle) * 40, z: town.z + Math.sin(angle) * 40 }
        person.state = 'work'
        go(person, post, intruder ? 5 : 2)
        return
      }
      case 'child': {
        const angle = person.id * 2.4 + Math.floor(person.stride / 14) * 2.1
        person.state = 'walk'
        go(person, { x: person.hx + Math.cos(angle) * 9, z: person.hz + Math.sin(angle) * 9 }, 2.2)
        return
      }
      default:
        this.labour(person, seconds, land, town, report)
    }
  }
  
  private assault(person: Resident, target: number): void {
    const enemy = this.targets.get(target)
    if (!enemy) {
      return
    }
    person.state = 'work'
    go(person, { x: enemy.x + ((person.id % 5) - 2) * 6, z: enemy.z + ((person.id % 3) - 1) * 8 }, 5)
  }
  
  private roam(person: Resident, seconds: number, land: Land, town: Settlement, report: FolkReport): void {
    if (person.tx === null || person.tz === null) {
      const angle = this.random() * Math.PI * 2
      const reach = 150 + this.random() * (VOYAGE - 150)
      const x = Math.max(24, Math.min(land.plotMeters - 24, town.x + Math.cos(angle) * reach))
      const z = Math.max(24, Math.min(land.plotMeters - 24, town.z + Math.sin(angle) * reach))
      if (land.sample(x, z).water > 1 || land.sample(x, z).lava > 0) {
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
    if (person.carrying === 'wood') {
      report.wood.push({ town: town.id, amount: 2 })
    } else if (person.carrying === 'grain') {
      report.food.push({ town: town.id, amount: person.sheaf ?? 0, reaped: true })
      person.sheaf = 0
    } else {
      report.food.push({ town: town.id, amount: person.carrying === 'meat' ? 12 : knows(town, 'nets') ? 7 : 4 })
    }
    person.carrying = null
    person.tx = null
  }
  
  private hunt(person: Resident, seconds: number, town: Settlement, game: Animal[], report: FolkReport): void {
    const needed = town.food < town.people * 3
    const current = game.find(animal => animal.id === person.quarry)
    const shared = this.people.find(mate => mate.town === town.id && mate.job === 'hunter' && mate.quarry !== null)?.quarry
    const quarry = needed
      ? current ?? game.find(animal => animal.id === shared) ?? game.filter(animal => distance(animal, town) < 260).sort((a, b) => distance(person, a) - distance(person, b))[0]
      : undefined
    if (!quarry) {
      person.quarry = null
      person.state = 'walk'
      const angle = person.id + Math.floor(person.stride / 30)
      go(person, { x: town.x + Math.cos(angle) * 50, z: town.z + Math.sin(angle) * 50 }, 2)
      return
    }
    person.quarry = quarry.id
    person.state = 'hunt'
    person.timer -= seconds
    go(person, quarry, distance(person, quarry) > 30 ? 5 : 3)
    if (distance(person, quarry) < 22 && person.timer <= 0) {
      person.timer = 2
      if (this.random() < 0.5 && !report.caught.includes(quarry.id)) {
        report.caught.push(quarry.id)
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
    const ripe = person.job === 'farmer' && land.season === AUTUMN ? town.fields.filter(field => (field.crop ?? 0) > 0) : []
    if (ripe.length > 0 && (person.tx === null || !ripe.some(field => Math.hypot(field.x - person.tx!, field.z - person.tz!) < 8))) {
      const field = ripe[person.id % ripe.length]
      person.tx = field.x
      person.tz = field.z
      person.timer = 5
    }
    if (person.tx === null || person.tz === null) {
      const site = this.site(person, land, town)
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
    if (person.job === 'fisher') {
      person.carrying = 'fish'
    }
    if (person.job === 'lumberjack') {
      person.carrying = 'wood'
      report.felled.push(site)
    }
    if (person.job === 'farmer' && land.season === AUTUMN) {
      report.reaped.push({ town: town.id, x: site.x, z: site.z, person: person.id })
    }
  }
  
  private site(person: Resident, land: Land, town: Settlement): Point {
    const spread = (point: Point, reach: number) => ({ x: point.x + (this.random() - 0.5) * reach, z: point.z + (this.random() - 0.5) * reach })
    const pick = <T>(items: T[]): T | undefined => items[person.id % Math.max(1, items.length)]
    switch (person.job) {
      case 'fisher':
        return pick(town.boats) ?? ring(town, WATER_REACH, point => land.sample(point.x, point.z).water > 0.3) ?? spread(town, 60)
      case 'lumberjack':
        return ring(town, [40, 60, 80, 110, 150], point => land.sample(point.x, point.z).trees > 0.2 && land.sample(point.x, point.z).water < 0.2) ?? spread(town, 100)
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
