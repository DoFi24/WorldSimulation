import { knows } from '../knowledge/learning'
import type { Settlement } from './settlement'
import { RANKS } from './settlement'

export type Rampart = 'none' | 'fence' | 'stone'

export const HAMLET_HOUSES = 6
export const HAMLET_PEOPLE = 30
const FENCE_HOUSES = 10
const FENCE_PEOPLE = 40
const WALL_HOUSES = 40
const WALL_PEOPLE = 200
const GARRISON_PEOPLE = 80
const WORKSHOP_PEOPLE = 50

export const hamlet = (town: Settlement): boolean => town.houses.length < HAMLET_HOUSES || town.people < HAMLET_PEOPLE

export function rampart(town: Settlement): Rampart {
  if (town.houses.length >= WALL_HOUSES && town.people >= WALL_PEOPLE && (town.hall === true || knows(town, 'walls'))) {
    return 'stone'
  }
  const fenced = (town.palisade || town.hall === true) && town.houses.length >= FENCE_HOUSES && town.people >= FENCE_PEOPLE
  return fenced ? 'fence' : 'none'
}

export const garrison = (town: Settlement): boolean => town.people >= GARRISON_PEOPLE && (town.palisade || town.hall === true || Object.values(town.ties ?? {}).some(tie => tie < -0.2))

export const workshop = (town: Settlement): boolean => town.people >= WORKSHOP_PEOPLE && knows(town, 'woodwork')

export function titleOf(town: Settlement): string {
  if (town.hall) {
    return 'Город'
  }
  return hamlet(town) ? RANKS[0] : RANKS[Math.max(1, town.rank)]
}
