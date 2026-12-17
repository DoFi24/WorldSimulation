import { areaShare } from '../world/WorldSize'
import type { Random } from '../world/noise'
import { revive, type Animal, type Carcass, type SavedAnimal } from './animal'
import { alarm, decide, feeds, type Surroundings } from './behaviour'
import { Grid } from './Grid'
import { Scent } from './Scent'
import type { Impact, Land, LandSample, News, Point } from './Land'
import { steer, wrapAngle } from './motion'
import { KINDS, SPECIES, type AnimalKind } from './species'

export { SPECIES, type AnimalKind } from './species'
export type { Animal, AnimalState, Carcass, SavedAnimal } from './animal'

export interface EcosystemReport {
  lost: number
  grazed: Point[]
  seeded: Point[]
  dams: Point[]
  fertilized: Point[]
  news: News[]
}

export interface EcosystemState {
  herd: SavedAnimal[]
  born: number
  next: number
  carcasses?: Carcass[]
}

const BREEDING_SEASON = [1.5, 1.1, 0.6, 0.2]
const WINTER = 3
const ROT_SECONDS = 60
const STRIDE_SECONDS = 0.2
const CROWD = 14
const LETHAL = 0.9

export class Ecosystem {
  private herd: Animal[] = []
  private remains: Carcass[] = []
  private readonly scent = new Scent()
  private born = 0
  private next = 0
  private killed = 0
  private night = false
  private season = 0
  private outbreak = new Set<AnimalKind>()
  
  private share = 1
  
  constructor(private readonly random: Random) {}
  
  expanse(plotMeters: number): void {
    this.share = areaShare(plotMeters)
  }
  
  private limit(kind: AnimalKind): number {
    return Math.round(SPECIES[kind].limit * this.share)
  }
  
  animals(): readonly Animal[] {
    return this.herd
  }
  
  carcasses(): readonly Carcass[] {
    return this.remains
  }
  
  count(kind: AnimalKind): number {
    return this.herd.filter(animal => animal.kind === kind).length
  }
  
  births(): number {
    return this.born
  }
  
  snapshot(): Required<EcosystemState> & { herd: Animal[] } {
    return structuredClone({ herd: this.herd, born: this.born, next: this.next, carcasses: this.remains })
  }
  
  restore(state: EcosystemState): void {
    const copy = structuredClone(state)
    this.herd = copy.herd.map(revive)
    this.remains = copy.carcasses ?? []
    this.born = copy.born
    this.next = copy.next
    this.outbreak.clear()
  }
  
  setNight(night: boolean): void {
    this.night = night
  }
  
  setSeason(season: number): void {
    this.season = season
  }
  
  clear(): void {
    this.herd = []
    this.remains = []
    this.born = 0
    this.killed = 0
    this.scent.clear()
    this.outbreak.clear()
  }
  
  introduce(kind: AnimalKind, x: number, z: number, home: Point): void {
    if (this.count(kind) >= this.limit(kind)) {
      return
    }
    const animal = this.spawn(kind, x, z, SPECIES[kind].maturity)
    animal.hx = home.x
    animal.hz = home.z
    this.herd.push(animal)
  }
  
  release(kind: AnimalKind, point: Point): void {
    this.herd.push(this.spawn(kind, point.x, point.z, SPECIES[kind].maturity))
  }
  
  remove(point: Point, radius: number): number {
    const before = this.herd.length
    this.herd = this.herd.filter(animal => Math.hypot(animal.x - point.x, animal.z - point.z) > radius)
    return before - this.herd.length
  }
  
  rehome(from: Point, to: Point): void {
    for (const animal of this.herd) {
      if (Math.hypot(animal.hx - from.x, animal.hz - from.z) < 1) {
        animal.hx = to.x
        animal.hz = to.z
      }
    }
  }
  
  scatter(point: Point): void {
    this.remains.push({ id: this.next++, x: point.x, z: point.z, meat: 3, age: 0, plant: true })
  }
  
  startle(point: Point, radius: number): void {
    for (const animal of this.herd) {
      if (Math.hypot(animal.x - point.x, animal.z - point.z) < radius + 20) {
        alarm(animal, point)
      }
    }
  }
  
  impact({ kind, x, z, radius, force }: Impact): void {
    const dead = new Set<Animal>()
    for (const animal of this.herd) {
      const gap = Math.hypot(animal.x - x, animal.z - z)
      if (gap >= radius) {
        continue
      }
      const felt = force * (1 - gap / radius)
      const airborne = SPECIES[animal.kind].gait.ground === 'air'
      if (felt > LETHAL && !(airborne && kind !== 'wind')) {
        dead.add(animal)
        this.remains.push({ id: animal.id, x: animal.x, z: animal.z, meat: SPECIES[animal.kind].meat, age: 0 })
        continue
      }
      alarm(animal, { x, z })
      const away = Math.atan2(animal.z - z, animal.x - x)
      const swirl = kind === 'wind' ? Math.PI / 2 : 0
      animal.x += Math.cos(away + swirl) * felt * 12
      animal.z += Math.sin(away + swirl) * felt * 12
      animal.energy -= felt * 0.2
    }
    if (dead.size > 0) {
      this.herd = this.herd.filter(animal => !dead.has(animal))
      this.killed += dead.size
    }
  }
  
  track(point: Point, strength: number): void {
    this.scent.leave(point, strength)
  }
  
  take(id: number): void {
    const before = this.herd.length
    this.herd = this.herd.filter(animal => animal.id !== id)
    this.killed += before - this.herd.length
  }
  
  feed(id: number, amount: number): void {
    const animal = this.herd.find(candidate => candidate.id === id)
    if (animal) {
      animal.energy = Math.min(1, animal.energy + amount)
      animal.state = 'wander'
    }
  }
  
  advance(seconds: number, land: Land): EcosystemReport {
    const report: EcosystemReport = { lost: this.killed, grazed: [], seeded: [], dams: [], fertilized: [], news: [] }
    this.killed = 0
    const census = new Map<AnimalKind, number>()
    this.herd.forEach(animal => census.set(animal.kind, (census.get(animal.kind) ?? 0) + 1))
    const world: Surroundings = { land, grid: new Grid(this.herd), byId: new Map(this.herd.map(animal => [animal.id, animal])), carcasses: this.remains, census, night: this.night, season: this.season, random: this.random, scent: this.scent }
    this.scent.fade(seconds)
    for (const animal of this.herd) {
      if (SPECIES[animal.kind].diet === 'graze' && animal.speed > 0.3) {
        this.scent.leave(animal, 1)
      }
      decide(animal, seconds, world)
      this.touch(animal, seconds, land, report)
    }
    this.migrate(seconds, land)
    const alive = this.herd.filter(animal => this.survives(animal, land))
    report.lost += this.herd.length - alive.length
    this.herd = alive
    this.rot(seconds, report)
    this.breed(seconds)
    this.spread(seconds, report)
    this.immigrate(seconds, land)
    return report
  }
  
  move(seconds: number, land: Land): void {
    const byId = new Map(this.herd.map(animal => [animal.id, animal]))
    const dead = new Set<Animal>()
    for (let left = seconds; left > 1e-6; left -= STRIDE_SECONDS) {
      const step = Math.min(left, STRIDE_SECONDS)
      for (const animal of this.herd) {
        if (dead.has(animal)) {
          continue
        }
        const quarry = animal.state === 'hunt' && animal.target !== null ? byId.get(animal.target) : undefined
        if (quarry && !dead.has(quarry)) {
          animal.course = Math.atan2(quarry.z - animal.z, quarry.x - animal.x)
          if (Math.hypot(quarry.x - animal.x, quarry.z - animal.z) < 3 + animal.speed * step) {
            this.strike(animal, quarry, dead)
          }
        }
        steer(animal, step, land, SPECIES[animal.kind].gait)
      }
    }
    this.spaceOut(land)
    if (dead.size > 0) {
      this.herd = this.herd.filter(animal => !dead.has(animal))
      this.killed += dead.size
    }
  }
  
  private spaceOut(land: Land): void {
    const grounded = this.herd.filter(animal => SPECIES[animal.kind].gait.ground !== 'air')
    const grid = new Grid(grounded)
    for (const animal of grounded) {
      const room = SPECIES[animal.kind].room
      for (const other of grid.near(animal, room)) {
        if (other === animal) {
          continue
        }
        const dx = animal.x - other.x
        const dz = animal.z - other.z
        const gap = Math.hypot(dx, dz)
        const angle = gap > 0.001 ? Math.atan2(dz, dx) : animal.id
        const push = Math.max(0, room - gap) * 0.25
        const x = animal.x + Math.cos(angle) * push
        const z = animal.z + Math.sin(angle) * push
        const spot = land.sample(x, z)
        const fits = SPECIES[animal.kind].gait.ground === 'water' ? spot.water > 0.3 : SPECIES[animal.kind].gait.ground !== 'land' || spot.water <= 0.4
        if (fits && push > 0) {
          animal.x = x
          animal.z = z
        }
      }
    }
  }
  
  private strike(hunter: Animal, quarry: Animal, dead: Set<Animal>): void {
    const chance = quarry.stamina > 0.3 ? 0.55 : 0.9
    if (this.random() > chance) {
      quarry.heading = wrapAngle(quarry.heading + (this.random() > 0.5 ? 1.4 : -1.4))
      quarry.course = quarry.heading
      hunter.speed *= 0.3
      hunter.stamina = Math.max(0, hunter.stamina - 0.2)
      return
    }
    dead.add(quarry)
    this.remains.push({ id: quarry.id, x: quarry.x, z: quarry.z, meat: SPECIES[quarry.kind].meat, age: 0 })
    hunter.energy = Math.min(1, hunter.energy + 0.25)
    hunter.target = null
    hunter.state = 'eat'
    hunter.pace = 0
  }
  
  private touch(animal: Animal, seconds: number, land: Land, report: EcosystemReport): void {
    const at = () => ({ x: animal.x, z: animal.z })
    const diet = SPECIES[animal.kind].diet
    if (diet === 'graze' && !SPECIES[animal.kind].domestic && animal.state === 'graze' && report.grazed.length < 6 && this.random() < seconds * 0.02) {
      report.grazed.push(at())
    }
    if (diet === 'forage' && animal.state === 'graze' && report.seeded.length < 3 && this.random() < seconds * 0.006) {
      report.seeded.push(at())
    }
    if (diet === 'dam' && animal.state !== 'sleep' && report.dams.length < 2 && land.sample(animal.x, animal.z).water > 0.1 && this.random() < seconds * 0.02) {
      report.dams.push(at())
    }
  }
  
  private migrate(seconds: number, land: Land): void {
    for (const animal of this.herd) {
      if (SPECIES[animal.kind].diet !== 'forage') {
        continue
      }
      if (this.season === WINTER && animal.state !== 'leave' && this.random() < seconds * 0.03) {
        animal.state = 'leave'
        animal.course = animal.z < land.plotMeters / 2 ? -Math.PI / 2 : Math.PI / 2
        animal.pace = SPECIES[animal.kind].speed
      }
    }
  }
  
  private survives(animal: Animal, land: Land): boolean {
    const species = SPECIES[animal.kind]
    if (animal.energy <= 0 || animal.age > species.lifespan) {
      return false
    }
    if (animal.state === 'leave') {
      return animal.z > 8 && animal.z < land.plotMeters - 8
    }
    if (species.gait.ground === 'air') {
      return true
    }
    const spot: LandSample = land.sample(animal.x, animal.z)
    if (species.gait.ground === 'water') {
      return spot.water > 0.15 && spot.lava < 0.05 && (spot.foul ?? 0) < 0.6
    }
    const drowned = species.gait.ground === 'land' && spot.water > 2.5
    return spot.lava < 0.1 && spot.fire < 0.6 && !drowned
  }
  
  private rot(seconds: number, report: EcosystemReport): void {
    this.remains = this.remains.filter(carcass => {
      carcass.age += seconds
      if (carcass.meat > 0.01 && carcass.age < ROT_SECONDS) {
        return true
      }
      report.fertilized.push({ x: carcass.x, z: carcass.z })
      return false
    })
  }
  
  private breed(seconds: number): void {
    for (const kind of KINDS) {
      const species = SPECIES[kind]
      const group = this.herd.filter(animal => animal.kind === kind)
      if (group.length === 0) {
        continue
      }
      const grid = new Grid(group)
      let size = group.length
      for (const parent of group) {
        const ready = parent.energy > 0.7 && parent.age > species.maturity && !parent.sick && parent.water > 0.2
        if (size >= this.limit(kind) || species.domestic || !ready || this.random() > seconds * species.breeding * BREEDING_SEASON[this.season]) {
          continue
        }
        if (grid.near(parent, 16).length > CROWD) {
          continue
        }
        const mate = grid.near(parent, 90).find(other => other !== parent && other.age > species.maturity)
        if (!mate) {
          continue
        }
        parent.energy -= 0.2
        const child = this.spawn(kind, parent.x + this.random() * 4, parent.z + this.random() * 4, 0)
        const inherit = (a: number, b: number) => Math.min(1.4, Math.max(0.7, ((a + b) / 2) * (1 + (this.random() - 0.5) * 0.12)))
        child.genes = { speed: inherit(parent.genes.speed, mate.genes.speed), sight: inherit(parent.genes.sight, mate.genes.sight), size: inherit(parent.genes.size, mate.genes.size) }
        child.mother = parent.id
        child.hx = parent.hx
        child.hz = parent.hz
        this.herd.push(child)
        this.born++
        size++
      }
    }
  }
  
  private spread(seconds: number, report: EcosystemReport): void {
    const grid = new Grid(this.herd)
    for (const animal of this.herd.filter(candidate => candidate.sick)) {
      for (const other of grid.near(animal, 14)) {
        if (!other.sick && SPECIES[other.kind].gait.ground !== 'water' && this.random() < seconds * (other.kind === animal.kind ? 0.06 : 0.02)) {
          other.sick = true
        }
      }
      if (this.random() < seconds * 0.03) {
        animal.sick = false
      }
    }
    for (const kind of ['rabbit', 'deer', 'bird', 'sheep', 'chicken'] as const) {
      const group = this.herd.filter(animal => animal.kind === kind)
      if (!group.some(animal => animal.sick)) {
        this.outbreak.delete(kind)
      }
      if (group.length > this.limit(kind) * 0.6 && this.random() < seconds * 0.008) {
        const first = group[Math.floor(this.random() * group.length)]
        if (grid.near(first, 30).filter(other => other.kind === kind).length > 5) {
          first.sick = true
          if (!this.outbreak.has(kind)) {
            this.outbreak.add(kind)
            report.news.push({ text: `Скученность вызвала болезнь у ${SPECIES[kind].plural}`, point: { x: first.x, z: first.z }, topic: 'disease' })
          }
        }
      }
    }
  }
  
  private immigrate(seconds: number, land: Land): void {
    for (const kind of KINDS) {
      const species = SPECIES[kind]
      if (species.domestic || this.count(kind) >= 3 || this.random() > seconds * (species.prey.length > 0 ? 0.03 : 0.08) || (this.season === WINTER && species.gait.ground === 'air' && species.diet === 'forage')) {
        continue
      }
      if (species.prey.length > 0 && species.prey.reduce((sum, prey) => sum + this.count(prey), 0) < 20) {
        continue
      }
      for (let attempt = 0; attempt < 12; attempt++) {
        const x = this.random() * land.plotMeters
        const z = this.random() * land.plotMeters
        const spot = land.sample(x, z)
        const home = species.diet === 'hunt' ? spot.water < 0.1 : feeds(kind, spot)
        if (!home || spot.lava > 0 || spot.fire > 0) {
          continue
        }
        for (let i = 0; i < species.litter; i++) {
          const newcomer = this.spawn(kind, x + this.random() * 8, z + this.random() * 8, species.maturity)
          newcomer.hx = x
          newcomer.hz = z
          this.herd.push(newcomer)
        }
        break
      }
    }
  }
  
  private spawn(kind: AnimalKind, x: number, z: number, age: number): Animal {
    const heading = this.random() * Math.PI * 2
    return revive({ id: this.next++, kind, x, z, heading, energy: 0.75, age, sick: false })
  }
}
