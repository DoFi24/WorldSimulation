import type { Settlement } from '../../domain/civilization/Civilization'
import { stageOf } from './houseStyle'

export interface Sight {
  season: number
  daylight: number
  stumps: number
  relics: number
}

const DUSK = 0.6
const CROP_STEPS = 4
const SACKS = 14
const PILES = 12
const GRAVES = 40

const sketch = (town: Settlement): string => {
  const houses = town.houses.reduce((sum, house) => sum + ({ frame: 1, walls: 2, done: 3 })[stageOf(house.built)] + (house.fire ? 1000 : 0) + (house.damage && house.damage > 0.5 ? 100_000 : 0), 0)
  const crops = town.fields.reduce((sum, field) => sum + Math.round((field.crop ?? 0) * CROP_STEPS) + (field.fallow ? 100 : 0), 0)
  return [
    town.id, town.x, town.z, town.houses.length, houses, town.fields.length, crops, town.ruins?.length ?? 0, town.gardens?.length ?? 0,
    Math.min(SACKS, Math.floor(town.food / 40)), Math.min(PILES, Math.floor(town.wood / 3)), Math.min(GRAVES, Math.floor(town.graves ?? 0)),
    town.knowledge?.known.length ?? 0, town.rank, town.hall, Math.floor(town.people / 10), town.weir?.x, town.sewer?.x, town.channel?.length ?? 0, town.places?.length ?? 0, town.shelters?.length ?? 0, Math.max(town.feast ?? 0, town.cheer ?? 0) > town.age,
  ].join(',')
}

export const villageStamp = (towns: readonly Settlement[], { season, daylight, stumps, relics }: Sight, levels: readonly number[] = towns.map(() => 2), view = ''): string => `${season}|${daylight < DUSK}|${stumps}|${relics}|${view}|${towns.map((town, i) => `${levels[i]}:${levels[i] > 0 ? sketch(town) : town.id}`).join('|')}`
