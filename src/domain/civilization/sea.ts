import { knows } from '../knowledge/learning'
import type { DiscoveryId } from '../knowledge/discoveries'
import type { Land, News, Point } from '../life/Land'
import { YEAR_SECONDS } from '../time/Calendar'
import type { Random } from '../world/noise'
import type { Settlement } from './settlement'
import { garrison, rampart } from './stature'

export type Side = 'north' | 'south' | 'west' | 'east'
export type Errand = 'trade' | 'raid' | 'war' | 'fleet'
export type Temper = 'merchant' | 'raider' | 'warlike'

export interface Port {
  shore: Point
  berth: Point
  offing: Point
}

export interface Voyage {
  people: number
  errand: Errand
  town: number
  port: Port
  age: number
  landed: boolean
}

export interface SeaState {
  clock: number
  next: number
  standings: number[]
  voyages: Voyage[]
}

export const FOREIGNERS: { name: string; temper: Temper; standing: number }[] = [
  { name: 'лиранцы', temper: 'merchant', standing: 0.2 },
  { name: 'хольмцы', temper: 'raider', standing: -0.3 },
  { name: 'тарсийцы', temper: 'warlike', standing: -0.5 },
]

export const SAIL = 90
export const MOOR = 60
export const FLEET = 3
const EDGE = 8
const DEEP = 0.8
const WET = 0.3
const REACH = 420
const INLAND = 160
const SHELF = 0.2
const STRIDE = 8
const FIRST_VISIT = 3
const SETTLING = 6
const SHIP_WOOD = 20
const SHIPBUILDING = 0.02
const CATCH = 0.05
const FLEET_SAILS = 0.0006
const LESSON = 0.3
const LESSONS: DiscoveryId[] = ['nets', 'boats', 'pottery', 'shipbuilding', 'records', 'writing']
const NEEDS: Partial<Record<DiscoveryId, DiscoveryId[]>> = { boats: ['nets'], shipbuilding: ['boats'], records: ['pottery'], writing: ['records'] }

const OUT: Record<Side, Point> = { north: { x: 0, z: -1 }, south: { x: 0, z: 1 }, west: { x: -1, z: 0 }, east: { x: 1, z: 0 } }

const along = (plot: number, side: Side, t: number): Point => ({
  north: { x: t, z: EDGE },
  south: { x: t, z: plot - EDGE },
  west: { x: EDGE, z: t },
  east: { x: plot - EDGE, z: t },
})[side]

export const behind = (plot: number, side: Side): Point => {
  const shore = along(plot, side, plot / 2)
  const depth = plot * SHELF + INLAND
  return { x: shore.x - OUT[side].x * depth, z: shore.z - OUT[side].z * depth }
}

export function seaSide(land: Land): Side | null {
  const spots = Array.from({ length: 24 }, (_, i) => ((i + 0.5) / 24) * land.plotMeters)
  return (Object.keys(OUT) as Side[]).find(side => spots.filter(t => land.sample(along(land.plotMeters, side, t).x, along(land.plotMeters, side, t).z).water > DEEP).length > spots.length * 0.7) ?? null
}

export function portOf(town: Point, land: Land, side: Side): Port | null {
  const out = OUT[side]
  const at = (far: number): Point => ({ x: town.x + out.x * far, z: town.z + out.z * far })
  const inside = (point: Point) => point.x >= EDGE && point.z >= EDGE && point.x <= land.plotMeters - EDGE && point.z <= land.plotMeters - EDGE
  const wet = (point: Point) => land.sample(point.x, point.z).water > WET
  for (let far = STRIDE; far <= REACH && inside(at(far)); far += STRIDE) {
    if (!wet(at(far))) {
      continue
    }
    const beyond: Point[] = []
    for (let further = far; inside(at(further)); further += STRIDE * 2) {
      beyond.push(at(further))
    }
    if (beyond.filter(wet).length < beyond.length * 0.8) {
      continue
    }
    const offing = beyond[beyond.length - 1]
    return { shore: at(far - STRIDE / 2), berth: at(far + STRIDE * 2), offing }
  }
  return null
}

export class Sea {
  private clock = 0
  private next = YEAR_SECONDS * FIRST_VISIT
  private standings = FOREIGNERS.map(people => people.standing)
  private sailing: Voyage[] = []
  private surveyed: { at: number; side: Side | null } | null = null

  constructor(private readonly random: Random) {}

  standing(people: number): number {
    return this.standings[people]
  }

  side(): Side | null {
    return this.surveyed?.side ?? null
  }
  
  voyages(): readonly Voyage[] {
    return this.sailing
  }

  snapshot(): SeaState {
    return structuredClone({ clock: this.clock, next: this.next, standings: this.standings, voyages: this.sailing })
  }

  restore(state?: SeaState): void {
    const copy = structuredClone(state)
    this.clock = copy?.clock ?? 0
    this.next = copy?.next ?? YEAR_SECONDS * FIRST_VISIT
    this.standings = copy?.standings ?? FOREIGNERS.map(people => people.standing)
    this.sailing = copy?.voyages ?? []
    this.surveyed = null
  }

  advance(seconds: number, land: Land, towns: readonly Settlement[], news: News[]): void {
    this.clock += seconds
    const fresh = !this.surveyed || this.clock - this.surveyed.at >= YEAR_SECONDS
    if (fresh) {
      this.surveyed = { at: this.clock, side: seaSide(land) ?? this.surveyed?.side ?? null }
    }
    const side = this.surveyed!.side
    for (const town of towns) {
      if (fresh || town.port === undefined) {
        town.port = side ? portOf(town, land, side) : null
      }
      if (town.port) {
        this.work(town, seconds, news)
      }
    }
    this.sailOn(seconds, towns, news)
    const ports = towns.filter(town => town.port && town.people >= 10)
    if (this.clock < this.next || ports.length === 0) {
      return
    }
    this.next = this.clock + YEAR_SECONDS * (0.4 + this.random() * 0.8)
    const town = ports[Math.floor(this.random() * ports.length)]
    const people = Math.floor(this.random() * FOREIGNERS.length)
    this.sailing.push({ people, errand: this.errandOf(people, town), town: town.id, port: town.port!, age: 0, landed: false })
  }

  arrive(town: Settlement, people: number, errand: Errand, news: News[]): void {
    if (errand === 'trade') {
      this.barter(town, people, news)
      return
    }
    if (errand === 'fleet') {
      town.food += town.people
      town.wood += 6
      town.cheer = town.age + MOOR
      this.shift(people, 0.05)
      this.tell(town, `Корабли из «${town.name}» вернулись из-за моря с гружёными трюмами`, 'growth', news)
      return
    }
    this.attack(town, people, errand, news)
  }

  private work(town: Settlement, seconds: number, news: News[]): void {
    town.pier ||= knows(town, 'boats') || knows(town, 'shipbuilding')
    if (!knows(town, 'shipbuilding')) {
      return
    }
    const ships = town.ships ?? 0
    town.food += ships * seconds * CATCH
    if (ships < FLEET && town.wood >= SHIP_WOOD && this.random() < seconds * SHIPBUILDING) {
      town.wood -= SHIP_WOOD
      town.ships = ships + 1
      this.tell(town, `${town.name}: на верфи спустили на воду корабль`, 'technology', news)
    }
    if (ships > 0 && !this.sailing.some(voyage => voyage.errand === 'fleet' && voyage.town === town.id) && this.random() < seconds * ships * FLEET_SAILS) {
      this.sailing.push({ people: Math.floor(this.random() * FOREIGNERS.length), errand: 'fleet', town: town.id, port: town.port!, age: 0, landed: false })
    }
  }

  private sailOn(seconds: number, towns: readonly Settlement[], news: News[]): void {
    for (const voyage of this.sailing) {
      voyage.age += seconds
      const due = voyage.errand === 'fleet' ? SAIL * 2 + MOOR : SAIL
      const town = towns.find(candidate => candidate.id === voyage.town)
      if (!voyage.landed && voyage.age >= due && town) {
        voyage.landed = true
        this.arrive(town, voyage.people, voyage.errand, news)
      }
    }
    this.sailing = this.sailing.filter(voyage => voyage.age < SAIL * 2 + MOOR)
  }

  private errandOf(people: number, town: Settlement): Errand {
    const { temper } = FOREIGNERS[people]
    const standing = this.standings[people]
    if (temper === 'merchant' || this.clock < YEAR_SECONDS * SETTLING || standing >= 0.3) {
      return 'trade'
    }
    if (temper === 'warlike' && standing < -0.2 && town.people >= 60) {
      return 'war'
    }
    return this.random() < 0.7 ? 'raid' : 'trade'
  }

  private barter(town: Settlement, people: number, news: News[]): void {
    const { name } = FOREIGNERS[people]
    town.pier = true
    this.shift(people, 0.15)
    if (town.food < town.people * 4) {
      town.food += town.people * 3
      town.wood = Math.max(0, town.wood - 6)
      this.tell(town, `К «${town.name}» пришли ${name}: привезли зерно в голодный год`, 'growth', news)
    } else if (town.wood < 6) {
      town.wood += 12
      town.food -= town.people * 1.5
      this.tell(town, `К «${town.name}» пришли ${name}: выменяли лес на зерно`, 'growth', news)
    } else {
      town.food -= town.people
      town.wood += 8
      this.tell(town, `К «${town.name}» пришли ${name} торговать`, 'growth', news)
    }
    const known = town.knowledge?.known
    const lesson = LESSONS.find(id => known && !known.includes(id) && (NEEDS[id] ?? []).every(need => known.includes(need)))
    if (known && lesson && this.random() < LESSON) {
      known.push(lesson)
      this.tell(town, `${town.name}: заморские гости научили новому`, 'technology', news)
    }
  }

  private attack(town: Settlement, people: number, errand: 'raid' | 'war', news: News[]): void {
    const { name } = FOREIGNERS[people]
    const war = errand === 'war'
    const guard = 0.1 + (rampart(town) === 'none' ? 0 : 0.3) + (rampart(town) === 'stone' ? 0.2 : 0) + (garrison(town) ? 0.15 : 0) + (town.ships ?? 0) * 0.15 + Math.min(0.2, town.people / 1000)
    const repelled = this.random() < Math.min(0.9, guard - (war ? 0.15 : 0))
    town.quarrel = Math.max(town.quarrel, town.age + MOOR)
    town.alarm = town.age + MOOR
    if (repelled) {
      town.cheer = town.age + SAIL + MOOR
      this.shift(people, 0.1)
      this.tell(town, `${town.name}: ${name} ${war ? 'пошли войной' : 'напали с моря'}, но были отбиты`, 'conflict', news)
      return
    }
    this.shift(people, -0.1)
    const lost = Math.min(Math.ceil(town.people * (war ? 0.1 : 0.04)), Math.max(0, town.people - 1))
    town.people -= lost
    town.toll = { ...town.toll, насилие: (town.toll?.насилие ?? 0) + lost }
    town.graves = (town.graves ?? 0) + lost
    town.food *= war ? 0.5 : 0.7
    town.wood *= war ? 0.6 : 1
    town.houses.filter(house => house.built >= 1).slice(0, war ? 3 : 1).forEach(house => (house.fire = 0.6))
    this.tell(town, war ? `Война с моря: ${name} разорили «${town.name}»` : `${name[0].toUpperCase()}${name.slice(1)} налетели на «${town.name}» и увезли зерно`, 'conflict', news)
  }

  private shift(people: number, change: number): void {
    this.standings[people] = Math.max(-1, Math.min(1, this.standings[people] + change))
  }

  private tell(town: Settlement, text: string, topic: News['topic'], news: News[]): void {
    town.log = [text, ...town.log].slice(0, 6)
    news.push({ text, topic, point: { x: town.x, z: town.z } })
  }
}
