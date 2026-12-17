import type { Random } from '../world/noise'
import type { Animal, Carcass } from './animal'
import type { Grid } from './Grid'
import type { Land, LandSample, Point } from './Land'
import type { Scent } from './Scent'
import { notices } from './senses'
import { SPECIES, type AnimalKind } from './species'

export interface Surroundings {
  land: Land
  grid: Grid<Animal>
  byId: Map<number, Animal>
  carcasses: Carcass[]
  census: Map<AnimalKind, number>
  night: boolean
  season: number
  random: Random
  scent: Scent
}

const THIRSTY = 0.35
const WINTER = 3
const DRIFT = 1.2
const AUTUMN = 2
const HOARDERS: AnimalKind[] = ['beaver', 'rabbit', 'boar']

export const feeds = (kind: AnimalKind, spot: LandSample): boolean => {
  switch (SPECIES[kind].diet) {
    case 'graze':
      return spot.grass > 0.15 && spot.water < 0.3
    case 'forage':
      return spot.trees > 0.1 || spot.grass > 0.5
    case 'dam':
      return spot.water > 0.1 || spot.trees > 0.3
    case 'omni':
      return (spot.trees > 0.3 || spot.grass > 0.5) && spot.water < 0.3
    case 'marsh':
      return spot.water > 0.02 && spot.water < 0.8
    case 'scavenge':
      return spot.grass > 0.3 || spot.trees > 0.3
    case 'swim':
      return spot.water > 0.35
    case 'hunt':
      return false
  }
}

export const isYoung = (animal: Animal): boolean => animal.age < SPECIES[animal.kind].maturity * 0.6

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const bearing = (from: Point, to: Point) => Math.atan2(to.z - from.z, to.x - from.x)

function head(animal: Animal, to: Point, factor: number): void {
  animal.course = bearing(animal, to)
  animal.pace = SPECIES[animal.kind].speed * animal.genes.speed * factor
}

function stop(animal: Animal): void {
  animal.pace = 0
}

function frighten(animal: Animal, from: Point): void {
  animal.fright = 4
  animal.fromX = from.x
  animal.fromZ = from.z
  animal.target = null
  run(animal)
}

function run(animal: Animal): void {
  animal.state = 'flee'
  animal.course = bearing({ x: animal.fromX, z: animal.fromZ }, animal)
  animal.pace = SPECIES[animal.kind].speed * animal.genes.speed * (animal.stamina > 0 ? 1.5 : 0.7)
}

function senses(observer: Animal, target: Point, world: Surroundings, sight: number) {
  return notices(observer, target, { sight: sight * observer.genes.sight, night: world.night && !SPECIES[observer.kind].nocturnal, cover: world.land.sample(target.x, target.z).trees, wind: world.land.wind })
}

function threat(animal: Animal, world: Surroundings): Animal | undefined {
  const sight = SPECIES[animal.kind].sight
  return world.grid
    .near(animal, sight * animal.genes.sight * 1.5)
    .find(other => {
      if (!SPECIES[other.kind].prey.includes(animal.kind) || other.state === 'sleep' || other.state === 'eat') {
        return false
      }
      const hunting = other.state === 'hunt' || other.state === 'stalk'
      if (!hunting && distance(animal, other) > 30) {
        return false
      }
      return senses(animal, other, world, other.state === 'stalk' ? sight * 0.6 : sight)
    })
}

function hoard(animal: Animal, seconds: number, world: Surroundings): void {
  if (!HOARDERS.includes(animal.kind)) {
    return
  }
  if (world.season === AUTUMN && animal.energy > 0.6 && feeds(animal.kind, world.land.sample(animal.x, animal.z))) {
    animal.store = Math.min(1, animal.store + seconds * 0.03)
  }
  if (world.season === WINTER && animal.energy < 0.8 && animal.store > 0) {
    const meal = Math.min(animal.store, seconds * 0.03)
    animal.store -= meal
    animal.energy += meal
  }
}

function escape(animal: Animal, seconds: number, world: Surroundings): boolean {
  if (SPECIES[animal.kind].gait.ground !== 'air') {
    const ahead = world.land.sample(animal.x + Math.cos(animal.heading) * 24, animal.z + Math.sin(animal.heading) * 24)
    const here = world.land.sample(animal.x, animal.z)
    if (ahead.fire > 0.1 || ahead.lava > 0.05 || here.fire > 0.1) {
      frighten(animal, { x: animal.x + Math.cos(animal.heading) * 24, z: animal.z + Math.sin(animal.heading) * 24 })
    }
  }
  const species = SPECIES[animal.kind]
  if (!species.domestic && species.prey.length === 0 && species.gait.ground !== 'air') {
    const archer = world.land.folk?.find(human => human.armed && distance(animal, human) < 30)
    if (archer) {
      frighten(animal, archer)
    }
  }
  if (!species.domestic && species.dangerous && animal.energy >= 0.15) {
    const guard = world.land.folk?.find(human => human.armed && distance(animal, human) < 22)
    const refuge = world.land.guarded?.find(zone => distance(animal, zone) < zone.radius)
    if (guard ?? refuge) {
      frighten(animal, (guard ?? refuge)!)
    }
  }
  const hunter = threat(animal, world)
  if (hunter) {
    frighten(animal, hunter)
    for (const other of world.grid.near(animal, 40)) {
      if (other !== animal && other.kind === animal.kind) {
        frighten(other, hunter)
      }
    }
  }
  if (animal.fright <= 0) {
    if (animal.state !== 'hunt') {
      animal.stamina = Math.min(1, animal.stamina + seconds * 0.08)
    }
    return false
  }
  animal.fright -= seconds
  animal.stamina = Math.max(0, animal.stamina - seconds / 14)
  run(animal)
  return true
}

function followMother(animal: Animal, seconds: number, world: Surroundings): boolean {
  const mother = animal.mother === null ? undefined : world.byId.get(animal.mother)
  if (!mother || !isYoung(animal)) {
    return false
  }
  animal.state = 'follow'
  if (distance(animal, mother) > 6) {
    head(animal, mother, 1.1)
  } else {
    animal.course = mother.heading
    animal.pace = mother.speed
    if (mother.energy > 0.4) {
      animal.energy = Math.min(1, animal.energy + seconds * 0.02)
      animal.water = Math.max(animal.water, mother.water)
    }
  }
  return true
}

function prey(hunter: Animal, world: Surroundings): Animal | undefined {
  const species = SPECIES[hunter.kind]
  const eligible = (other: Animal | undefined): other is Animal => other !== undefined && species.prey.includes(other.kind)
  const current = hunter.target === null ? undefined : world.byId.get(hunter.target)
  if (eligible(current) && distance(hunter, current) < species.sight * 1.5) {
    return current
  }
  for (const mate of world.grid.near(hunter, species.herd * 1.5)) {
    const shared = mate !== hunter && mate.kind === hunter.kind && mate.target !== null ? world.byId.get(mate.target) : undefined
    if (eligible(shared)) {
      return shared
    }
  }
  return world.grid
    .near(hunter, species.sight * 1.5)
    .filter(other => eligible(other) && senses(hunter, other, world, species.sight))
    .sort((a, b) => distance(hunter, a) - distance(hunter, b))[0]
}

function carrion(animal: Animal, seconds: number, world: Surroundings): boolean {
  const carcass = animal.energy < 0.85 ? world.carcasses.find(candidate => !candidate.plant && candidate.meat > 0 && distance(animal, candidate) < SPECIES[animal.kind].sight * 1.5) : undefined
  if (!carcass) {
    return false
  }
  animal.target = null
  if (distance(animal, carcass) > 5) {
    animal.state = 'seek'
    head(animal, carcass, 0.8)
    return true
  }
  animal.state = 'eat'
  stop(animal)
  const bite = Math.min(carcass.meat, seconds * 0.1)
  carcass.meat -= bite
  animal.energy = Math.min(1, animal.energy + bite)
  return true
}

function pile(animal: Animal, seconds: number, world: Surroundings): boolean {
  const diet = SPECIES[animal.kind].diet
  if ((diet !== 'graze' && diet !== 'omni') || animal.energy >= 0.85) {
    return false
  }
  const found = world.carcasses.find(candidate => candidate.plant && candidate.meat > 0 && distance(animal, candidate) < 90)
  if (!found) {
    return false
  }
  if (distance(animal, found) > 5) {
    animal.state = 'seek'
    head(animal, found, 0.8)
    return true
  }
  animal.state = 'eat'
  stop(animal)
  const bite = Math.min(found.meat, seconds * 0.1)
  found.meat -= bite
  animal.energy = Math.min(1, animal.energy + bite)
  return true
}

export function alarm(animal: Animal, from: Point): void {
  frighten(animal, from)
}

function hunt(animal: Animal, seconds: number, world: Surroundings): boolean {
  if (carrion(animal, seconds, world)) {
    return true
  }
  const species = SPECIES[animal.kind]
  const hungry = animal.energy < (species.diet === 'omni' ? 0.5 : world.night === species.nocturnal ? 0.85 : 0.6)
  const quarry = hungry && animal.state !== 'rest' ? prey(animal, world) : undefined
  const human = !quarry && species.dangerous && animal.energy < 0.3 ? world.land.folk?.find(candidate => !candidate.armed && distance(animal, candidate) < 220) : undefined
  if (human) {
    animal.target = null
    animal.state = 'stalk'
    head(animal, human, 0.8)
    return true
  }
  const track = !quarry && hungry && animal.state !== 'rest' && species.gait.ground === 'land' ? world.scent.fresher(animal) : null
  if (track) {
    animal.target = null
    animal.state = 'seek'
    head(animal, track, 0.7)
    return true
  }
  if (!quarry) {
    animal.target = null
    if (animal.state === 'rest' && animal.stamina < 0.6) {
      stop(animal)
      return true
    }
    animal.state = 'wander'
    return false
  }
  animal.target = quarry.id
  animal.course = bearing(animal, quarry)
  const speed = species.speed * animal.genes.speed
  const close = species.gait.ground === 'air' || distance(animal, quarry) < 38 || quarry.state === 'flee'
  if (!close) {
    animal.state = 'stalk'
    animal.pace = speed * 0.45
    return true
  }
  animal.state = 'hunt'
  animal.pace = speed * 1.4
  animal.stamina = Math.max(0, animal.stamina - seconds / 16)
  if (animal.stamina === 0) {
    animal.state = 'rest'
    animal.target = null
    stop(animal)
  }
  return true
}

function adjacentWater(animal: Animal, land: Land): boolean {
  return [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12], [8, 8], [-8, 8], [8, -8], [-8, -8]].some(([dx, dz]) => land.sample(animal.x + dx, animal.z + dz).water > 0.1)
}

function findWater(animal: Animal, land: Land): Point | null {
  if (animal.wx !== null && animal.wz !== null && land.sample(animal.wx, animal.wz).water > 0.1) {
    return { x: animal.wx, z: animal.wz }
  }
  for (let reach = 20; reach <= 280; reach += 20) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8
      const point = { x: animal.x + Math.cos(angle) * reach, z: animal.z + Math.sin(angle) * reach }
      const inside = point.x > 0 && point.z > 0 && point.x < land.plotMeters && point.z < land.plotMeters
      if (inside && land.sample(point.x, point.z).water > 0.1) {
        animal.wx = point.x
        animal.wz = point.z
        return point
      }
    }
  }
  animal.wx = null
  animal.wz = null
  return null
}

function drink(animal: Animal, seconds: number, world: Surroundings): boolean {
  const drinking = animal.state === 'drink' && animal.water < 0.9
  if (SPECIES[animal.kind].thirst === 0 || (!drinking && animal.water >= THIRSTY)) {
    return false
  }
  if (adjacentWater(animal, world.land)) {
    animal.state = 'drink'
    stop(animal)
    animal.water = Math.min(1, animal.water + seconds * 0.15)
    return true
  }
  const source = findWater(animal, world.land)
  if (!source) {
    return false
  }
  animal.state = 'drink'
  head(animal, source, 0.8)
  return true
}

function sleep(animal: Animal, world: Surroundings): boolean {
  const species = SPECIES[animal.kind]
  const hibernating = world.season === WINTER && (species.diet === 'dam' || animal.kind === 'bear')
  const bedtime = hibernating || (species.nocturnal ? !world.night && animal.energy > 0.7 : world.night && animal.energy > 0.35)
  if (!bedtime || species.diet === 'swim' || species.diet === 'marsh') {
    return false
  }
  const home = { x: animal.hx, z: animal.hz }
  if (distance(animal, home) > 12) {
    const far = distance(animal, home) > 120
    if (far) {
      animal.hx = animal.x
      animal.hz = animal.z
    } else {
      animal.state = 'home'
      head(animal, home, 0.7)
      return true
    }
  }
  animal.state = 'sleep'
  stop(animal)
  return true
}

function gather(animal: Animal, world: Surroundings): void {
  const reach = SPECIES[animal.kind].herd
  let x = 0
  let z = 0
  let count = 0
  let leader = animal
  for (const other of world.grid.near(animal, reach * 3)) {
    if (other === animal || other.kind !== animal.kind) {
      continue
    }
    if (other.age > leader.age) {
      leader = other
    }
    if (distance(animal, other) < 4) {
      animal.course = bearing(other, animal)
      return
    }
    x += other.x
    z += other.z
    count++
  }
  const center = { x: x / count, z: z / count }
  if (count > 0 && distance(animal, center) > reach * 0.4) {
    animal.course = bearing(animal, center)
    animal.pace = SPECIES[animal.kind].speed * animal.genes.speed * 0.8
  } else if (leader !== animal) {
    animal.course = leader.course
  }
}

function forage(animal: Animal, seconds: number, world: Surroundings): void {
  const species = SPECIES[animal.kind]
  const speed = species.speed * animal.genes.speed
  animal.course += (world.random() - 0.5) * seconds * 3
  if (feeds(animal.kind, world.land.sample(animal.x, animal.z))) {
    animal.state = 'graze'
    animal.pace = speed * (species.diet === 'graze' || species.diet === 'omni' ? 0.25 : species.diet === 'forage' ? 0.6 : 0.5)
  } else {
    animal.state = animal.energy < 0.6 ? 'seek' : 'wander'
    animal.pace = speed
    if (animal.state === 'seek') {
      for (let i = 0; i < 8; i++) {
        const course = animal.course + (i * Math.PI) / 4
        if (feeds(animal.kind, world.land.sample(animal.x + Math.cos(course) * 45, animal.z + Math.sin(course) * 45))) {
          animal.course = course
          break
        }
      }
    }
  }
  gather(animal, world)
}

function sustain(animal: Animal, seconds: number, world: Surroundings): void {
  const species = SPECIES[animal.kind]
  const asleep = animal.state === 'sleep'
  const winterRest = asleep && world.season === WINTER && (species.diet === 'dam' || animal.kind === 'bear')
  animal.age += seconds
  const air = world.land.sample(animal.x, animal.z).temperature
  const frozen = species.gait.ground !== 'water' && air < -5 ? Math.min(1, (-5 - air) / 15) : 0
  const hot = species.gait.ground !== 'water' && air > 28 ? Math.min(1, (air - 28) / 10) : 0
  animal.water = Math.max(0, animal.water - species.thirst * seconds * (asleep ? 0.3 : 1) * (1 + hot * 2))
  animal.energy -= species.hunger * seconds * frozen
  const effort = (animal.genes.speed + animal.genes.size) / 2
  animal.energy -= species.hunger * seconds * effort * (animal.sick ? 3 : 1) * (winterRest ? 0.2 : asleep ? 0.6 : 1) * (animal.water === 0 ? 2 : 1)
  const ground = world.land.sample(animal.x, animal.z)
  const buried = species.diet !== 'graze' || ground.snow < 0.15 ? 1 : ground.snow < DRIFT ? 0.35 : 0
  if (animal.state !== 'flee' && !winterRest && feeds(animal.kind, ground)) {
    const crowding = (world.census.get(animal.kind) ?? 0) / species.limit
    animal.energy = Math.min(1, animal.energy + seconds * 0.05 * Math.max(0.15, 1 - crowding * 1.1) * (asleep ? 0.4 : 1) * buried)
  }
}

export function decide(animal: Animal, seconds: number, world: Surroundings): void {
  sustain(animal, seconds, world)
  hoard(animal, seconds, world)
  if (animal.state === 'leave') {
    return
  }
  if (escape(animal, seconds, world) || followMother(animal, seconds, world)) {
    return
  }
  if (drink(animal, seconds, world)) {
    return
  }
  const species = SPECIES[animal.kind]
  if (species.prey.length > 0 && hunt(animal, seconds, world)) {
    return
  }
  if (species.diet === 'scavenge' && carrion(animal, seconds, world)) {
    return
  }
  if (pile(animal, seconds, world)) {
    return
  }
  if (species.domestic && distance(animal, { x: animal.hx, z: animal.hz }) > 60) {
    animal.state = 'home'
    head(animal, { x: animal.hx, z: animal.hz }, 0.8)
    return
  }
  if (sleep(animal, world)) {
    return
  }
  forage(animal, seconds, world)
}
