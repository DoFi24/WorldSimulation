import type { Situation } from '../knowledge/learning'
import type { Land, Point } from '../life/Land'
import type { AnimalKind } from '../life/species'
import type { Settlement } from './Civilization'
import { NEIGHBOURHOOD } from './relations'

const WATER_REACH = [40, 70, 100, 140, 180]
const ROCK_REACH = [70, 120, 180, 230]
const WOOD_REACH = [40, 80, 120, 170]
const ROAM = 320
const RESERVE = 9
const PLENTY = 16

const around = (center: Point, radius: number): Point[] => Array.from({ length: 12 }, (_, i) => ({ x: center.x + Math.cos((i * Math.PI) / 6) * radius, z: center.z + Math.sin((i * Math.PI) / 6) * radius }))
const share = (value: number) => Math.min(1, Math.max(0, value))

export function situationOf(town: Settlement, land: Land, towns: readonly Settlement[], room: number, minerals?: { ore?: boolean; clay?: boolean }): Situation {
  const here = land.sample(town.x, town.z)
  const reaches = (radii: number[], fits: (point: Point) => boolean) => radii.some(radius => around(town, radius).some(fits))
  const water = reaches(WATER_REACH, point => land.sample(point.x, point.z).water > 0.3)
  const rock = reaches(ROCK_REACH, point => {
    const spot = land.sample(point.x, point.z)
    return spot.water < 0.05 && Math.abs(land.sample(point.x + 8, point.z).height - spot.height) + Math.abs(land.sample(point.x, point.z + 8).height - spot.height) > 4
  })
  const beasts = (land.wildlife ?? []).filter(animal => Math.hypot(animal.x - town.x, animal.z - town.z) < ROAM)
  const wild = new Set<AnimalKind>(beasts.map(animal => animal.kind))
  const lurking = beasts.some(animal => (animal.kind === 'wolf' || animal.kind === 'bear') && Math.hypot(animal.x - town.x, animal.z - town.z) < 150)
  const worked = town.fields
  const tired = worked.filter(field => field.fallow || (field.soil ?? 1) < 0.55).length
  const places = town.places ?? []
  places.forEach(place => place.beast && wild.add(place.beast))
  const marked = (kind: string) => places.some(place => place.kind === kind)
  return {
    people: town.people,
    hunger: share(1 - town.food / Math.max(1, town.people * RESERVE)),
    cold: share((6 - here.temperature) / 14 + ((town.chill ?? 0) > 0 ? 0.5 : 0)),
    drought: (land.rain ?? 1) === 0 && here.grass < 0.25 && here.temperature > 12 ? 1 : 0,
    sickness: share(((town.tainted ?? 0) > 0 ? 0.8 : 0) + (town.ailing ?? 0) / Math.max(1, town.people * 0.2)),
    predators: share((town.losses ?? 0) * 0.6 + (lurking ? 0.3 : 0)),
    floods: town.flood !== undefined ? 1 : 0,
    fires: share(town.burnt ?? 0),
    ruin: share((town.ruins?.length ?? 0) / 3),
    exhaustion: worked.length > 0 ? share((tired / worked.length) * 1.5) : 0,
    crowding: share((town.people - room * 3) / Math.max(1, room)),
    surplus: share((town.food - town.people * PLENTY) / Math.max(1, town.people * PLENTY)),
    water: water || marked('spring'),
    coast: Boolean(town.port),
    clay: water,
    ore: minerals?.ore ?? (rock || marked('ore') || marked('cave')),
    pit: minerals?.clay ?? water,
    rock: rock || marked('ore') || marked('cave'),
    forest: reaches(WOOD_REACH, point => land.sample(point.x, point.z).trees > 0.2),
    snow: here.snow > 0.2 || here.temperature < 0,
    neighbours: towns.filter(other => other !== town && Math.hypot(other.x - town.x, other.z - town.z) < NEIGHBOURHOOD).length,
    wild,
  }
}
