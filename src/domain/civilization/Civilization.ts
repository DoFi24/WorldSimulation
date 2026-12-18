import { FAILED, harvestOf, LEAN, woodlandAround, woodPoints } from './pressure'
import { DEPOSIT_REACH, MINERALS, nearestSource, seedDeposits, type Deposit, type Mineral } from './deposits'
import { areaShare } from '../world/WorldSize'
import type { Topic } from '../chronicle/Chronicle'
import type { DeathCause } from '../people/death'
import { villageName } from '../people/names'
import { DISCOVERIES, discoveryOf, type DiscoveryId } from '../knowledge/discoveries'
import { beginnings, eraOf, forget, former, inherited, knows, study, suited, temperament } from '../knowledge/learning'
import { rollSpell, SPELLS, type Spell } from '../climate/Spell'
import { Grid } from '../life/Grid'
import type { Impact, Land, LandSample, News, Point } from '../life/Land'
import { calendarInfo, YEAR_SECONDS } from '../time/Calendar'
import type { Random } from '../world/noise'
import { barracksOf, drillOf, workshopOf, fieldSitesOf, forgeOf, gardenSitesOf, isCity, kilnOf, lotsOf, penOf, orient, graveGround, terrainAt, type Lot } from './layout'
import { studious, trusting } from './chief'
import { customFor } from './customs'
import { placeAt, PLACES, remember } from './exploration'
import { bond, NEIGHBOURHOOD, relate, stanceOf, tieOf } from './relations'
import { findRoute } from './routes'
import { crowdOf, HALLOWED, foreign, reachTo, walked } from './works'
import { situationOf } from './situation'
import { Fortifier, LODE } from './fortifier'

export * from './settlement'
import type { Canal, CivilizationReport, Flow, Levee, Field, Highway, House, Relic, Rumour, Settlement, Site } from './settlement'
import { RANKS } from './settlement'
import { garrison, hamlet, rampart, workshop } from './stature'
import { behind, FLEET, Sea, seaSide, type SeaState, type Side, type Voyage } from './sea'

const THOUGHT = 2
const FORAGERS = 14
const FORAGING = 0.035
const GARDEN = 0.045
const GARDENS = 8
const GREATNESS = [15, 45, 250, 700]
const URBAN: [DiscoveryId, number][] = [['irrigation', 6], ['manure', 3], ['plough', 6], ['well', 8], ['boiling', 4], ['stone', 8], ['wheel', 6], ['records', 7], ['metal', 10], ['cellar', 3], ['barter', 3], ['brick', 5], ['paving', 4], ['walls', 3], ['healer', 3], ['baths', 3], ['school', 3], ['market', 5]]
const GAINS: [DiscoveryId, number][] = [['calendar', 1.1], ['watermill', 1.1], ['plough', 1.25]]
const ROT = 0.001
const LARDER = 6
const SPOILAGE = [1, 1.5, 1, 0.4]
const FEAST = 60
const SETTLERS = 40
const MERGING = 320
const ADJOINING = 30
const DISTRICT = 12
const DISTRICTS = 3
const UNION_DISTRICTS = 6
const APART_FROM_HOUSES = 110
const MENDING = YEAR_SECONDS / 4
const NOTABLE_FALL = 5
const NOTABLE_SHARE = 20
const PLENTIFUL = 12
const FERTILITY = 0.26 / YEAR_SECONDS
const HOMECOMERS = 6 / YEAR_SECONDS
const SCANT = 0.4
const AQUEDUCT = [220, 300, 400]
const BUILDING = 0.5
const RETRY = 60
const THRONG = 150
const PESTILENCE = 0.0006
const PLAGUE = 0.08
const FAMINE = 0.0012
const FELLING = 1 / 8000
const WOODED_REST = YEAR_SECONDS / 4
const RIVALRY = 0.00002
const CURING = 0.5
const HIGH_WATER = 0.12
const DROWNING = 0.2
const RIVER_REACH = 420
const WATER_GRUDGE = 0.004
const DROWNED_CROP = 0.004
const SILT_SPRING = 0.0012
const SILT_SUMMER = 0.0004
const WORST_BLOW = 0.3
const FLOODED_PIT = 0.4
const SICK_SEASON = YEAR_SECONDS / 4
const FADED = 0.0005
const SPREAD = 0.003
const SHUT = 0.15
const GOSSIP = 0.02
const STREAM_LIFE = 240
const CARAVAN_TRUST = 0.03
const CARAVAN_SPARE = 4
const CARAVAN_LOAD = 12
const SLAUGHTER = 0.8
const LEAN_HAY = 0.3
const SALTING = 400
const WARY = 0.6
const RUMOUR_TIME = 600
const AID = 2
const CARRIED_SHARE = 0.7
const DOWNPOUR = 0.0008
const SLIDE_RATE = 0.0008
const BARE_HILL = 0.25
const STEEP_HOUSE = 0.2
const WASHING = 0.0002
const DRY_WASH = 0.25
const YOUNG_PEOPLE = 40
const YOUNG_YEARS = 10
const YOUNG_SHIELD = 0.3
const HAMLET_RESERVE = 4
const HAMLET = 6
const HOLLOW = 2.5
const CRUMBLING = YEAR_SECONDS / 8
const SITES = 12
const HAULING = YEAR_SECONDS / 4
const CART_SHARE = 0.7
const BUSIEST = 8
const FADING = 1 / (YEAR_SECONDS * 2)
const CARRIED: Record<Mineral, string> = { ore: 'руду', clay: 'глину', salt: 'соль' }
const ROAD_REST = YEAR_SECONDS / 4
const SCOUTED = 640
const CROWDING_CAP = 2
const SPARED = YEAR_SECONDS * 4
const MILDEST = 0.25
const SETTLEMENT_LIMIT = 9
const FEWEST_SETTLEMENTS = 3
const RESURVEY = 30
const CARRIAGE = 90
const RELIC_YEARS = 3000
const DROWNED = 0.4
const SPRING = 0
const AUTUMN = 2
const WINTER = 3
const RIPENING = 200
const REAPING = 320
const HARVEST = 100
const RESERVE = 9
const SHEAF = 0.2
const SETBACK = 40
const FREEBOARD = 2
const EXHAUSTED = 0.25
const RECOVERED = 0.8
const FREEZING = -2
const HARDSHIP = 10
const SPARKS = 16
const SUBSIDENCE = 3
const CLEARING = 60
const QUIET = YEAR_SECONDS
const TIMBER = { shock: 0.75, wind: 1, bury: 1, ash: 0.7 }
const MASONRY = { shock: 1.35, wind: 0.35, bury: 0.8, ash: 0.35 }
const CAUSES = { shock: 'удар и тряска', wind: 'ураганный ветер', bury: 'обвал', ash: 'пепел и раскалённые газы' }
const MARGIN = 120
const UNION_REACH = 360
const UNION_TIE = 0.6
const UNION_PARTNERS = 2
const UNION_PEOPLE = 150
const UNION_RANK = 2
const UNION_MEMORY = 8
const PARCHED_FIELD = 0.3
const WATERED_FIELD = 0.85
const DAMP_FIELD = 0.55
const FROSTED_FIELD = 0.5
const PARCHED_WILDS = 0.45
const FROSTED_WILDS = 0.6
const HUNGRY_COLD = 1.25
const SETTLING_YEARS = 6
const STORE = 20
const YOUNG_STORE = 26
const TERRITORY = 230
const ROOMY = 250
const SETTLED = YEAR_SECONDS * 2
const KINDRED = 0.15
const HOSTILE = -0.2
const OVERPOWER = 1.2
const CONQUEST = 0.004
const RIVALS = 0.00008
const SURVIVORS = 0.7
const DWINDLED_CITY = 60
const REJOICING = 90
const FOUL = 0.35
const BRACKISH = 0.3
const CREST_ABOVE_FLOOD = 0.6
const DIKE_SETBACK = 22
const DIKE_HALF = 30
const DIKE_STEP = 6
const CANDIDATES = 12
const INTAKE_DEPTH = 0.3
const BED_BELOW_FIELD = 0.1
const MIN_FALL = 0.001
const MOST_FALL = 0.03
const MOST_CUT = 4
export const MINE_DEPTH = 10
export const MINE_CUT = 0.011
const SEARCHES = 600
const PIPING = 100
const OUTFALL = 0.01
const INSPECTION = YEAR_SECONDS / 2
const CLOGGED = 0.03
const CREW = 20
const FED_UP = YEAR_SECONDS
const FAMISHED = YEAR_SECONDS / 2
const ROOTED = YEAR_SECONDS * 5
const MOVABLE = 25
const WATERSIDE = 60
const EXILES = 20
const SCARCE = 3
const WARPATH = 360
const DAMMING = 120
const SEWERING = 150
const BANK = 22
const ASHORE = 200

export class Civilization {
  private towns: Settlement[] = []
  private created = 0
  private left: Relic[] = []
  private clock = 0
  private flows: Flow[] = []
  private season = 0
  private pending: News[] = []
  private minerals: Deposit[] | null = null
  private readonly works = new Fortifier(() => this.towns, () => this.minerals ?? [])
  private harvest = 1
  private sky: Spell = 'calm'
  private sites: Site[] = []
  private taken: { stamp: number; homes: Grid<Point>; fields: Grid<Point>; mills: Grid<Point> } | null = null
  
  private limit = SETTLEMENT_LIMIT
  
  private readonly overseas: Sea
  
  constructor(private readonly random: Random) {
    this.overseas = new Sea(random)
  }
  
  coast(): Side | null {
    return this.overseas.side()
  }
  
  voyages(): readonly Voyage[] {
    return this.overseas.voyages()
  }
  
  standing(people: number): number {
    return this.overseas.standing(people)
  }
  
  expanse(plotMeters: number): void {
    this.limit = Math.max(FEWEST_SETTLEMENTS, Math.round(SETTLEMENT_LIMIT * areaShare(plotMeters)))
  }
  
  capacity(): number {
    return this.limit
  }
  
  settlements(): readonly Settlement[] {
    return this.towns
  }
  
  houses(): House[] {
    return this.towns.flatMap(town => town.houses)
  }
  
  fields(): Field[] {
    return this.towns.flatMap(town => town.fields)
  }
  
  mills(): Point[] {
    return this.towns.flatMap(town => town.mills)
  }
  
  boats(): Point[] {
    return this.towns.flatMap(town => town.boats)
  }
  
  industry(): number {
    return this.towns.filter(town => knows(town, 'metal')).length
  }
  
  roads(): Highway[] {
    return this.towns.flatMap(town => {
      const parent = this.neighbourOf(town)
      return parent ? [{ from: parent, to: town, path: town.route?.path ?? [] }] : []
    })
  }
  
  population(): number {
    return Math.round(this.towns.reduce((sum, town) => sum + town.people, 0))
  }
  
  deposits(): readonly Deposit[] {
    return this.minerals ?? []
  }
  
  streams(): readonly Flow[] {
    this.flows = this.flows.filter(flow => this.clock - flow.born < STREAM_LIFE)
    return this.flows
  }
  
  relics(): readonly Relic[] {
    return this.left
  }
  
  harvestQuality(): number {
    return this.harvest
  }
  
  spell(): Spell {
    return this.sky
  }
  
  snapshot(): { towns: Settlement[]; created: number; relics?: Relic[]; deposits?: Deposit[]; harvest?: number; sites?: Site[]; spell?: Spell; sea?: SeaState } {
    return structuredClone({ sea: this.overseas.snapshot(), towns: this.towns, created: this.created, relics: this.left, deposits: this.minerals ?? undefined, harvest: this.harvest, sites: this.sites, spell: this.sky })
  }
  
  restore(state: { towns: Settlement[]; created: number; relics?: Relic[]; deposits?: Deposit[]; harvest?: number; sites?: Site[]; spell?: Spell; sea?: SeaState }): void {
    this.overseas.restore(state.sea)
    const copy = structuredClone(state)
    this.sites = copy.sites ?? []
    this.harvest = copy.harvest ?? 1
    this.sky = copy.spell ?? 'calm'
    this.minerals = copy.deposits ?? null
    this.towns = copy.towns.map(town => ({ ...town, palisade: town.palisade ?? false, houses: town.houses.map(house => ({ ...house, built: house.built ?? 1 })) }))
    this.created = copy.created
    this.left = copy.relics ?? []
  }
  
  clear(): void {
    this.towns = []
    this.created = 0
    this.left = []
    this.minerals = null
    this.harvest = 1
    this.sky = 'calm'
    this.sites = []
    this.overseas.restore()
  }
  
  deliver(id: number, food: number, wood: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.food += food
      town.wood += wood
    }
  }
  
  raise(site: Point, amount: number): void {
    for (const town of this.towns) {
      const house = town.houses.find(candidate => candidate.built < 1 && Math.hypot(candidate.x - site.x, candidate.z - site.z) < 10)
      if (house) {
        house.built = Math.min(1, house.built + amount)
        return
      }
    }
  }
  
  caravan(fromId: number, toId: number): News | null {
    const from = this.towns.find(candidate => candidate.id === fromId)
    const to = this.towns.find(candidate => candidate.id === toId)
    if (!from || !to) {
      return null
    }
    const before = stanceOf(from, to)
    bond(from, to, CARAVAN_TRUST * trusting(from) * trusting(to))
    const [rich, poor] = from.food / Math.max(1, from.people) > to.food / Math.max(1, to.people) ? [from, to] : [to, from]
    if (rich.food > rich.people * CARAVAN_SPARE && poor.food < poor.people * CARAVAN_SPARE) {
      const load = Math.min(CARAVAN_LOAD, rich.food - rich.people * CARAVAN_SPARE)
      rich.food -= load
      poor.food += load
    }
    if (before === 'friend' || stanceOf(from, to) !== 'friend') {
      return null
    }
    const text = `Обоз из «${from.name}» дошёл до «${to.name}»: теперь они друзья`
    from.log = [text, ...from.log].slice(0, 6)
    to.log = [text, ...to.log].slice(0, 6)
    return { text, topic: 'growth', point: { x: to.x, z: to.z } }
  }
  
  mourn(id: number, name: string, point: Point): News | null {
    const town = this.towns.find(candidate => candidate.id === id)
    if (!town) {
      return null
    }
    town.people = Math.max(0, town.people - 1)
    town.graves = (town.graves ?? 0) + 1
    town.losses = (town.losses ?? 0) + 1
    const raising = !town.palisade && knows(town, 'palisade')
    town.palisade ||= raising
    const text = raising ? `${town.name}: хищник унёс человека — ${name}. Люди ставят частокол` : `${town.name}: хищник унёс человека — ${name}`
    town.log = [text, ...town.log].slice(0, 6)
    return { text, topic: 'conflict', point: { x: point.x, z: point.z } }
  }
  
  advance(seconds: number, land: Land): CivilizationReport {
    const report: CivilizationReport = { founded: 0, destroyedHouses: 0, felled: [], ploughed: [], levees: [], canals: [], mined: [], pollution: [], news: this.pending.splice(0) }
    this.clock += seconds
    const before = this.season
    this.season = land.season ?? calendarInfo({ elapsed: this.clock }).seasonIndex
    if (before === AUTUMN && this.season === WINTER) {
      this.towns.forEach(town => {
        this.celebrate(town, report)
        this.stockUp(town, report)
      })
    }
    if (before !== this.season) {
      this.towns.forEach(town => this.observe(town, before, this.season, report))
    }
    if (before === WINTER && this.season === SPRING) {
      this.foretell(report)
    }
    if (before !== this.season && (this.season === SPRING || this.season === WINTER)) {
      this.turn(report)
    }
    this.minerals ??= seedDeposits(land)
    this.quarry(seconds, land, report)
    for (const town of this.towns) {
      town.age += seconds
      town.traffic = town.traffic ? Math.max(0, town.traffic - seconds * FADING) : town.traffic
      town.houses.forEach(house => (house.built = Math.min(1, house.built + seconds * 0.006)))
      this.mend(town, seconds)
      this.suffer(town, land, report)
      this.retreat(town, land, report)
      this.burn(town, seconds, land, report)
      this.sink(town, land, report)
      this.clearRuins(town, seconds)
      this.till(town, seconds, land)
      this.inundate(town, seconds, land, report)
      this.farm(town, seconds, land)
      this.weather(town, seconds, land, report)
      this.drink(town, seconds, land, report)
      this.hew(town, seconds, land, report)
      this.fester(town, seconds)
      this.wither(town, seconds, report)
      this.live(town, seconds, land, report)
      this.forage(town, land, report)
      this.migrateAway(town, seconds, land, report)
      this.ponder(town, seconds, land, report)
      this.practise(town, seconds, land, report)
    }
    this.overseas.advance(seconds, land, this.towns, report.news)
    this.merge(report)
    this.unite(report)
    this.contest(seconds, land, report)
    this.demote(report)
    this.survey(land)
    this.contagion(seconds, report)
    this.gossip(seconds, report)
    this.trade(seconds)
    this.quarrel(seconds, report)
    this.divert(seconds, land, report)
    this.flock(seconds, land)
    report.news.push(...relate(this.towns, seconds, this.random))
    this.abandon(report)
    this.left = this.left.filter(relic => {
      relic.age += seconds
      return relic.age < RELIC_YEARS
    })
    this.migrate(seconds, land, report)
    if (this.towns.length === 0 && this.random() < seconds * 0.3) {
      this.found(land, null, null, report)
    }
    this.works.fortify(land)
    return report
  }
  
  explore(id: number, point: Point, land: Land): News | null {
    const town = this.towns.find(candidate => candidate.id === id)
    const found = town && placeAt(point, land, this.towns)
    const places = found && remember(town.places ?? [], found)
    if (!town || !found || !places) {
      return null
    }
    town.places = places
    const text = `${town.name}: разведчик нашёл ${PLACES[found.kind]}`
    town.log = [text, ...town.log].slice(0, 6)
    const news: News = { text, topic: 'migration', point: { x: found.x, z: found.z } }
    this.pending.push(news)
    return news
  }
  
  tie(first: number, second: number, change: number): void {
    const a = this.towns.find(town => town.id === first)
    const b = this.towns.find(town => town.id === second)
    if (a && b) {
      bond(a, b, change)
    }
  }
  
  outbreak(id: number, share: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      this.sicken(town, share * this.ward(town))
    }
  }
  
  insight(id: number): boolean {
    const town = this.towns.find(candidate => candidate.id === id)
    if (!town) {
      return false
    }
    town.knowledge ??= former(town.tech)
    const known = new Set(town.knowledge.known)
    const open = DISCOVERIES.filter(item => !known.has(item.id) && item.requires.every(needed => known.has(needed)))
    const tried = town.knowledge.trials
    const next = [...open].sort((a, b) => (tried[b.id] ?? 0) - (tried[a.id] ?? 0))[(tried[open[0]?.id ?? 'garden'] !== undefined ? 0 : Math.floor(this.random() * open.length))]
    if (!next) {
      return false
    }
    town.knowledge.known.push(next.id)
    delete tried[next.id]
    const report: CivilizationReport = { founded: 0, destroyedHouses: 0, felled: [], ploughed: [], levees: [], canals: [], mined: [], pollution: [], news: this.pending }
    this.adopt(town, next.id, report)
    return true
  }
  
  newcomers(id: number, count: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.people += count
      this.insight(id)
    }
  }
  
  split(id: number): boolean {
    const town = this.towns.find(candidate => candidate.id === id)
    if (!town || this.towns.length >= this.limit) {
      return false
    }
    town.splitting = true
    return true
  }
  
  blight(id: number, share: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.fields.forEach(field => (field.crop = (field.crop ?? 0) * (1 - share * 0.9)))
      town.food *= 1 - share * 0.4
    }
  }
  
  windfall(id: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.food = Math.max(town.food, Math.min(this.barn(town) * 1.2, town.food + town.people * 8))
    }
  }
  
  quench(point: Point): void {
    for (const house of this.towns.flatMap(town => town.houses)) {
      if (house.fire && Math.hypot(house.x - point.x, house.z - point.z) < 12) {
        house.fire = Math.max(0, house.fire - 0.3)
      }
    }
  }
  
  impact(impact: Impact): number {
    let fallen = 0
    for (const town of this.towns) {
      if (impact.kind === 'ash') {
        this.smother(town, impact)
      }
      const wrecked: House[] = []
      for (const house of town.houses) {
        const gap = Math.hypot(house.x - impact.x, house.z - impact.z)
        if (gap >= impact.radius) {
          continue
        }
        const frail = house.stone ? MASONRY[impact.kind] : TIMBER[impact.kind]
        house.damage = (house.damage ?? 0) + impact.force * frail * (1 - (gap / impact.radius) * 0.5) * this.mercy(town)
        if (house.damage >= 1) {
          wrecked.push(house)
        }
      }
      fallen += wrecked.length
      const notable = wrecked.length >= NOTABLE_FALL || wrecked.length * NOTABLE_SHARE >= town.houses.length
      this.collapse(town, wrecked)
      if (wrecked.length > 0 && notable && this.alarming(town)) {
        this.pending.push({ text: `${town.name}: ${CAUSES[impact.kind]} — рухнуло домов: ${wrecked.length}`, topic: 'destroyed', point: { x: town.x, z: town.z } })
        town.log = [this.pending.at(-1)!.text, ...town.log].slice(0, 6)
      }
    }
    return fallen
  }
  
  private smother(town: Settlement, { x, z, radius }: Impact): void {
    for (const field of town.fields) {
      if (Math.hypot(field.x - x, field.z - z) < radius) {
        field.crop = 0
        field.soil = 1
      }
    }
    town.gardens = town.gardens?.filter(garden => Math.hypot(garden.x - x, garden.z - z) >= radius)
  }
  
  private mercy(town: Settlement): number {
    return town.people < YOUNG_PEOPLE && this.clock < YOUNG_YEARS * YEAR_SECONDS ? YOUNG_SHIELD : 1
  }
  
  private mend(town: Settlement, seconds: number): void {
    for (const house of town.houses) {
      if (house.damage && !house.fire) {
        house.damage = Math.max(0, house.damage - seconds / MENDING)
      }
    }
  }
  
  private alarming(town: Settlement): boolean {
    if (town.warned !== undefined && town.age - town.warned < QUIET) {
      return false
    }
    town.warned = town.age
    return true
  }
  
  private collapse(town: Settlement, wrecked: House[]): void {
    if (wrecked.length === 0) {
      return
    }
    town.houses = town.houses.filter(house => !wrecked.includes(house))
    town.ruins = [...(town.ruins ?? []), ...wrecked.map(house => ({ x: house.x, z: house.z, stone: house.stone ?? false, age: 0 }))].slice(-30)
    this.cull(town, Math.min(wrecked.length * 2, town.people * WORST_BLOW), 'стихия')
  }
  
  private burn(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const rain = land.rain ?? 0
    const wind = land.wind ?? { x: 0, z: 0 }
    const strength = Math.hypot(wind.x, wind.z)
    const gutted: House[] = []
    for (const house of town.houses) {
      if (!house.fire || house.fire <= 0) {
        continue
      }
      house.fire = Math.min(1, house.fire + seconds * (0.05 - rain * 0.5))
      if (house.fire <= 0) {
        house.fire = 0
        continue
      }
      house.damage = (house.damage ?? 0) + seconds * house.fire * (house.stone ? 0.03 : 0.12)
      if (house.damage >= 1) {
        gutted.push(house)
      }
      for (const other of town.houses) {
        const dx = other.x - house.x
        const dz = other.z - house.z
        const gap = Math.hypot(dx, dz)
        if (other === house || (other.fire ?? 0) > 0 || gap > SPARKS || rain > 0.3) {
          continue
        }
        const down = strength > 0 ? (dx * wind.x + dz * wind.z) / (gap * strength) : 0
        const carried = Math.max(0, 0.15 + down * Math.min(1, strength) * 1.2) * (knows(town, 'firebreak') ? 0.35 : 1)
        if (this.random() < seconds * 0.25 * carried * (other.stone ? 0.2 : 1)) {
          other.fire = 0.3
        }
      }
    }
    if (gutted.length > 0) {
      report.destroyedHouses += gutted.length
      this.collapse(town, gutted)
      town.burnt = (town.burnt ?? 0) + gutted.length * 0.5
      this.tell(town, `${town.name}: пожар уничтожил дом`, 'destroyed', report)
    }
  }
  
  private retreat(town: Settlement, land: Land, report: CivilizationReport): void {
    if (land.sample(town.x, town.z).water <= DROWNED) {
      return
    }
    const site = this.around(town, 30, 150, 40, point => this.dry(point, land) && !this.shoreside(point, land, SETBACK))
    if (!site) {
      return
    }
    town.x = site.x
    town.z = site.z
    town.axis = orient(site, land)
    town.route = undefined
    this.tell(town, `${town.name}: площадь затопило, центр деревни переносят выше`, 'dam', report)
  }
  
  private firm(spot: LandSample): number {
    return spot.height - spot.snow - (spot.ice ?? 0)
  }
  
  private sink(town: Settlement, land: Land, report: CivilizationReport): void {
    const undermined = town.houses.filter(house => house.ground !== undefined && !house.stilted && Math.abs(this.firm(land.sample(house.x, house.z)) - house.ground) > SUBSIDENCE)
    if (undermined.length === 0) {
      return
    }
    report.destroyedHouses += undermined.length
    this.collapse(town, undermined)
    if (!this.alarming(town)) {
      return
    }
    this.tell(town, `${town.name}: земля ушла из-под домов`, 'destroyed', report)
  }
  
  private clearRuins(town: Settlement, seconds: number): void {
    town.ruins = town.ruins?.filter(ruin => {
      ruin.age += seconds
      if (ruin.age < CLEARING) {
        return true
      }
      town.wood += ruin.stone ? 0.2 : 0.5
      return false
    })
  }
  
  lose(id: number, amount: number, cause: DeathCause): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      this.cull(town, amount, cause)
    }
  }
  
  private cull(town: Settlement, amount: number, cause: DeathCause): void {
    const lost = Math.min(town.people, amount)
    town.people -= lost
    town.graves = (town.graves ?? 0) + lost
    town.toll = { ...town.toll, [cause]: (town.toll?.[cause] ?? 0) + lost }
  }
  
  depart(id: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.graves = (town.graves ?? 0) + 1
      town.people = Math.max(0, town.people - 1)
    }
  }
  
  reap(id: number, site: Point): number {
    const town = this.towns.find(candidate => candidate.id === id)
    const field = town?.fields.find(candidate => (candidate.crop ?? 0) > 0 && Math.hypot(candidate.x - site.x, candidate.z - site.z) < 10)
    if (!town || !field) {
      return 0
    }
    const cut = Math.min(field.crop!, SHEAF)
    field.crop = field.crop! - cut
    return cut * this.bounty(town, field)
  }
  
  private barn(town: Settlement): number {
    const stores: [DiscoveryId, number][] = [['preserving', 1.3], ['cellar', 1.3], ['pottery', 1.1], ['records', 1.1]]
    const cave = town.places?.some(place => place.kind === 'cave') ? 1.2 : 1
    return stores.reduce((size, [id, gain]) => size * (knows(town, id) ? gain : 1), (town.people * (this.settling() ? YOUNG_STORE : STORE) + 40) * cave * (town.hall ? 1.3 : 1))
  }
  
  private bounty(town: Settlement, field: Field): number {
    const tools = 1 + town.mills.length * 0.04 + (knows(town, 'metal') ? 0.2 : 0)
    return GAINS.reduce((yielded, [id, gain]) => yielded * (knows(town, id) ? gain : 1), HARVEST * (0.45 + (field.soil ?? 1) * 0.65) * tools * this.harvest * this.parching(town, field))
  }
  
  private farm(town: Settlement, seconds: number, land: Land): void {
    for (const field of town.fields) {
      const crop = field.crop ?? 0
      if (field.fallow || this.season === WINTER) {
        field.crop = 0
      } else if (this.season === SPRING && crop === 0) {
        field.crop = this.random() < seconds * (knows(town, 'calendar') ? 0.06 : 0.03) ? 0.05 : 0
      } else if (crop > 0 && this.season !== AUTUMN) {
        field.crop = Math.min(1, crop + (seconds / RIPENING) * this.yieldOf(town, field, land))
      } else if (crop > 0) {
        const cut = Math.min(crop, seconds / REAPING)
        field.crop = crop - cut < 0.01 ? 0 : crop - cut
        town.food = Math.min(this.barn(town), town.food + cut * this.bounty(town, field))
      }
    }
  }
  
  fertilise(id: number, amount: number): void {
    const town = this.towns.find(candidate => candidate.id === id)
    if (town) {
      town.manure = knows(town, 'manure') ? Math.min(40, (town.manure ?? 0) + amount) : 0
    }
  }
  
  private inundate(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const drowned = town.fields.filter(field => land.sample(field.x, field.z).water > DROWNING)
    if (drowned.length === 0 || town.fields.length === 0) {
      return
    }
    const growing = this.season !== WINTER && this.season !== SPRING
    let lost = 0
    for (const field of drowned) {
      const crop = field.crop ?? 0
      if (growing && crop > 0) {
        const spoiled = Math.min(crop, seconds * DROWNED_CROP)
        field.crop = crop - spoiled
        lost += spoiled
      }
      field.soil = Math.min(1, (field.soil ?? 1) + seconds * (growing ? SILT_SUMMER : SILT_SPRING))
    }
    const share = drowned.length / town.fields.length
    const stamp = Math.floor(this.clock / YEAR_SECONDS) * 4 + this.season
    if (share < 0.25 || town.inundated === stamp) {
      return
    }
    town.inundated = stamp
    const at = drowned[0]
    this.tell(town, growing && lost > 0 ? `${town.name}: разлив затопил поля, посевы гибнут` : `${town.name}: половодье залило поля, на них останется ил`, 'flood', report, at)
  }
  
  private till(town: Settlement, seconds: number, land: Land): void {
    const dung = Math.min(1, (town.manure ?? 0) / 10)
    town.manure = Math.max(0, (town.manure ?? 0) - seconds * 0.05)
    for (const field of town.fields) {
      const soil = field.soil ?? 1
      if (field.fallow) {
        field.soil = Math.min(1, soil + seconds * (0.001 + dung * 0.0015))
        field.fallow = field.soil < RECOVERED
        continue
      }
      const salted = land.sample(field.x, field.z).foul ?? 0
      field.slope ??= this.slope(field, land)
      const washed = seconds * WASHING * field.slope * ((land.rain ?? 0) > 0 ? 1 : DRY_WASH)
      const sown = (field.crop ?? 0) > 0 ? 1 : 0
      field.soil = Math.max(0, Math.min(1, soil - washed - seconds * (sown * 0.0005 + salted * 0.0025 - dung * 0.00025)))
      field.fallow = field.soil < EXHAUSTED
    }
  }
  
  private weather(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const temperature = land.sample(town.x, town.z).temperature
    if (temperature >= FREEZING) {
      town.chill = 0
      return
    }
    const needed = town.houses.length * seconds * 0.008 * (2 - (town.woodland ?? 1)) * Math.min(2, (FREEZING - temperature) / 10) * (knows(town, 'wool') ? 0.6 : 1) * (town.places?.some(place => place.kind === 'cave') ? 0.8 : 1) * (this.sky === 'winter' ? 2 : 1)
    if (town.wood >= needed) {
      town.wood -= needed
      town.chill = 0
      return
    }
    town.wood = 0
    const before = town.chill ?? 0
    town.chill = before + seconds
    this.cull(town, town.people * 0.004 * seconds, 'холод')
    if (before < HARDSHIP && town.chill >= HARDSHIP) {
      this.tell(town, `${town.name}: дрова кончились, люди мёрзнут и болеют`, 'disease', report)
    }
  }
  
  private drink(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const source = town.conduit?.from ?? this.freshWater(town, land) ?? this.nearWater(town, land)
    const foul = source ? (land.sample(source.x, source.z).foul ?? 0) : 0
    if (foul < FOUL) {
      town.tainted = 0
      return
    }
    const before = town.tainted ?? 0
    town.tainted = before + seconds
    const guard = (knows(town, 'spring') ? 0.6 : 1) * (knows(town, 'well') ? 0.4 : 1) * (knows(town, 'boiling') ? 0.4 : 1) * (knows(town, 'herbs') ? 0.7 : 1)
    this.cull(town, town.people * 0.005 * foul * guard * seconds, 'болезнь')
    if (before < HARDSHIP && town.tainted >= HARDSHIP) {
      this.tell(town, `${town.name}: вода отравлена, в деревне болезни`, 'disease', report)
    }
  }
  
  private freshWater(town: Point, land: Land, radii = [40, 70, 100, 140, 180]): Point | null {
    for (const radius of radii) {
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6
        const point = { x: town.x + Math.cos(angle) * radius, z: town.z + Math.sin(angle) * radius }
        const spot = land.sample(point.x, point.z)
        if (spot.water > 0.3 && (spot.foul ?? 0) < FOUL && (spot.salt ?? 0) < BRACKISH) {
          return point
        }
      }
    }
    return null
  }
  
  private waterside(land: Land, centre: Point, near: number, far: number, free: (point: Point) => boolean): Point | null {
    return this.around(centre, near, far, SEARCHES, point => free(point) && this.freshWater(point, land, [WATERSIDE / 2, WATERSIDE]) !== null)
  }
  
  private forage(town: Settlement, land: Land, report: CivilizationReport): void {
    if (town.food >= town.people * SCARCE || town.age < YEAR_SECONDS) {
      return
    }
    town.knowledge ??= former(town.tech)
    const grazers = (land.wildlife ?? []).some(animal => (animal.kind === 'mouflon' || animal.kind === 'aurochs') && Math.hypot(animal.x - town.x, animal.z - town.z) < 320)
    const next: DiscoveryId | null = !knows(town, 'garden') ? 'garden' : grazers && !knows(town, 'herding') ? 'herding' : null
    if (next) {
      town.knowledge.known.push(next)
      this.adopt(town, next, report)
    }
  }
  
  private migrateAway(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    town.starved = town.hungry ? (town.starved ?? 0) + seconds : 0
    const poisoned = (town.tainted ?? 0) > FED_UP || (town.parched ?? 0) > FED_UP / 12
    if (town.hall || town.houses.length >= MOVABLE || (!poisoned && town.starved < FAMISHED) || (town.uprooted !== undefined && town.age - town.uprooted < ROOTED)) {
      return
    }
    town.uprooted = town.age
    const free = (point: Point) => this.vacant(point, land, town)
    const site = this.waterside(land, town, 160, 500, free) ?? this.around(town, 200, 500, 60, free)
    if (!site) {
      return
    }
    const axis = orient(site, land)
    const terrain = terrainAt(site, land)
    const first = lotsOf({ ...site, axis, terrain }).find(lot => this.buildable(lot, land))
    if (!first) {
      return
    }
    this.flows.push({ from: { x: town.x, z: town.z }, to: { x: site.x, z: site.z }, size: town.people, born: this.clock, kind: 'move' })
    this.desert(town)
    Object.assign(town, { x: site.x, z: site.z, axis, terrain, tainted: 0, parched: 0, hungry: false, starved: 0, wall: undefined, shape: undefined, weir: undefined, sewer: undefined, port: undefined, penSite: undefined, channel: undefined, aqueduct: undefined, wheel: undefined, mills: [], boats: [], canals: [], quarters: [], route: undefined, watered: undefined, cramped: 0, barren: 0 })
    town.houses = [{ ...first, grand: false, built: 1, ground: this.firm(land.sample(first.x, first.z)) }]
    report.felled.push(first)
    this.tell(town, `${town.name}: ${poisoned ? 'вода здесь отравлена' : 'земля больше не кормит'}, люди снялись с места и ушли на новое`, 'migration', report)
  }
  
  private vacant(point: Point, land: Land, mover?: Settlement): boolean {
    return Math.min(point.x, point.z, land.plotMeters - point.x, land.plotMeters - point.z) > MARGIN && this.settleable(point, land) && this.towns.every(town => town === mover || (Math.hypot(town.x - point.x, town.z - point.z) > ROOMY && town.houses.every(house => Math.abs(house.x - point.x) > APART_FROM_HOUSES || Math.abs(house.z - point.z) > APART_FROM_HOUSES)))
  }
  
  private nearWater(town: Settlement, land: Land): Point | null {
    return this.waterWithin(town, land, [40, 70, 100, 140, 180])
  }
  
  private engineer(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    if (!knows(town, 'stone')) {
      return
    }
    if (!town.weir && town.people >= DAMMING && knows(town, 'levee')) {
      town.weir = this.crossing(town, land)
      if (town.weir) {
        this.tell(town, `${town.name}: перегородили реку плотиной и одели берега в камень`, 'dam', report)
      }
    }
    if (!town.conduit && town.people >= PIPING && knows(town, 'aqueduct')) {
      const reach = Math.max(25, ...town.houses.map(house => Math.hypot(house.x - town.x, house.z - town.z))) + 12
      const canal = this.ditch(town, land, reach)
      if (canal) {
        canal.tended = town.age
        town.conduit = canal
        report.canals.push(canal)
        this.tell(town, `${town.name}: провели воду в город по каналу из чистого места выше по течению`, 'canal', report)
      }
    }
    if (town.sewer && town.people >= SEWERING && this.random() < seconds * OUTFALL) {
      report.pollution.push({ x: town.sewer.x, z: town.sewer.z })
    }
    if (!town.sewer && town.people >= SEWERING) {
      const outlet = town.weir ?? this.lowestWater(town, land)
      if (outlet) {
        town.sewer = { x: outlet.x, z: outlet.z }
        this.tell(town, `${town.name}: прорыли каменный канал для воды и стоков`, 'canal', report)
      }
    }
  }
  
  private crossing(town: Point, land: Land): (Point & { heading: number }) | undefined {
    const wet = (x: number, z: number) => land.sample(x, z).water > 0.3
    for (let radius = 30; radius <= 170; radius += 10) {
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8
        const point = { x: town.x + Math.cos(angle) * radius, z: town.z + Math.sin(angle) * radius }
        if (!wet(point.x, point.z)) {
          continue
        }
        const heading = Array.from({ length: 4 }, (_, k) => (k * Math.PI) / 4).find(turn => [1, -1].every(sign => !wet(point.x + Math.cos(turn) * BANK * sign, point.z + Math.sin(turn) * BANK * sign)))
        if (heading !== undefined) {
          return { ...point, heading }
        }
      }
    }
    return undefined
  }
  
  private waterWithin(town: Point, land: Land, radii: number[]): Point | null {
    for (const radius of radii) {
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6
        const point = { x: town.x + Math.cos(angle) * radius, z: town.z + Math.sin(angle) * radius }
        if (land.sample(point.x, point.z).water > 0.3) {
          return point
        }
      }
    }
    return null
  }
  
  private neighbourOf(town: Settlement): Settlement | undefined {
    return this.towns.find(other => other.id === town.parent) ?? this.towns.find(other => other.id < town.id)
  }
  
  private survey(land: Land): void {
    for (const town of this.towns) {
      const parent = this.neighbourOf(town)
      if (!parent || (town.route && town.age - town.route.surveyed < (town.route.path ? ROAD_REST : 5))) {
        continue
      }
      const others = this.towns.flatMap(other => (other !== town && other.route?.path ? [other.route.path] : []))
      town.route = { path: findRoute({ x: parent.x, z: parent.z }, { x: town.x, z: town.z }, land, others), surveyed: town.age }
      return
    }
  }
  
  private foretell(report: CivilizationReport): void {
    this.harvest = harvestOf(this.harvest, this.random())
    const [first] = this.towns
    if (first && this.harvest <= LEAN) {
      this.tell(first, this.harvest === FAILED ? 'Неурожайный год: всходы погибли по всей округе' : 'Тощий год: хлеб уродился плохо', 'hunger', report)
    }
  }
  
  private turn(report: CivilizationReport): void {
    const rolled = rollSpell(this.season, this.sky, this.random())
    this.sky = this.settling() ? 'calm' : rolled
    const [first] = this.towns
    if (first && this.sky !== 'calm') {
      this.tell(first, SPELLS[this.sky].news, 'hunger', report)
    }
  }
  
  private settling(): boolean {
    return this.clock < SETTLING_YEARS * YEAR_SECONDS
  }
  
  private parching(town: Settlement, field: Point): number {
    if (this.sky === 'frost') {
      return FROSTED_FIELD
    }
    if (this.sky !== 'drought') {
      return 1
    }
    if (town.weir || town.canals.some(canal => Math.hypot(canal.to.x - field.x, canal.to.z - field.z) < 45)) {
      return WATERED_FIELD
    }
    return town.terrain === 'river' || town.terrain === 'swamp' || knows(town, 'irrigation') ? DAMP_FIELD : PARCHED_FIELD
  }
  
  private slope(point: Point, land: Land): number {
    const here = land.sample(point.x, point.z).height
    return Math.max(...[[8, 0], [-8, 0], [0, 8], [0, -8]].map(([dx, dz]) => Math.abs(land.sample(point.x + dx, point.z + dz).height - here))) / 8
  }
  
  private slide(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    if ((town.woodland ?? 1) > BARE_HILL || (land.rain ?? 0) < DOWNPOUR || this.random() > seconds * SLIDE_RATE) {
      return
    }
    const house = town.houses[Math.floor(this.random() * town.houses.length)]
    if (!house || this.slope(house, land) < STEEP_HOUSE) {
      return
    }
    report.slides = [...(report.slides ?? []), { x: house.x, z: house.z }]
    this.impact({ kind: 'bury', x: house.x, z: house.z, radius: 28, force: 1.1 })
    this.tell(town, `${town.name}: вырубленный склон сполз после ливня`, 'destroyed', report, house)
  }
  
  private hew(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    if (town.woodland === undefined || town.age - (town.surveyedWood ?? 0) >= WOODED_REST) {
      const before = town.woodland
      town.woodland = woodlandAround(town, land)
      town.surveyedWood = town.age
      if (before !== undefined && before > 0.2 && town.woodland <= 0.2) {
        this.tell(town, `${town.name}: лес вокруг вырублен, дрова носят издалека`, 'bare', report)
      }
    }
    let due = town.people * seconds * FELLING
    due = Math.floor(due) + (this.random() < due % 1 ? 1 : 0)
    if (due > 0) {
      const stand = woodPoints(town).filter(point => land.sample(point.x, point.z).trees > 0.2)
      report.felled.push(...stand.slice(0, Math.min(due, 6)))
      town.wood += Math.min(due, stand.length) * 0.5
    }
    this.slide(town, seconds, land, report)
  }
  
  private wither(town: Settlement, seconds: number, report: CivilizationReport): void {
    if (town.houses.length <= HAMLET || town.houses.length * this.density(town) <= town.people * HOLLOW) {
      town.hollow = 0
      return
    }
    town.hollow = (town.hollow ?? 0) + seconds
    if (town.hollow < CRUMBLING) {
      return
    }
    town.hollow = 0
    const away = (house: House) => Math.hypot(house.x - town.x, house.z - town.z)
    const forsaken = town.houses.reduce((far, house) => (away(house) > away(far) ? house : far))
    town.houses = town.houses.filter(house => house !== forsaken)
    town.ruins = [...(town.ruins ?? []), { x: forsaken.x, z: forsaken.z, stone: forsaken.stone ?? false, age: 0 }].slice(-30)
    if (!town.withering) {
      town.withering = true
      this.tell(town, `${town.name}: людей убыло, пустеют дома`, 'abandoned', report)
    }
  }
  
  private quarry(seconds: number, land: Land, report: CivilizationReport): void {
    const deposits = this.minerals ?? []
    const users = new Map<Deposit, Settlement[]>()
    const own = new Map<Settlement, Mineral[]>()
    for (const town of this.towns) {
      const flooded = deposits.filter(deposit => deposit.kind === 'ore' && deposit.stock > 0 && land.sample(deposit.x, deposit.z).water > FLOODED_PIT)
      const bailing = knows(town, 'wheel') || knows(town, 'watermill')
      const hadWater = town.drowned === true
      town.drowned = flooded.some(deposit => Math.hypot(deposit.x - town.x, deposit.z - town.z) <= DEPOSIT_REACH) && !bailing
      if (town.drowned && !hadWater) {
        this.tell(town, `${town.name}: рудник затопило, добыча встала`, 'shortage', report)
      }
      const found = (Object.keys(MINERALS) as Mineral[]).filter(kind => {
        const source = nearestSource(deposits, kind, town, deposit => bailing || !flooded.includes(deposit))
        if (source) {
          users.set(source, [...(users.get(source) ?? []), town])
        }
        return source !== undefined
      })
      own.set(town, found)
      town.supply = found
    }
    for (const road of this.roads()) {
      const a = road.from as Settlement
      const b = road.to as Settlement
      if ((knows(a, 'barter') || knows(b, 'barter')) && stanceOf(a, b) !== 'foe') {
        a.supply = [...new Set([...a.supply!, ...own.get(b)!])]
        b.supply = [...new Set([...b.supply!, ...own.get(a)!])]
        this.haul(b, a, own, report)
        this.haul(a, b, own, report)
      }
    }
    for (const [deposit, towns] of users) {
      const before = deposit.stock
      deposit.stock = Math.max(0, deposit.stock - towns.reduce((sum, town) => sum + town.people, 0) * seconds)
      if (before > 0 && deposit.stock === 0) {
        this.tell(towns[0], `${towns[0].name}: ${MINERALS[deposit.kind]} выбрана до дна`, 'shortage', report, deposit)
      }
      towns.slice(1).forEach(town => bond(towns[0], town, -RIVALRY * seconds))
    }
  }
  
  private haul(seller: Settlement, buyer: Settlement, own: Map<Settlement, Mineral[]>, report: CivilizationReport): void {
    const wanted = own.get(seller)!.filter(kind => !own.get(buyer)!.includes(kind))
    if (wanted.length === 0 || (buyer.dispatched !== undefined && buyer.age - buyer.dispatched < HAULING)) {
      return
    }
    const cargo = wanted[Math.floor(buyer.age / HAULING) % wanted.length]
    buyer.dispatched = buyer.age
    buyer.shipment = { cargo, until: buyer.age + HAULING * CART_SHARE }
    buyer.traffic = Math.min(BUSIEST, (buyer.traffic ?? 0) + 1)
    if (!buyer.supplied) {
      buyer.supplied = true
      this.tell(buyer, `«${seller.name}» и «${buyer.name}» наладили обоз: везут ${CARRIED[cargo]}`, 'growth', report)
    }
  }
  
  private reachable(town: Settlement, kind: Mineral): boolean | undefined {
    return this.minerals?.some(deposit => deposit.kind === kind) ? town.supply?.includes(kind) ?? false : undefined
  }
  
  private tell(town: Settlement, text: string, topic: Topic, report: CivilizationReport, point: Point = town): void {
    town.log = [text, ...town.log].slice(0, 6)
    report.news.push({ text, topic, point: { x: point.x, z: point.z } })
  }
  
  private suffer(town: Settlement, land: Land, report: CivilizationReport): void {
    let flooded: House | undefined
    let awash = 0
    const standing = town.houses.filter(house => {
      const spot = land.sample(house.x, house.z)
      awash += spot.water > HIGH_WATER ? 1 : 0
      if (spot.water > 0.25 && spot.water < 1) {
        flooded = house
        town.flood = Math.max(town.flood ?? 0, spot.height)
        town.soaked = [...(town.soaked ?? []), { x: house.x, z: house.z }].slice(-40)
      }
      if (spot.fire >= 0.3) {
        house.fire = Math.max(house.fire ?? 0, spot.fire)
      }
      return spot.lava < 0.1 && spot.water < 1 && spot.snow < 2.5
    })
    town.wet = town.houses.length > 0 ? Math.round((awash / town.houses.length) * 100) / 100 : 0
    const dike = flooded && !town.levee && knows(town, 'levee') ? this.dike(flooded, town, land) : []
    if (flooded && dike.length > 0) {
      town.levee = true
      report.levees.push(...dike)
      this.tell(town, `${town.name}: после паводка люди строят дамбу`, 'dam', report, flooded)
    }
    this.relocate(town, standing, land, report)
    const destroyed = town.houses.length - standing.length
    town.houses = standing
    this.cull(town, Math.min(destroyed * 3, town.people * WORST_BLOW), 'стихия')
    report.destroyedHouses += destroyed
    if (destroyed > 2) {
      this.tell(town, `${town.name}: разрушено домов — ${destroyed}`, 'destroyed', report)
    }
    const safe = (point: Point) => {
      const spot = land.sample(point.x, point.z)
      return spot.lava < 0.05 && spot.fire < 0.2 && spot.water < 0.4
    }
    town.fields = town.fields.filter(safe)
    town.mills = town.mills.filter(safe)
  }
  
  private relocate(town: Settlement, houses: House[], land: Land, report: CivilizationReport): void {
    for (const house of houses) {
      if (land.sample(house.x, house.z).water <= 0.25) {
        house.stilted = town.terrain === 'swamp' || undefined
        continue
      }
      const site = this.plot(town, land)
      if (!site) {
        house.stilted = true
        continue
      }
      Object.assign(house, site, { built: 0.4, stilted: town.terrain === 'swamp' || undefined, ground: this.firm(land.sample(site.x, site.z)) })
      report.felled.push(site)
    }
  }
  
  private live(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const foraged = knows(town, 'fields') ? Math.min(town.people, 24) * 0.008 : Math.min(town.people, FORAGERS) * FORAGING
    const grown = (town.gardens ?? []).reduce((sum, garden) => sum + this.fertility(garden, land) * GARDEN, 0) + (knows(town, 'nets') && this.nearWater(town, land) ? 0.05 : 0)
    const gathered = this.season === WINTER ? 0 : (this.fertility(town, land) * foraged + grown) * Math.min(1, this.harvest) * (this.sky === 'drought' ? PARCHED_WILDS : this.sky === 'frost' ? FROSTED_WILDS : 1)
    const fished = town.boats.reduce((sum, boat) => sum + (land.sample(boat.x, boat.z).water > 0.3 ? 0.06 : 0), 0)
    const eaten = town.people * 0.02 * (this.sky === 'winter' ? HUNGRY_COLD : 1)
    town.food = Math.max(0, town.food + Math.min(gathered + fished - eaten, Math.max(0, this.barn(town) - town.food) / Math.max(seconds, 0.001)) * seconds)
    this.spoil(town, seconds)
    if (town.food <= 0) {
      this.cull(town, Math.max(0.02, town.people * FAMINE) * seconds, 'голод')
      if (!town.hungry) {
        town.hungry = true
        this.tell(town, `Голод: ${town.name} не может прокормить себя`, 'hunger', report)
      }
    } else if (town.food > town.people * (town.people < YOUNG_PEOPLE ? HAMLET_RESERVE : RESERVE)) {
      town.hungry = false
      if (town.people < town.houses.length * this.density(town)) {
        const comfort = Math.min(1, SCANT + ((town.food / town.people - RESERVE) / PLENTIFUL) * (1 - SCANT))
        town.people += Math.max(HOMECOMERS, town.people * FERTILITY * comfort) * seconds
      }
    }
    town.toil = (town.toil ?? 0) + seconds
    if (town.toil >= BUILDING) {
      town.toil = 0
      for (let done = 0; done < Math.max(1, seconds / 4); done++) {
        this.build(town, land, report)
      }
    }
    this.upkeep(town, seconds, land, report)
    this.pestilence(town, seconds, report)
    const rank = GREATNESS.filter(size => town.people >= size).length
    if (rank > town.rank) {
      town.rank = rank
      town.houses.slice(0, rank * rank * 3).forEach(house => (house.grand = rank >= 2))
      this.tell(town, `${town.name} разрастается: теперь это ${RANKS[rank].toLowerCase()}`, 'growth', report)
    }
  }
  
  private upkeep(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    if (this.random() > seconds) {
      return
    }
    const overgrown = [...town.fields, ...town.houses].filter(point => land.sample(point.x, point.z).trees > 0.1)
    if (overgrown.length === 0) {
      return
    }
    report.ploughed.push(overgrown[Math.floor(this.random() * overgrown.length)])
  }
  
  private observe(town: Settlement, before: number, now: number, report: CivilizationReport): void {
    const custom = customFor(town, before, now, ((town.id * 7 + Math.floor(this.clock / YEAR_SECONDS)) % 10) / 10)
    if (!custom || town.houses.length === 0) {
      return
    }
    town.feast = town.age + FEAST
    town.customs = [...new Set([...(town.customs ?? []), custom.title])]
    this.tell(town, `${town.name}: ${custom.title}, ${custom.text}`, 'growth', report)
  }
  
  private stockUp(town: Settlement, report: CivilizationReport): void {
    if (town.houses.length === 0 || town.people < 6) {
      return
    }
    if (knows(town, 'herding') || knows(town, 'cattle')) {
      const fed = (town.hay ?? 0) >= town.people * LEAN_HAY
      town.food += town.people * (fed ? SLAUGHTER : SLAUGHTER * 1.6)
      this.tell(town, fed ? `${town.name}: осенний забой скота, мясо заготовили на зиму` : `${town.name}: сена мало, часть скота пошла под нож до зимы`, 'growth', report)
    }
    if (knows(town, 'preserving') || town.supply?.includes('salt')) {
      town.salted = town.age + SALTING
      this.tell(town, `${town.name}: засолили и завялили запасы на зиму`, 'growth', report)
    }
  }
  
  private celebrate(town: Settlement, report: CivilizationReport): void {
    if (town.fields.length === 0 || town.food < town.people * PLENTIFUL) {
      return
    }
    town.feast = town.age + FEAST
    this.tell(town, `${town.name}: праздник урожая`, 'growth', report)
  }
  
  private ponder(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    town.knowledge ??= former(town.tech)
    town.losses = Math.max(0, (town.losses ?? 0) - seconds * 0.002)
    town.burnt = Math.max(0, (town.burnt ?? 0) - seconds * 0.001)
    town.pondered = (town.pondered ?? 0) + seconds * studious(town)
    if (town.pondered < THOUGHT) {
      return
    }
    const spent = town.pondered
    town.pondered = 0
    const teachers = this.towns.filter(other => other !== town && stanceOf(town, other) === 'friend' && Math.hypot(other.x - town.x, other.z - town.z) < NEIGHBOURHOOD).flatMap(other => (other.knowledge ? [other.knowledge] : []))
    const extra = town.hall ? UNION_MEMORY : 0
    const lesson = study(town.knowledge, situationOf(town, land, this.towns, this.room(town, land), { ore: this.reachable(town, 'ore'), clay: this.reachable(town, 'clay') }), spent * (knows(town, 'writing') ? 1.25 : 1) * (knows(town, 'school') ? 1.5 : 1), teachers, this.random, suited(town.bent ?? {}, town.terrain ?? 'meadow'), extra)
    for (const id of lesson.trying) {
      town.log = [`${town.name}: пробуют новое — ${discoveryOf(id).title.toLowerCase()}`, ...town.log].slice(0, 6)
    }
    for (const id of lesson.learned) {
      this.adopt(town, id, report)
    }
    const lost = forget(town.knowledge, town.people, spent, this.random, extra)
    if (lost) {
      this.tell(town, `${town.name}: не осталось тех, кто умел, — забыто: ${discoveryOf(lost).title.toLowerCase()}`, 'technology', report)
    }
    town.tech = Math.max(town.tech, eraOf(town.knowledge))
  }
  
  private adopt(town: Settlement, id: DiscoveryId, report: CivilizationReport): void {
    const author = town.thinker ? `. Придумка — ${town.thinker}` : ''
    this.tell(town, `${town.name}: ${discoveryOf(id).story}${author}`, 'technology', report)
    if (town.thinker) {
      town.sages = [...(town.sages ?? []), { name: town.thinker, id }].slice(-40)
    }
    if (id === 'palisade' || id === 'walls') {
      town.palisade = true
    }
  }
  
  private practise(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    if (knows(town, 'aqueduct') && !town.aqueduct) {
      town.aqueduct = this.freshWater(town, land, AQUEDUCT) ?? undefined
    }
    if (knows(town, 'watermill') && !town.wheel) {
      town.wheel = this.waterWithin(town, land, [30, 50, 80, 120, 180]) ?? undefined
    }
    this.engineer(town, seconds, land, report)
    this.maintain(town, land, report)
    if (knows(town, 'irrigation')) {
      this.irrigate(town, seconds, land, report)
    }
    if (knows(town, 'mill') && town.mills.length < 2 && town.fields.length > 2) {
      const site = this.around(town, 30, 110, 8, point => this.buildable(point, land))
      if (site) {
        town.mills.push(site)
      }
    }
    town.boats = town.boats.filter(boat => land.sample(boat.x, boat.z).water > 0.3)
    if (knows(town, 'boats') && town.boats.length < 3) {
      const water = this.around(town, 30, 130, 8, point => land.sample(point.x, point.z).water > 0.6)
      if (water) {
        town.boats.push(water)
      }
    }
    if (knows(town, 'metal')) {
      const before = town.mine
      town.mine = nearestSource(this.minerals ?? [], 'ore', town) ?? town.mine ?? this.around(town, 60, 220, 12, point => this.steep(point, land))
      if (town.mine !== before) {
        town.dug = 0
      }
      if (town.mine && (town.dug ?? 0) < MINE_DEPTH && this.random() < seconds * 0.1) {
        town.dug = (town.dug ?? 0) + MINE_CUT
        report.mined.push(town.mine)
      }
      if (this.random() < seconds * 0.15) {
        report.pollution.push(this.around(town, 10, 70, 6, point => land.sample(point.x, point.z).water > 0.1) ?? { x: town.x, z: town.z })
      }
    }
  }
  
  private dig(town: Settlement, land: Land, report: CivilizationReport): void {
    town.gardens = (town.gardens ?? []).filter(garden => land.sample(garden.x, garden.z).water < 0.3 && land.sample(garden.x, garden.z).lava === 0)
    if (!knows(town, 'garden') || town.gardens.length >= Math.min(GARDENS, town.houses.length * 2)) {
      return
    }
    const { homes } = this.occupancy()
    const plot = gardenSitesOf(town).find(point => !homes.any(point, 6) && town.gardens!.every(other => Math.hypot(other.x - point.x, other.z - point.z) >= 6) && this.dry(point, land))
    if (plot) {
      town.gardens.push(plot)
      report.ploughed.push(plot)
    }
  }
  
  private irrigate(town: Settlement, seconds: number, land: Land, report: CivilizationReport): void {
    const field = town.canals.length < 4 ? town.fields.find(candidate => this.yieldOf(town, candidate, land) < 0.4) : undefined
    if (!field || this.random() > seconds * 0.08) {
      return
    }
    const canal = this.ditch(field, land)
    if (!canal || walked([canal.from, field], 4).some(point => this.occupancy().homes.any(point, 6))) {
      return
    }
    canal.tended = town.age
    town.canals.push(canal)
    report.canals.push(canal)
    if (town.canals.length === 1) {
      this.tell(town, `${town.name}: прорыт канал к сохнущим полям`, 'canal', report, field)
    }
  }
  
  private dike(house: House, town: Settlement, land: Land): Levee[] {
    const spot = land.sample(house.x, house.z)
    const crest = spot.height + spot.water + CREST_ABOVE_FLOOD
    const water = this.waterWithin(house, land, [40, 70, 100, 140, 180])
    if (!water) {
      return []
    }
    const length = Math.hypot(water.x - house.x, water.z - house.z)
    const along = { x: (water.x - house.x) / length, z: (water.z - house.z) / length }
    const middle = { x: house.x + along.x * Math.min(length * 0.5, DIKE_SETBACK), z: house.z + along.z * Math.min(length * 0.5, DIKE_SETBACK) }
    const half = DIKE_HALF + Math.min(DIKE_HALF, town.houses.length * 0.5)
    const line: Levee[] = []
    for (let step = -half; step <= half; step += DIKE_STEP) {
      const point = { x: middle.x - along.z * step, z: middle.z + along.x * step }
      const ground = land.sample(point.x, point.z)
      if (ground.water < 0.2 && ground.height < crest - 0.1) {
        line.push({ ...point, crest })
      }
    }
    return line
  }
  
  private maintain(town: Settlement, land: Land, report: CivilizationReport): void {
    if (town.people < CREW) {
      return
    }
    for (const canal of [...town.canals, ...(town.conduit ? [town.conduit] : [])]) {
      if (town.age - (canal.tended ?? 0) < INSPECTION) {
        continue
      }
      canal.tended = town.age
      const water = (t: number) => land.sample(canal.from.x + (canal.to.x - canal.from.x) * t, canal.from.z + (canal.to.z - canal.from.z) * t).water
      if (land.sample(canal.from.x, canal.from.z).water > 0.3 && water(0.35) < CLOGGED && water(0.7) < CLOGGED) {
        report.canals.push(canal)
        this.tell(town, `${town.name}: прочистили заиленный канал`, 'canal', report, canal.to)
      }
    }
  }
  
  private lowestWater(town: Point, land: Land): Point | null {
    const surface = (point: Point) => land.sample(point.x, point.z).height + land.sample(point.x, point.z).water
    let lowest: Point | null = null
    for (const radius of [40, 70, 100, 140, 180]) {
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8
        const point = { x: town.x + Math.cos(angle) * radius, z: town.z + Math.sin(angle) * radius }
        if (land.sample(point.x, point.z).water > 0.3 && (!lowest || surface(point) < surface(lowest))) {
          lowest = point
        }
      }
    }
    return lowest
  }
  
  private ditch(field: Point, land: Land, edge = 0): Canal | null {
    let best: Canal | null = null
    let shortest = Infinity
    for (let attempt = 0; attempt < CANDIDATES; attempt++) {
      const source = this.around(field, 20, 150, 6, point => land.sample(point.x, point.z).water > 0.3)
      if (!source) {
        continue
      }
      const here = land.sample(source.x, source.z)
      const bed = here.height + here.water - INTAKE_DEPTH
      const away = Math.hypot(field.x - source.x, field.z - source.z)
      const finish = edge > 0 ? { x: field.x + ((source.x - field.x) / away) * edge, z: field.z + ((source.z - field.z) / away) * edge } : field
      const length = Math.hypot(finish.x - source.x, finish.z - source.z)
      const fall = (bed - (land.sample(finish.x, finish.z).height - BED_BELOW_FIELD)) / length
      if (fall < MIN_FALL || fall > MOST_FALL || length >= shortest) {
        continue
      }
      const level = (at: number) => bed - fall * at
      const workable = Array.from({ length: Math.floor(length / 8) + 1 }, (_, i) => i * 8).every(at => {
        const ground = land.sample(source.x + ((finish.x - source.x) * at) / length, source.z + ((finish.z - source.z) * at) / length).height
        return ground - level(at) <= MOST_CUT
      })
      if (workable) {
        best = { from: source, to: { x: finish.x, z: finish.z }, level: bed, fall }
        shortest = length
      }
    }
    return best
  }
  
  private yieldOf(town: Settlement, field: Point, land: Land): number {
    const watered = town.canals.some(canal => Math.hypot(canal.to.x - field.x, canal.to.z - field.z) < 45 && land.sample(canal.from.x, canal.from.z).water > 0.2)
    return Math.max(this.fertility(field, land), watered ? 0.6 * this.warmth(field, land) : 0)
  }
  
  private trade(seconds: number): void {
    for (const road of this.roads()) {
      const a = road.from as Settlement
      const b = road.to as Settlement
      if (a.quarrel > a.age || b.quarrel > b.age || stanceOf(a, b) === 'foe' || (a.plague && this.quarantines(a)) || (b.plague && this.quarantines(b))) {
        continue
      }
      if (!knows(a, 'barter') && !knows(b, 'barter')) {
        continue
      }
      const aid = this.heard(a, b, 'hunger') || this.heard(b, a, 'hunger') ? AID : 1
      const share = (a.food / Math.max(1, a.people) - b.food / Math.max(1, b.people)) * Math.min(a.people, b.people) * aid * Math.min(0.5, seconds * (knows(a, 'wheel') || knows(b, 'wheel') ? 0.06 : 0.03) * (knows(a, 'market') || knows(b, 'market') ? 2 : 1))
      a.food = Math.max(0, a.food - share)
      b.food = Math.max(0, b.food + share)
      const logs = (a.wood - b.wood) * Math.min(0.5, seconds * 0.02)
      a.wood -= logs
      b.wood += logs
      if (Math.abs(logs) > 0.05 || Math.abs(share) > 0.2) {
        const mineral = b.shipment && b.shipment.until > b.age && b.shipment.cargo in CARRIED
        b.shipment = mineral ? b.shipment : { cargo: Math.abs(logs) * 8 > Math.abs(share) ? 'wood' : 'grain', until: b.age + CARRIAGE }
      }
    }
  }
  
  private divert(seconds: number, land: Land, report: CivilizationReport): void {
    const takes = (town: Settlement) => town.canals.length > 0 || town.weir !== undefined
    const thirsty = (town: Settlement) => (town.parched ?? 0) > 0 || (town.watered !== undefined && !town.watered.near)
    for (const [i, a] of this.towns.entries()) {
      for (const b of this.towns.slice(i + 1)) {
        if (Math.hypot(a.x - b.x, a.z - b.z) > RIVER_REACH) {
          continue
        }
        const [upper, lower] = land.sample(a.x, a.z).height >= land.sample(b.x, b.z).height ? [a, b] : [b, a]
        if (!takes(upper) || takes(lower) || !thirsty(lower)) {
          continue
        }
        bond(upper, lower, -seconds * WATER_GRUDGE)
        if ((lower.feud ?? 0) <= lower.age) {
          lower.feud = lower.age + YEAR_SECONDS
          this.tell(lower, `«${lower.name}» винит «${upper.name}» в том, что те забрали воду выше по течению`, 'conflict', report, lower)
        }
      }
    }
  }
  
  private quarrel(seconds: number, report: CivilizationReport): void {
    for (const [i, a] of this.towns.entries()) {
      for (const b of this.towns.slice(i + 1)) {
        const rivals = a.hungry && b.hungry && Math.hypot(a.x - b.x, a.z - b.z) < 420
        if (!rivals || a.quarrel > a.age || this.random() > seconds * 0.03) {
          continue
        }
        a.quarrel = a.age + 90
        b.quarrel = b.age + 90
        this.cull(a, a.people * 0.1, 'насилие')
        this.cull(b, b.people * 0.1, 'насилие')
        bond(a, b, -0.25)
        this.tell(a, `Спор за воду и землю: ${a.name} против «${b.name}»`, 'conflict', report)
      }
    }
  }
  
  private build(town: Settlement, land: Land, report: CivilizationReport): void {
    if (town.wood < (knows(town, 'metal') ? 12 : 4) && this.random() < 0.02) {
      const forest = this.around(town, 20, 150, 10, point => land.sample(point.x, point.z).trees > 0.2)
      if (forest) {
        town.wood += 3
        report.felled.push(forest)
      }
    }
    if (town.people > town.houses.length * (this.density(town) - 1) && town.houses.length < this.room(town, land) && town.wood >= 1 && town.age >= (town.cramped ?? 0)) {
      const site = this.plot(town, land)
      if (!site) {
        town.cramped = town.age + RETRY
      }
      if (site) {
        town.wood--
        town.houses.push({ ...site, grand: false, built: 0, stilted: town.terrain === 'swamp' || undefined, stone: knows(town, 'stone') && this.random() < (knows(town, 'brick') ? 0.8 : 0.4), ground: this.firm(land.sample(site.x, site.z)) })
        town.fields = town.fields.filter(field => Math.hypot(field.x - site.x, field.z - site.z) >= 11)
        town.gardens = town.gardens?.filter(garden => Math.hypot(garden.x - site.x, garden.z - site.z) >= 6)
        report.felled.push(site)
      }
    }
    this.dig(town, land, report)
    if (knows(town, 'fields') && town.fields.length < Math.ceil(town.people / 2.5) && town.age >= (town.barren ?? 0)) {
      const taken = this.works.reserved()
      const plot = fieldSitesOf(town).find(point => !foreign(point, town, this.towns, 6) && !taken(point) && this.arable(point, land))
      if (!plot) {
        town.barren = town.age + RETRY
      }
      if (plot) {
        town.fields.push(plot)
        report.ploughed.push(plot)
      }
    }
  }
  
  private plot(town: Settlement, land: Land): Lot | undefined {
    town.axis ??= orient(town, land)
    const works = this.towns.flatMap(other => [penOf(other), forgeOf(other), kilnOf(other), ...(garrison(other) ? [barracksOf(other), drillOf(other)] : []), ...(workshop(other) ? [workshopOf(other)] : [])])
    const channels = this.towns.flatMap(other => (other.channel ? walked(other.channel, 4) : []))
    const graves = crowdOf(this.towns.filter(other => other.graves).map(graveGround))
    const lodes = crowdOf([...this.deposits()])
    const free = (lot: Point) => !foreign(lot, town, this.towns, 4) && !graves.any(lot, HALLOWED) && !lodes.any(lot, LODE) && works.every(work => Math.hypot(work.x - lot.x, work.z - lot.z) >= 12) && channels.every(point => Math.hypot(point.x - lot.x, point.z - lot.z) >= 7)
    return lotsOf(town).find(lot => !this.occupied(lot, 11, isCity(town)) && free(lot) && this.buildable(lot, land, isCity(town)) && !town.ruins?.some(ruin => Math.hypot(ruin.x - lot.x, ruin.z - lot.z) < 8) && land.sample(lot.x, lot.z).height > (town.flood ?? -Infinity) - 0.3 && !town.soaked?.some(spot => Math.hypot(spot.x - lot.x, spot.z - lot.z) < 14))
  }
  
  private room(town: Settlement, land: Land): number {
    const village = 12 + town.tech * 3 + town.boats.length + town.mills.length + (town.id % 4) * 2
    if (!this.hasWater(town, land)) {
      return village
    }
    const friends = this.towns.filter(other => other !== town && stanceOf(town, other) === 'friend').length
    const supplied = (id: DiscoveryId) => (id === 'metal' ? this.reachable(town, 'ore') : id === 'brick' ? this.reachable(town, 'clay') : undefined) !== false
    return URBAN.reduce((sum, [id, gain]) => sum + (knows(town, id) && supplied(id) ? gain : 0), village + friends * 8)
  }
  
  private hasWater(town: Settlement, land: Land): boolean {
    if (town.aqueduct) {
      return true
    }
    if (!town.watered || town.age - town.watered.at >= RESURVEY) {
      town.watered = { at: town.age, near: this.nearWater(town, land) !== null }
    }
    return town.watered.near
  }
  
  private density(town: Settlement): number {
    return 5 + (town.hall ? 1 : 0) + (knows(town, 'stone') ? 1 : 0) + (knows(town, 'brick') ? 1 : 0) + (knows(town, 'records') && knows(town, 'well') ? 1 : 0)
  }
  
  private spoil(town: Settlement, seconds: number): void {
    const excess = town.food - town.people * LARDER
    if (excess <= 0) {
      return
    }
    const keeping = (knows(town, 'preserving') ? 0.35 : 1) * (knows(town, 'cellar') ? 0.6 : 1) * (knows(town, 'pottery') ? 0.85 : 1) * (town.supply?.includes('salt') ? CURING : 1) * ((town.salted ?? 0) > town.age ? 0.5 : 1)
    town.food -= excess * Math.min(0.5, seconds * ROT * SPOILAGE[this.season] * keeping)
  }
  
  private ward(town: Settlement): number {
    return (town.sewer ? 0.6 : 1) * (knows(town, 'well') ? 0.6 : 1) * (knows(town, 'boiling') ? 0.6 : 1) * (knows(town, 'herbs') ? 0.7 : 1) * (knows(town, 'healer') ? 0.7 : 1) * (knows(town, 'baths') ? 0.8 : 1)
  }
  
  private pestilence(town: Settlement, seconds: number, report: CivilizationReport): void {
    const guard = (town.sewer ? 0.5 : 1) * (knows(town, 'well') ? 0.4 : 1) * (knows(town, 'boiling') ? 0.4 : 1) * (knows(town, 'herbs') ? 0.5 : 1) * (knows(town, 'healer') ? 0.6 : 1) * (knows(town, 'baths') ? 0.6 : 1)
    const spared = town.plagued !== undefined && town.age - town.plagued < SPARED
    if (town.people < THRONG || spared || this.random() > seconds * PESTILENCE * guard * Math.min(CROWDING_CAP, town.people / THRONG - 0.5)) {
      return
    }
    this.sicken(town, PLAGUE * Math.max(MILDEST, this.ward(town)))
    this.tell(town, `${town.name}: в тесноте вспыхнуло поветрие`, 'disease', report)
  }
  
  private sicken(town: Settlement, share: number): void {
    town.plagued = town.age
    town.plague = { left: share, total: share }
  }
  
  private quarantines(town: Settlement): boolean {
    return knows(town, 'healer') || knows(town, 'records')
  }
  
  private fester(town: Settlement, seconds: number): void {
    const illness = town.plague
    if (!illness) {
      return
    }
    const taken = illness.left * Math.min(1, seconds / SICK_SEASON)
    illness.left -= taken
    this.cull(town, town.people * taken, 'болезнь')
    if (illness.left < FADED) {
      town.plague = undefined
    }
  }
  
  private heard(town: Settlement, about: Settlement, kind: Rumour['kind']): boolean {
    return town.rumours?.some(rumour => rumour.about === about.id && rumour.kind === kind && rumour.until > town.age) ?? false
  }
  
  private hearsay(source: Settlement, other: Settlement): number {
    const value = Math.sin(source.id * 12.9898 + other.id * 78.233 + Math.floor(this.clock / 2) * 3.7) * 43758.5453
    return value - Math.floor(value)
  }
  
  private gossip(seconds: number, report: CivilizationReport): void {
    for (const road of this.roads()) {
      const [a, b] = [road.from as Settlement, road.to as Settlement]
      for (const [source, other] of [[a, b], [b, a]]) {
        const kind: Rumour['kind'] | null = source.plague ? 'plague' : source.hungry ? 'hunger' : null
        if (!kind || stanceOf(source, other) === 'foe' || this.heard(other, source, kind) || this.hearsay(source, other) > seconds * GOSSIP * (1 + (other.traffic ?? 0) / BUSIEST)) {
          continue
        }
        other.rumours = [...(other.rumours ?? []).filter(rumour => rumour.until > other.age), { about: source.id, kind, until: other.age + RUMOUR_TIME }].slice(-4)
        this.tell(other, kind === 'plague' ? `${other.name}: из «${source.name}» дошёл слух о море, люди закрывают дороги` : `${other.name}: из «${source.name}» дошёл слух о голоде, готовят помощь`, kind === 'plague' ? 'disease' : 'hunger', report)
      }
    }
  }
  
  private contagion(seconds: number, report: CivilizationReport): void {
    for (const road of this.roads()) {
      const [a, b] = [road.from as Settlement, road.to as Settlement]
      for (const [source, other] of [[a, b], [b, a]]) {
        const ill = source.plague
        if (!ill || (other.plagued !== undefined && other.age - other.plagued < SPARED) || stanceOf(source, other) === 'foe') {
          continue
        }
        const closed = this.quarantines(source) || this.quarantines(other)
        const traffic = 1 + (other.traffic ?? 0) / BUSIEST
        if (this.random() < seconds * SPREAD * traffic * (closed ? SHUT : this.heard(other, source, 'plague') ? WARY : 1) * Math.min(1, ill.left / ill.total + 0.2)) {
          this.sicken(other, ill.total * CARRIED_SHARE * Math.max(MILDEST, this.ward(other)))
          this.tell(other, `Поветрие дошло из «${source.name}» до «${other.name}» по торговой дороге`, 'disease', report)
        }
      }
    }
  }
  
  private warmth(at: Point, land: Land): number {
    const temperature = land.sample(at.x, at.z).temperature
    return Math.max(0, Math.min(1, (temperature + 2) / 10, (40 - temperature) / 10))
  }
  
  private fertility(at: Point, land: Land): number {
    const reach = 14
    const green = Math.max(...[[reach, 0], [-reach, 0], [0, reach], [0, -reach]].map(([dx, dz]) => land.sample(at.x + dx, at.z + dz).grass))
    return green * this.warmth(at, land)
  }
  
  private around(center: Point, near: number, far: number, attempts: number, fits: (point: Point) => boolean): Point | null {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const angle = this.random() * Math.PI * 2
      const distance = near + this.random() * (far - near)
      const point = { x: center.x + Math.cos(angle) * distance, z: center.z + Math.sin(angle) * distance }
      if (fits(point)) {
        return point
      }
    }
    return null
  }
  
  private flat(point: Point, land: Land, spot: LandSample): boolean {
    return [[8, 0], [-8, 0], [0, 8], [0, -8]].every(([dx, dz]) => Math.abs(land.sample(point.x + dx, point.z + dz).height - spot.height) < 4)
  }
  
  private steep(point: Point, land: Land): boolean {
    const spot = land.sample(point.x, point.z)
    return this.inside(point, land) && spot.water < 0.05 && !this.flat(point, land, spot)
  }
  
  private inside(point: Point, land: Land): boolean {
    return point.x >= 12 && point.z >= 12 && point.x <= land.plotMeters - 12 && point.z <= land.plotMeters - 12
  }
  
  private dry(point: Point, land: Land): boolean {
    if (!this.inside(point, land)) {
      return false
    }
    const spot = land.sample(point.x, point.z)
    return spot.water < 0.05 && spot.lava === 0 && spot.fire === 0 && spot.snow < 0.5 && this.flat(point, land, spot)
  }
  
  private buildable(point: Point, land: Land, urban = false): boolean {
    return !this.occupied(point, 11, urban) && this.dry(point, land) && !this.shoreside(point, land, SETBACK)
  }
  
  private shoreside(point: Point, land: Land, reach: number): boolean {
    const ground = land.sample(point.x, point.z).height
    for (const radius of [reach / 2, reach]) {
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6
        const spot = land.sample(point.x + Math.cos(angle) * radius, point.z + Math.sin(angle) * radius)
        if (spot.water > 0.3 && ground < spot.height + spot.water + FREEBOARD) {
          return true
        }
      }
    }
    return false
  }
  
  private arable(point: Point, land: Land): boolean {
    return !this.occupied(point, 13) && this.dry(point, land) && this.fertility(point, land) > 0.15
  }
  
  private occupied(point: Point, space: number, urban = false): boolean {
    const { homes, fields, mills } = this.occupancy()
    return homes.any(point, space) || (!urban && fields.any(point, space)) || mills.any(point, space)
  }
  
  private occupancy(): NonNullable<Civilization['taken']> {
    const stamp = this.towns.reduce((sum, town) => (sum * 31 + town.id * 1_000_003 + town.houses.length * 4099 + town.fields.length * 67 + town.mills.length) % 2_147_483_647, this.towns.length)
    if (this.taken?.stamp !== stamp) {
      this.taken = {
        stamp,
        homes: crowdOf(this.towns.flatMap(town => town.houses)),
        fields: crowdOf(this.towns.flatMap(town => town.fields)),
        mills: crowdOf(this.towns.flatMap(town => town.mills)),
      }
    }
    return this.taken
  }
  
  private settleable(point: Point, land: Land): boolean {
    if (!this.dry(point, land) || this.fertility(point, land) < 0.2) {
      return false
    }
    const wet = (reach: number) => Array.from({ length: 12 }, (_, i) => i * (Math.PI / 6)).some(a => land.sample(point.x + Math.cos(a) * reach, point.z + Math.sin(a) * reach).water > 0.2)
    return !wet(25) && !wet(50) && [80, 115, 150].some(wet)
  }
  
  private untapped(origin: Settlement, free: (point: Point) => boolean): Point | null {
    const lonely = (this.minerals ?? []).filter(deposit => deposit.stock > 0 && Math.hypot(deposit.x - origin.x, deposit.z - origin.z) < SCOUTED && this.towns.every(town => Math.hypot(town.x - deposit.x, town.z - deposit.z) > DEPOSIT_REACH))
    for (const deposit of lonely) {
      const site = this.around(deposit, 40, 180, 12, free)
      if (site) {
        return site
      }
    }
    return null
  }
  
  private landfall(land: Land, free: (point: Point) => boolean): Point | null {
    const side = seaSide(land)
    const spring = this.waterside(land, { x: land.plotMeters / 2, z: land.plotMeters / 2 }, 0, land.plotMeters * 0.65, free)
    if (spring) {
      return spring
    }
    const anywhere = () => this.around({ x: land.plotMeters / 2, z: land.plotMeters / 2 }, 0, land.plotMeters * 0.65, 40, free)
    return side ? (this.around(behind(land.plotMeters, side), 0, ASHORE, 60, free) ?? anywhere()) : anywhere()
  }
  
  private found(land: Land, origin: Settlement | null, people: number | null, report: CivilizationReport): boolean {
    const free = (point: Point) => this.vacant(point, land)
    const known = origin?.places?.find(place => place.kind === 'meadow' && free(place))
    const haunt = origin ? this.sites.find(old => Math.hypot(old.x - origin.x, old.z - origin.z) < SCOUTED && free(old)) : undefined
    const untapped = origin && !haunt ? this.untapped(origin, free) : null
    const site = origin ? (haunt ? { x: haunt.x, z: haunt.z } : (untapped ?? (known ? { x: known.x, z: known.z } : (this.waterside(land, origin, 260, 600, free) ?? this.around(origin, 260, 430, 40, free))))) : this.landfall(land, free)
    if (!site) {
      return false
    }
    const name = haunt?.name ?? villageName(this.random, this.towns.map(town => town.name))
    const axis = orient(site, land)
    const terrain = terrainAt(site, land)
    const first = lotsOf({ ...site, axis, terrain }).find(lot => this.buildable(lot, land))
    if (!first) {
      return false
    }
    report.felled.push(first)
    const town: Settlement = {
      ...site,
      axis,
      terrain,
      id: this.created++,
      name,
      people: people ?? 8,
      food: (people ?? 8) * 16,
      wood: 5,
      houses: [{ ...first, grand: false, built: 1, ground: this.firm(land.sample(first.x, first.z)), stilted: terrain === 'swamp' || undefined }],
      fields: [],
      mills: [],
      boats: [],
      mine: null,
      canals: [],
      parent: origin?.id ?? null,
      rank: 0,
      tech: 0,
      knowledge: origin?.knowledge ? inherited(origin.knowledge, this.random) : origin ? former(origin.tech) : beginnings(),
      bent: temperament(this.random),
      progress: origin ? origin.progress * 0.7 : 0,
      age: 0,
      quarrel: 0,
      hungry: false,
      levee: false,
      palisade: false,
      log: [],
    }
    this.towns.push(town)
    if (haunt) {
      this.sites = this.sites.filter(old => old !== haunt)
      this.tell(town, `Переселенцы вновь обжили покинутое место «${haunt.name}»`, 'founded', report)
    }
    report.founded++
    if (origin) {
      this.flows.push({ from: { x: origin.x, z: origin.z }, to: { x: town.x, z: town.z }, size: town.people, born: this.clock, kind: 'found' })
    }
    this.tell(town, origin ? `Переселенцы из «${origin.name}» основали «${name}»` : `Люди основали поселение «${name}» у воды`, origin ? 'migration' : 'founded', report)
    return true
  }
  
  private migrate(seconds: number, land: Land, report: CivilizationReport): void {
    for (const town of this.towns.filter(candidate => candidate.splitting)) {
      town.splitting = false
      const leaving = Math.min(town.people * 0.3, 60)
      if (this.towns.length < this.limit && this.found(land, town, leaving, report)) {
        town.people -= leaving
        bond(town, this.towns.at(-1)!, -0.3)
      }
    }
    const crowded = this.towns.find(town => town.people > Math.max(40, this.room(town, land) * this.density(town) * 0.7))
    const source = crowded ?? this.towns.find(town => town.people > SETTLERS)
    if (!source || this.towns.length >= this.limit || this.random() > seconds * (crowded ? 0.004 : 0.0012)) {
      return
    }
    if (this.found(land, source, 12, report)) {
      source.people -= 12
    }
  }
  
  private flock(seconds: number, land: Land): void {
    for (const village of this.towns) {
      if (village.food > village.people * 3 || village.people < 2) {
        continue
      }
      const haven = this.towns.find(other => other !== village && other.people > village.people && other.food > other.people * RESERVE && stanceOf(village, other) !== 'foe' && Math.hypot(other.x - village.x, other.z - village.z) < NEIGHBOURHOOD && other.people < this.room(other, land) * this.density(other))
      if (!haven) {
        continue
      }
      const movers = Math.min(village.people, seconds * (knows(haven, 'market') ? 0.3 : 0.15))
      village.people -= movers
      haven.people += movers
    }
  }
  
  private merge(report: CivilizationReport): void {
    for (const small of [...this.towns].sort((a, b) => a.houses.length - b.houses.length)) {
      const great = this.towns.find(other => other !== small && other.houses.length >= small.houses.length && stanceOf(small, other) !== 'foe' && this.touching(small, other))
      if (great) {
        this.join(great, small, report)
        return
      }
    }
  }
  
  private might(town: Settlement): number {
    return town.people * (garrison(town) ? 1.4 : 1)
  }
  
  private reclaim(seconds: number, land: Land, report: CivilizationReport): boolean {
    for (const town of this.towns) {
      const usurper = town.grudge && this.towns.find(other => other.id === town.grudge!.id)
      if (usurper && town.age >= SETTLED && this.might(town) > this.might(usurper) * OVERPOWER && this.random() < seconds * CONQUEST) {
        town.grudge = undefined
        this.conquer(town, usurper, land, report, `«${town.name}» отвоевали родную землю у «${usurper.name}»`)
        return true
      }
    }
    return false
  }
  
  private contest(seconds: number, land: Land, report: CivilizationReport): void {
    if (this.reclaim(seconds, land, report)) {
      return
    }
    for (const great of [...this.towns].sort((a, b) => b.people - a.people)) {
      for (const small of this.towns) {
        const starving = great.food < great.people * RESERVE && tieOf(great, small) <= HOSTILE
        const feud = great.grudge?.id === small.id || small.grudge?.id === great.id
        if (feud || small === great || small.people > great.people || small.age < SETTLED || great.age < SETTLED || reachTo(great, small) > (starving ? WARPATH : TERRITORY)) {
          continue
        }
        const tie = tieOf(great, small)
        if (tie > HOSTILE && (hamlet(small) || tie > KINDRED)) {
          this.absorb(great, small, report)
          return
        }
        if (tie > HOSTILE) {
          bond(great, small, -seconds * RIVALS)
          continue
        }
        if (this.might(great) > this.might(small) * OVERPOWER && this.random() < seconds * CONQUEST) {
          this.conquer(great, small, land, report)
          return
        }
      }
    }
  }
  
  private absorb(great: Settlement, small: Settlement, report: CivilizationReport): void {
    const text = `«${small.name}» не выжить рядом с соседом: люди перебрались в «${great.name}»`
    if (small.houses.length < DISTRICT) {
      this.desert(small)
    }
    this.join(great, small, report, DISTRICT, text)
  }
  
  private conquer(great: Settlement, small: Settlement, land: Land, report: CivilizationReport, story = ''): void {
    const lost = Math.floor(small.people * (1 - SURVIVORS))
    small.people -= lost
    small.graves = (small.graves ?? 0) + lost
    small.toll = { ...small.toll, насилие: (small.toll?.насилие ?? 0) + lost }
    this.desert(small)
    great.cheer = great.age + REJOICING
    const exiles = small.people >= EXILES ? Math.floor(small.people / 2) : 0
    small.people -= exiles
    this.join(great, small, report, DISTRICT, story || `«${great.name}» захватили «${small.name}» за землю: уцелевших увели к себе`)
    if (exiles > 0 && this.towns.length < this.limit && this.found(land, great, exiles, report)) {
      const camp = this.towns.at(-1)!
      camp.grudge = { id: great.id, name: small.name }
      bond(camp, great, -0.9)
      this.tell(camp, `Изгнанные из «${small.name}» основали «${camp.name}» и помнят обиду`, 'founded', report)
    } else {
      great.people += exiles
    }
  }
  
  private desert(town: Settlement): void {
    this.left = [...this.left, ...town.houses.map(house => ({ ...house, fire: 0, age: 0 }))].slice(-60)
    town.houses = []
    town.fields = []
    town.gardens = []
  }
  
  private demote(report: CivilizationReport): void {
    for (const town of this.towns) {
      if (town.hall && town.people < DWINDLED_CITY) {
        town.hall = false
        this.tell(town, `${town.name} обезлюдел и больше не зовётся городом`, 'abandoned', report)
      }
    }
  }
  
  private unite(report: CivilizationReport): void {
    for (const capital of [...this.towns].sort((a, b) => b.people - a.people)) {
      const partners = this.towns.filter(other => other !== capital && tieOf(capital, other) > UNION_TIE && Math.hypot(other.x - capital.x, other.z - capital.z) < UNION_REACH)
      const people = partners.reduce((sum, town) => sum + town.people, capital.people)
      if (partners.length < (capital.hall ? 1 : UNION_PARTNERS) || people < UNION_PEOPLE) {
        continue
      }
      capital.hall = true
      capital.cheer = capital.age + REJOICING
      capital.rank = Math.max(capital.rank, UNION_RANK)
      partners.forEach(partner => this.join(capital, partner, report, 1))
      this.tell(capital, `«${capital.name}» стала союзным городом с ратушей: вместе с ней ${partners.map(town => `«${town.name}»`).join(', ')}`, 'growth', report)
      return
    }
  }
  
  private touching(a: Settlement, b: Settlement): boolean {
    if (reachTo(b, a) > MERGING && reachTo(a, b) > MERGING) {
      return false
    }
    const homes = crowdOf(b.houses)
    return a.houses.some(house => homes.any(house, ADJOINING))
  }
  
  private join(great: Settlement, small: Settlement, report: CivilizationReport, district = DISTRICT, story = ''): void {
    const districts = small.houses.length >= district ? [{ x: small.x, z: small.z, axis: small.axis ?? 0, name: small.name }] : []
    great.quarters = [...(great.quarters ?? []), ...districts, ...(small.quarters ?? [])].slice(0, great.hall ? UNION_DISTRICTS : DISTRICTS)
    great.houses = [...great.houses, ...small.houses]
    great.fields = [...great.fields, ...small.fields].filter(field => great.houses.every(house => Math.hypot(house.x - field.x, house.z - field.z) >= 11))
    great.gardens = [...(great.gardens ?? []), ...(small.gardens ?? [])].filter(garden => great.houses.every(house => Math.hypot(house.x - garden.x, house.z - garden.z) >= 6))
    great.people += small.people
    great.food += small.food
    great.wood += small.wood
    great.mills = [...great.mills, ...small.mills]
    great.boats = [...great.boats, ...small.boats]
    great.canals = [...great.canals, ...small.canals]
    great.places = [...(great.places ?? []), ...(small.places ?? [])]
    great.palisade ||= small.palisade
    great.hall ||= small.hall
    great.pier ||= small.pier
    great.ships = Math.min(FLEET, (great.ships ?? 0) + (small.ships ?? 0))
    great.port ??= small.port
    great.weir ??= small.weir
    great.conduit ??= small.conduit
    great.sewer ??= small.sewer
    great.graves = (great.graves ?? 0) + (small.graves ?? 0)
    great.knowledge ??= former(great.tech)
    const known = new Set([...great.knowledge.known, ...(small.knowledge ?? former(small.tech)).known])
    great.knowledge.known = [...known]
    great.tech = Math.max(great.tech, small.tech)
    this.towns = this.towns.filter(town => town !== small)
    for (const town of this.towns) {
      town.parent = town.parent === small.id ? great.id : town.parent
      town.parent = town.parent === town.id ? null : town.parent
      town.route = undefined
      if (town.ties) {
        delete town.ties[small.id]
      }
    }
    report.merged = [...(report.merged ?? []), { from: small.id, into: great.id }]
    this.tell(great, story || `«${small.name}» и «${great.name}» срослись: теперь это одно поселение`, 'growth', report)
  }
  
  private abandon(report: CivilizationReport): void {
    this.towns = this.towns.filter(town => {
      if (town.people >= 1) {
        return true
      }
      this.tell(town, `${town.name} опустело`, 'abandoned', report)
      this.sites = [...this.sites, { x: town.x, z: town.z, name: town.name }].slice(-SITES)
      this.left = [...this.left, ...town.houses.map(house => ({ ...house, fire: 0, age: 0 }))].slice(-60)
      return false
    })
  }
}
