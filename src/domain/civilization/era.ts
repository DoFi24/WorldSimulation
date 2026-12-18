import type { ChronicleEntry } from '../chronicle/Chronicle'
import { statesOf } from './realm'
import type { Settlement } from './settlement'

export interface Reckoning {
  title: string
  towns: number
  people: number
  states: number
  lately: string
}

const ERAS = ['Эпоха собирателей', 'Эпоха земледельцев', 'Эпоха ремесла', 'Эпоха металла']
const CITIES = 'Эпоха городов'
const WINDOW_YEARS = 50

export function reckoning(towns: readonly Settlement[], entries: readonly ChronicleEntry[], year: number): Reckoning {
  const living = towns.filter(town => town.houses.length > 0)
  const tech = Math.max(0, ...living.map(town => town.tech))
  const title = living.some(town => town.hall) ? CITIES : ERAS[Math.min(ERAS.length - 1, tech)]
  const recent = entries.filter(entry => entry.year > year - WINDOW_YEARS)
  const count = (topics: string[]) => recent.filter(entry => entry.topic !== undefined && topics.includes(entry.topic)).length
  const parts = [
    count(['founded']) > 0 ? `основано ${count(['founded'])}` : '',
    count(['abandoned']) > 0 ? `опустело ${count(['abandoned'])}` : '',
    count(['conflict']) > 0 ? `схваток ${count(['conflict'])}` : '',
    count(['disease']) > 0 ? `поветрий ${count(['disease'])}` : '',
  ].filter(Boolean)
  return {
    title,
    towns: living.length,
    people: Math.round(living.reduce((sum, town) => sum + town.people, 0)),
    states: new Set(statesOf(living).values()).size,
    lately: parts.length > 0 ? `за ${WINDOW_YEARS} лет: ${parts.join(', ')}` : '',
  }
}
