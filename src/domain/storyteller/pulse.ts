import type { Settlement } from '../civilization/Civilization'
import { NEIGHBOURHOOD, stanceOf } from '../civilization/relations'

export interface TownPulse {
  id: number
  name: string
  x: number
  z: number
  people: number
  stores: number
  hunger: number
  crowding: number
  sickness: number
  fields: number
  houses: number
  friends: number[]
  foes: number[]
  neighbours: number[]
}

export interface Pulse {
  year: number
  season: number
  towns: TownPulse[]
  wolves: number
}

const RESERVE = 9
const ROOMY = 7

const share = (value: number) => Math.max(0, Math.min(1, value))

export function pulseOf(towns: readonly Settlement[], year: number, season: number, wolves: number): Pulse {
  return {
    year,
    season,
    wolves,
    towns: towns.map(town => {
      const near = towns.filter(other => other !== town && Math.hypot(other.x - town.x, other.z - town.z) < NEIGHBOURHOOD)
      return {
        id: town.id,
        name: town.name,
        x: town.x,
        z: town.z,
        people: town.people,
        stores: town.food / Math.max(1, town.people),
        hunger: share(1 - town.food / Math.max(1, town.people * RESERVE)),
        crowding: share((town.people / Math.max(1, town.houses.length) - ROOMY / 2) / ROOMY + town.people / 1500),
        sickness: share(((town.tainted ?? 0) > 0 ? 0.6 : 0) + (town.ailing ?? 0) / Math.max(1, town.people * 0.2)),
        fields: town.fields.length,
        houses: town.houses.length,
        friends: near.filter(other => stanceOf(town, other) === 'friend').map(other => other.id),
        foes: near.filter(other => stanceOf(town, other) === 'foe').map(other => other.id),
        neighbours: near.map(other => other.id),
      }
    }),
  }
}
