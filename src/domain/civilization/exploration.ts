import type { Land, Point } from '../life/Land'
import type { AnimalKind } from '../life/species'

export type PlaceKind = 'spring' | 'cave' | 'ore' | 'meadow' | 'herd'

export interface Place extends Point {
  kind: PlaceKind
  beast?: AnimalKind
}

export const PLACES: Record<PlaceKind, string> = { spring: 'родник', cave: 'пещеру', ore: 'рудные камни', meadow: 'тучный луг', herd: 'дикое стадо' }

const CELL = 32
const EACH = 3
const APART = 90
const BEASTS: AnimalKind[] = ['mouflon', 'aurochs', 'horse']

const chance = (point: Point): number => {
  const value = Math.sin(Math.floor(point.x / CELL) * 91.7 + Math.floor(point.z / CELL) * 47.3) * 43758.5453
  return value - Math.floor(value)
}

export function placeAt(point: Point, land: Land, towns: readonly Point[]): Place | null {
  const at = { x: point.x, z: point.z }
  const beast = land.wildlife?.find(animal => BEASTS.includes(animal.kind) && Math.hypot(animal.x - point.x, animal.z - point.z) < 50)
  if (beast) {
    return { ...at, kind: 'herd', beast: beast.kind }
  }
  const spot = land.sample(point.x, point.z)
  if (spot.lava > 0 || spot.fire > 0) {
    return null
  }
  const around = [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([dx, dz]) => land.sample(point.x + dx, point.z + dz))
  const slope = Math.max(...around.map(near => Math.abs(near.height - spot.height)))
  if (spot.water < 0.05 && slope > 4) {
    const luck = chance(point)
    return luck < 0.25 ? { ...at, kind: 'cave' } : luck > 0.75 ? { ...at, kind: 'ore' } : null
  }
  if (spot.water > 0.05 && spot.water < 0.6 && around.some(near => near.height > spot.height + 0.5)) {
    return { ...at, kind: 'spring' }
  }
  const lush = spot.water < 0.05 && spot.grass > 0.6 && spot.snow < 0.3 && slope < 3
  return lush && towns.every(town => Math.hypot(town.x - point.x, town.z - point.z) > 160) ? { ...at, kind: 'meadow' } : null
}

export function remember(places: readonly Place[], found: Place): Place[] | null {
  const alike = places.filter(place => place.kind === found.kind && place.beast === found.beast)
  if (alike.length >= EACH || alike.some(place => Math.hypot(place.x - found.x, place.z - found.z) < APART)) {
    return null
  }
  return [...places, found]
}
