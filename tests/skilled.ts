import type { Civilization } from '../src/domain/civilization/Civilization'
import { former } from '../src/domain/knowledge/learning'

export function school(people: Civilization, tech = 0): void {
  for (const town of people.settlements()) {
    if (!town.knowledge?.known.includes('fields')) {
      town.knowledge = former(tech)
    }
  }
}
