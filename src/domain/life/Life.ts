import { sanctuaries } from '../civilization/works'
import { Civilization, type Canal, type Flow, type Highway, type House, type Levee, type Settlement } from '../civilization/Civilization'
import { Folk, LIFE_YEAR, type FolkState, type Moment, type Resident } from '../people/Folk'
import type { Random } from '../world/noise'
import { Ecosystem, type Animal, type EcosystemState } from './Ecosystem'
import { husbandry } from './husbandry'
import { Trails } from '../people/Trails'
import type { Death } from '../people/death'
import { knows } from '../knowledge/learning'
import { electChief, isStale } from '../civilization/chief'
import { describeNature } from '../people/nature'
import { fadeHaunts, isKnown, noteHaunt, type Mark } from '../people/haunts'
import { YEAR_SECONDS } from '../time/Calendar'
import type { Impact, Land, News, Point } from './Land'

export type { Animal, AnimalKind, AnimalState, Carcass } from './Ecosystem'
export type { Land, LandSample } from './Land'
export type { Activity, Job, Resident } from '../people/Folk'
export type { Canal, House, Road, Settlement } from '../civilization/Civilization'

const ROT = 2400
const GATHERED_WOOD = 0.0035
const CAUGHT_FOOD = 0.0006
const WEARING = 0.025
const SHELTERED = 10
const WINTER = 3
const CHIEF_MIN = 8
const OMENS = ['quake', 'eruption', 'meteor', 'tornado', 'tsunami', 'flood', 'lightning', 'blizzard', 'storm', 'drought']
const SIGNS: Record<string, string> = { quake: 'землетрясения', eruption: 'извержения', meteor: 'небесного камня', tornado: 'вихря', tsunami: 'великой волны', flood: 'паводка', lightning: 'грозы', blizzard: 'метели', storm: 'бури', drought: 'засухи' }
const OMEN_REACH = 600
const OMEN_WAIT = 120
const RITE = 80
const FAITH_YEARS = 6
const CISTERN_DEPTH = 2
const CATCHING = 0.05
const DRAUGHT = 0.8
const SUMMER = 1
const MOWING = 0.0125
const TOOL_USE = 0.00018
const TOOL_UPKEEP = 0.0002
const REMEDY_STOCK = 8
const CAMP_SIZE = 25
const TOOL_WEAR = 0.003
const TOOL_MENDING = 0.05
const TOOL_FLOOR = 0.5
const CAMP_NEED = 90
const HAY_LIMIT = 6
const HEAVY = ['deer', 'boar', 'bear', 'cow', 'wolf']

export interface Stump extends Point {
  age: number
}

export type Subject = { type: 'animal'; id: number } | { type: 'town'; id: number } | { type: 'person'; id: number }

export interface LifeReport {
  founded: number
  destroyedHouses: number
  lostAnimals: number
  dams: Point[]
  grazed: Point[]
  fertilized: Point[]
  seeded: Point[]
  felled: Point[]
  ploughed: Point[]
  slides?: Point[]
  levees: Levee[]
  canals: Canal[]
  mined: Point[]
  pollution: Point[]
  doused: Point[]
  news: News[]
}

export interface LifeState {
  ecosystem: EcosystemState
  people: ReturnType<Civilization['snapshot']>
  folk?: FolkState
  deaths?: Death[]
}

const BLOCK = 9

export class Life {
  readonly ecosystem: Ecosystem
  readonly people: Civilization
  readonly folk: Folk
  readonly trails = new Trails()
  private night = false
  private cut: Stump[] = []
  private vows: News[] = []
  private buried: Death[] = []
  private moment?: Moment
  private decked: { paths: unknown[]; cells: Set<number>; uses: number } = { paths: [], cells: new Set(), uses: 0 }
  
  constructor(private readonly random: Random, streams?: { wildlife: Random; town: Random; folk: Random }) {
    this.ecosystem = new Ecosystem(streams?.wildlife ?? random)
    this.people = new Civilization(streams?.town ?? random)
    this.folk = new Folk(streams?.folk ?? random)
  }
  
  deaths(): readonly Death[] {
    return this.buried
  }
  
  private rule(town: Settlement, citizens: readonly Resident[], news: News[]): void {
    if (citizens.length < CHIEF_MIN) {
      return
    }
    if (town.chief && !isStale(town.chief, citizens)) {
      return
    }
    const former = town.chief
    const next = electChief(citizens)
    if (!next || !next.nature) {
      return
    }
    town.chief = { id: next.id, name: next.name, since: town.age, nature: { ...next.nature } }
    const text = former ? `${town.name}: после ${former.name} вождём выбрали ${next.name}, ${describeNature(next.nature)}` : `${town.name}: вождём выбрали ${next.name}, ${describeNature(next.nature)}`
    town.log = [text, ...town.log].slice(0, 6)
    news.push({ text, topic: 'growth', point: { x: town.x, z: town.z } })
  }
  
  private camp(huddled: readonly (Point & { town: number })[], seconds: number, news: News[]): void {
    for (const spot of huddled) {
      const town = this.town(spot.town)
      if (!town || (town.shelters ?? []).some(site => Math.hypot(site.x - spot.x, site.z - spot.z) < CAMP_SIZE)) {
        continue
      }
      const camps = town.camps ?? []
      const camp = camps.find(site => Math.hypot(site.x - spot.x, site.z - spot.z) < CAMP_SIZE)
      if (!camp) {
        town.camps = [...camps, { x: spot.x, z: spot.z, time: seconds }].slice(-6)
        continue
      }
      camp.time += seconds
      if (camp.time >= CAMP_NEED && (town.shelters ?? []).length < 4) {
        town.shelters = [...(town.shelters ?? []), { x: camp.x, z: camp.z }]
        town.camps = camps.filter(site => site !== camp)
        const text = `${town.name}: в пути сложили навес, где пережидают непогоду`
        town.log = [text, ...town.log].slice(0, 6)
        news.push({ text, topic: 'growth', point: { x: camp.x, z: camp.z } })
      }
    }
  }
  
  private recall(marks: readonly Mark[], land: Land, calendar: number, news: News[]): void {
    const towns = this.people.settlements()
    for (const town of towns) {
      if (town.haunts && town.haunts.length > 0) {
        town.haunts = fadeHaunts(town.haunts, calendar, YEAR_SECONDS)
      }
    }
    for (const mark of marks) {
      const town = towns.find(candidate => candidate.id === mark.town)
      const noted = town && noteHaunt(town.haunts ?? [], mark, land)
      if (town && noted) {
        town.haunts = noted
      }
    }
    for (const town of towns) {
      const fresh = town.haunts?.find(haunt => !haunt.told && isKnown(haunt))
      if (!town.haunts || !fresh) {
        continue
      }
      fresh.told = true
      const text = fresh.kind === 'danger' ? `${town.name}: место обходят стороной, прозвали «${fresh.name}»` : `${town.name}: любимое место промысла прозвали «${fresh.name}»`
      town.log = [text, ...town.log].slice(0, 6)
      news.push({ text, topic: 'growth', point: { x: fresh.x, z: fresh.z } })
    }
  }
  
  private bury(deaths: readonly Death[]): void {
    for (const death of deaths) {
      const town = this.town(death.town)
      if (town) {
        town.deaths = { ...town.deaths, [death.cause]: (town.deaths?.[death.cause] ?? 0) + 1 }
      }
    }
    this.buried = [...this.buried, ...deaths].slice(-400)
  }
  
  animals(): readonly Animal[] {
    return this.ecosystem.animals()
  }
  
  houses(): readonly House[] {
    return this.people.houses()
  }
  
  fields(): readonly Point[] {
    return this.people.fields()
  }
  
  streams(): readonly Flow[] {
    return this.people.streams()
  }
  
  roads(): readonly Highway[] {
    return this.people.roads()
  }
  
  person(id: number): Resident | undefined {
    return this.folk.residents().find(person => person.id === id)
  }
  
  town(id: number): Settlement | undefined {
    return this.people.settlements().find(town => town.id === id)
  }
  
  animal(id: number): Animal | undefined {
    return this.animals().find(animal => animal.id === id)
  }
  
  pick(point: Point): Subject | null {
    const distance = (other: Point) => Math.hypot(other.x - point.x, other.z - point.z)
    const animal = [...this.animals()].sort((a, b) => distance(a) - distance(b))[0]
    if (animal && distance(animal) < 14) {
      return { type: 'animal', id: animal.id }
    }
    const person = [...this.folk.residents()].sort((a, b) => distance(a) - distance(b))[0]
    if (person && distance(person) < 5) {
      return { type: 'person', id: person.id }
    }
    const town = this.people.settlements().find(candidate => distance(candidate) < 45 || candidate.houses.some(house => distance(house) < 16) || candidate.fields.some(field => distance(field) < 10))
    return town ? { type: 'town', id: town.id } : null
  }
  
  welcome(point: Point): string | null {
    const town = [...this.people.settlements()].sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0]
    if (!town) {
      return null
    }
    town.people = Math.round(town.people) + 1
    return town.name
  }
  
  dismiss(point: Point, radius: number): boolean {
    const person = this.folk.residents().find(candidate => Math.hypot(candidate.x - point.x, candidate.z - point.z) <= radius)
    if (!person) {
      return false
    }
    const town = this.people.settlements().find(candidate => candidate.id === person.town)
    if (town) {
      town.people = Math.max(0, Math.round(town.people) - 1)
    }
    this.folk.remove(person.id)
    return true
  }
  
  impact(impact: Impact): void {
    this.people.impact(impact)
    this.ecosystem.impact(impact)
    const killed = this.folk.impact(impact)
    killed.forEach(death => this.people.depart(death.town))
    this.bury(killed)
  }
  
  startle(point: Point, radius: number): void {
    this.ecosystem.startle(point, radius)
    this.folk.startle(point, radius)
  }
  
  stumps(): readonly Stump[] {
    return this.cut
  }
  
  fell(point: Point): void {
    this.cut = [...this.cut, { x: point.x, z: point.z, age: 0 }].slice(-200)
  }
  
  setMoment(moment: Moment | undefined): void {
    this.moment = moment
  }
  
  setNight(night: boolean): void {
    this.night = night
    this.ecosystem.setNight(night)
  }
  
  snapshot(): LifeState {
    return { ecosystem: this.ecosystem.snapshot(), people: this.people.snapshot(), folk: this.folk.snapshot(), deaths: structuredClone(this.buried) }
  }
  
  restore(state: LifeState): void {
    this.ecosystem.restore(state.ecosystem)
    this.buried = structuredClone(state.deaths ?? [])
    this.people.restore(state.people)
    if (state.folk) {
      this.folk.restore(state.folk)
    } else {
      this.folk.clear()
    }
  }
  
  clear(): void {
    this.ecosystem.clear()
    this.people.clear()
    this.folk.clear()
    this.trails.clear()
    this.cut = []
    this.buried = []
  }
  
  private pollinate(seconds: number): void {
    const swarms = this.animals().filter(animal => animal.kind === 'bee')
    for (const town of this.people.settlements()) {
      const visiting = swarms.filter(swarm => town.fields.some(field => Math.hypot(field.x - swarm.x, field.z - swarm.z) < 40)).length
      this.people.deliver(town.id, Math.min(6, visiting) * 0.08 * seconds, 0)
    }
  }
  
  move(seconds: number, land: Land): void {
    const cell = (x: number, z: number) => Math.floor(x / BLOCK) * 4096 + Math.floor(z / BLOCK)
    const taken = new Set(this.houses().map(house => cell(house.x, house.z)))
    const paved = this.bridges(land)
    const deck = (x: number, z: number) => paved.has(cell(x, z))
    this.ecosystem.move(seconds, { ...land, deck, solid: (x, z) => taken.has(cell(x, z)) })
    this.folk.move(seconds, { ...land, deck })
    for (const animal of this.animals()) {
      if (animal.speed > 0.5 && HEAVY.includes(animal.kind)) {
        this.trails.tread(animal.x, animal.z, animal.speed * seconds * 0.8)
      }
    }
    for (const person of this.folk.residents()) {
      if (person.speed > 0.5) {
        this.trails.tread(person.x, person.z, person.speed * seconds)
      }
    }
    this.trails.fade(seconds)
  }
  
  private bridges(land: Land): Set<number> {
    const paths = this.roads().map(road => road.path)
    const unchanged = paths.length === this.decked.paths.length && paths.every((path, i) => path === this.decked.paths[i])
    if (unchanged && this.decked.uses++ < 60) {
      return this.decked.cells
    }
    const cells = new Set<number>()
    this.decked = { paths, cells, uses: 0 }
    for (const path of paths) {
      path.slice(1).forEach((end, i) => {
        const start = path[i]
        const length = Math.hypot(end.x - start.x, end.z - start.z)
        for (let at = 0; at <= length; at += BLOCK / 2) {
          const x = start.x + ((end.x - start.x) * at) / Math.max(1, length)
          const z = start.z + ((end.z - start.z) * at) / Math.max(1, length)
          if (land.sample(x, z).water > 0.15) {
            cells.add(Math.floor(x / BLOCK) * 4096 + Math.floor(z / BLOCK))
          }
        }
      })
    }
    return cells
  }
  
  expanse(plotMeters: number): void {
    this.ecosystem.expanse(plotMeters)
    this.people.expanse(plotMeters)
  }
  
  chronicle(seconds: number, land: Land): LifeReport {
    for (const town of this.people.settlements()) {
      this.people.deliver(town.id, town.people * CAUGHT_FOOD * seconds, town.people * GATHERED_WOOD * seconds)
      this.wear(town, seconds)
    }
    const society = this.people.advance(seconds, { ...land, wildlife: this.animals() })
    this.people.settlements().forEach(town => {
      this.remember(town)
      this.routine(town, seconds, land.season)
    })
    society.merged?.forEach(union => this.folk.migrate(union.from, union.into))
    this.cut = this.cut.filter(stump => (stump.age += seconds) < ROT)
    society.felled.forEach(point => this.fell(point))
    return { ...society, news: [...society.news, ...this.vows.splice(0)], lostAnimals: 0, dams: [], grazed: [], fertilized: [], seeded: [], doused: [] }
  }
  
  omen(topic: string, point: Point): void {
    if (!OMENS.includes(topic)) {
      return
    }
    for (const town of this.people.settlements()) {
      if (!town.omen && Math.hypot(town.x - point.x, town.z - point.z) < OMEN_REACH) {
        town.omen = { topic, wait: OMEN_WAIT }
      }
    }
  }
  
  private pray(town: Settlement, seconds: number): News | null {
    if (town.faith) {
      town.faith = Math.max(0, town.faith * 0.5 ** (seconds / (YEAR_SECONDS * FAITH_YEARS)))
    }
    if (!town.omen) {
      return null
    }
    town.omen.wait -= seconds
    if (town.omen.wait > 0 || town.houses.length === 0) {
      return town.houses.length === 0 ? ((town.omen = undefined), null) : null
    }
    const sign = SIGNS[town.omen.topic] ?? 'знамение'
    town.omen = undefined
    town.faith = Math.min(1, (town.faith ?? 0) + 0.15)
    town.feast = town.age + RITE
    const text = `${town.name}: после ${sign} люди собрались на обряд и принесли дары`
    town.log = [text, ...town.log].slice(0, 6)
    return { text, topic: 'growth', point: { x: town.x, z: town.z } }
  }
  
  private routine(town: Settlement, seconds: number, season = 0): void {
    const rite = this.pray(town, seconds)
    if (rite) {
      this.vows.push(rite)
    }
    const farming = knows(town, 'garden') || knows(town, 'fields') || knows(town, 'herding')
    if (season === SUMMER && farming) {
      town.hay = Math.min(town.people * HAY_LIMIT, (town.hay ?? 0) + town.people * MOWING * seconds)
    }
    if (season === WINTER && town.hay) {
      town.hay = Math.max(0, town.hay - Math.min(10, town.people / 8) * 0.01 * seconds)
    }
    const floor = knows(town, 'metal') ? 0 : TOOL_FLOOR
    const mended = knows(town, 'metal') ? town.people * TOOL_UPKEEP * seconds : 0
    town.tools = Math.max(floor, Math.min(1, (town.tools ?? 1) - town.people * TOOL_USE * seconds + mended))
    if (knows(town, 'herbs')) {
      town.remedies = Math.min(REMEDY_STOCK, (town.remedies ?? 0) + seconds * 0.02)
    }
    if (town.haunts && town.haunts.length > 0) {
      town.haunts = fadeHaunts(town.haunts, seconds, YEAR_SECONDS)
    }
  }
  
  private remember(town: Settlement): void {
    for (const cause of Object.keys(town.toll ?? {}) as (keyof NonNullable<Settlement['toll']>)[]) {
      const whole = Math.floor(town.toll![cause] ?? 0)
      if (whole > 0) {
        town.toll![cause]! -= whole
        town.deaths = { ...town.deaths, [cause]: (town.deaths?.[cause] ?? 0) + whole }
      }
    }
  }
  
  private wear(town: Settlement, seconds: number, share = 1): void {
    if (town.people <= SHELTERED) {
      return
    }
    const worn = (town.worn ?? 0) + (town.people * share * WEARING * seconds) / LIFE_YEAR
    const passed = Math.floor(worn)
    town.worn = worn - passed
    if (passed > 0) {
      town.people = Math.max(SHELTERED, town.people - passed)
      town.deaths = { ...town.deaths, старость: (town.deaths?.['старость'] ?? 0) + passed }
    }
  }
  
  advance(seconds: number, land: Land, calendar = seconds): LifeReport {
    const rate = calendar / Math.max(seconds, 0.000001)
    const humans = this.folk.residents().filter(person => person.state !== 'sleep').map(person => ({ x: person.x, z: person.z, armed: person.job === 'guard' || person.job === 'hunter' }))
    this.animals().filter(animal => animal.kind === 'dog' && animal.state !== 'sleep').forEach(dog => humans.push({ x: dog.x, z: dog.z, armed: true }))
    const guarded = sanctuaries(this.people.settlements(), this.night)
    const nature = this.ecosystem.advance(seconds, { ...land, folk: humans, guarded })
    for (const town of this.people.settlements()) {
      const citizens = this.folk.residents().filter(person => person.town === town.id)
      town.ailing = citizens.filter(person => person.ill > 0).length
      const grown = citizens.filter(person => person.job !== 'child')
      town.thinker = grown[Math.floor(town.age / 7) % Math.max(1, grown.length)]?.name
      this.rule(town, citizens, nature.news)
      const rite = this.pray(town, calendar)
      if (rite) {
        nature.news.push(rite)
      }
      this.wear(town, calendar, Math.max(0, 1 - citizens.length / Math.max(1, town.people)))
    }
    const society = this.people.advance(calendar, { ...land, wildlife: this.animals() })
    society.merged?.forEach(union => this.folk.migrate(union.from, union.into))
    const deeds = this.folk.advance(seconds, land, this.people.settlements(), this.ecosystem.animals(), this.night, this.moment, rate)
    this.people.settlements().forEach(town => {
      town.parched = deeds.parched.includes(town.id) ? (town.parched ?? 0) + calendar : 0
    })
    this.recall(deeds.marks, land, calendar, nature.news)
    this.camp(deeds.huddled, seconds, nature.news)
    deeds.worn.forEach(id => {
      const town = this.town(id)
      if (town) {
        town.tools = Math.max(knows(town, 'metal') ? 0 : TOOL_FLOOR, (town.tools ?? 1) - TOOL_WEAR)
      }
    })
    deeds.mended.forEach(id => {
      const town = this.town(id)
      if (town) {
        town.tools = Math.min(1, (town.tools ?? 1) + TOOL_MENDING)
      }
    })
    this.people.settlements().forEach(town => {
      town.cistern = Math.min(town.people * CISTERN_DEPTH, (town.cistern ?? 0) + (land.rain ?? 0) * seconds * town.people * CATCHING)
    })
    deeds.traded.forEach(trip => {
      const story = this.people.caravan(trip.from, trip.to)
      if (story) {
        nature.news.push(story)
      }
    })
    deeds.cistern.forEach(id => {
      const town = this.town(id)
      if (town) {
        town.cistern = Math.max(0, (town.cistern ?? 0) - DRAUGHT)
      }
    })
    deeds.helped.forEach(id => {
      const town = this.town(id)
      if (town) {
        town.helped = (town.helped ?? 0) + 1
      }
    })
    deeds.hay.forEach(cut => {
      const town = this.town(cut.town)
      if (town) {
        town.hay = Math.min(town.people * HAY_LIMIT, (town.hay ?? 0) + cut.amount * rate)
      }
    })
    deeds.reaped.forEach(cut => {
      const load = this.people.reap(cut.town, cut)
      if (load > 0) {
        this.folk.give(cut.person, load)
      }
    })
    new Set(deeds.fell).forEach(id => {
      const town = this.people.settlements().find(candidate => candidate.id === id)
      const text = town && `${town.name}: люди заболели, зараза пришла от животных`
      if (town && text && !town.log.includes(text)) {
        town.log = [text, ...town.log].slice(0, 6)
        nature.news.push({ text, topic: 'disease', point: { x: town.x, z: town.z } })
      }
    })
    this.cut = this.cut.filter(stump => (stump.age += seconds) < ROT)
    deeds.felled.forEach(point => this.fell(point))
    deeds.scouted.forEach(sight => this.people.explore(sight.town, sight, { ...land, wildlife: this.animals() }))
    deeds.doused.forEach(point => this.people.quench(point))
    deeds.caught.forEach(id => this.ecosystem.take(id))
    deeds.fed.forEach(id => this.ecosystem.feed(id, 0.5))
    deeds.food.forEach(item => this.people.deliver(item.town, item.amount, 0))
    deeds.wood.forEach(item => this.people.deliver(item.town, 0, item.amount))
    deeds.built.forEach(site => this.people.raise(site, calendar * 0.05))
    const farm = husbandry(calendar, this.people.settlements(), this.ecosystem, this.random, land.season === WINTER)
    farm.food.forEach(item => this.people.deliver(item.town, item.amount, 0))
    farm.manure.forEach(item => this.people.fertilise(item.town, item.amount))
    deeds.departed.forEach(id => this.people.depart(id))
    this.bury(deeds.died)
    this.pollinate(seconds)
    const mourning = deeds.lost.flatMap(gone => this.people.mourn(gone.town, gone.name, gone) ?? [])
    return {
      founded: society.founded,
      destroyedHouses: society.destroyedHouses,
      lostAnimals: nature.lost,
      dams: nature.dams,
      grazed: nature.grazed,
      fertilized: nature.fertilized,
      seeded: nature.seeded,
      felled: [...society.felled, ...deeds.felled],
      ploughed: society.ploughed,
      slides: society.slides,
      levees: society.levees,
      canals: society.canals,
      mined: society.mined,
      pollution: society.pollution,
      doused: deeds.doused,
      news: [...nature.news, ...society.news, ...farm.news, ...mourning, ...this.vows.splice(0)],
    }
  }
}
