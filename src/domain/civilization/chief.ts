import type { Resident } from '../people/Folk'
import { describeNature, type Nature } from '../people/nature'
import type { Settlement } from './settlement'

export interface Chief {
  id: number
  name: string
  since: number
  nature: Nature
}

const MIN_AGE = 26
const MAX_AGE = 62
const NEUTRAL = 0.5

const score = (person: Resident): number => {
  const nature = person.nature ?? { bold: NEUTRAL, social: NEUTRAL, curious: NEUTRAL, diligent: NEUTRAL }
  return nature.social * 0.4 + nature.bold * 0.25 + nature.diligent * 0.2 + nature.curious * 0.15 + (person.skill ?? 0) * 0.3 + Math.min(1, (person.age - MIN_AGE) / 30) * 0.2
}

export function electChief(citizens: readonly Resident[]): Resident | undefined {
  return citizens
    .filter(person => person.job !== 'child' && person.age >= MIN_AGE && person.age <= MAX_AGE && person.nature)
    .sort((a, b) => score(b) - score(a) || a.id - b.id)[0]
}

export const isStale = (chief: Chief, citizens: readonly Resident[]): boolean => {
  const person = citizens.find(candidate => candidate.id === chief.id)
  return !person || person.age > MAX_AGE + 8
}

export const nerveOf = (town: Settlement): number => town.chief?.nature.bold ?? NEUTRAL
export const curiosityOf = (town: Settlement): number => town.chief?.nature.curious ?? NEUTRAL
export const sociabilityOf = (town: Settlement): number => town.chief?.nature.social ?? NEUTRAL

export const warlike = (town: Settlement): number => 0.5 + nerveOf(town)
export const studious = (town: Settlement): number => 0.75 + curiosityOf(town) * 0.5
export const trusting = (town: Settlement): number => 0.6 + sociabilityOf(town) * 0.8

export const describeChief = (town: Settlement): string => (town.chief ? `${town.chief.name}, ${describeNature(town.chief.nature)}` : 'нет')
