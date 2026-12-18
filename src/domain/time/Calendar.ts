export const YEAR_SECONDS = 960

export interface Calendar {
  elapsed: number
}

export interface CalendarInfo {
  year: number
  season: string
  seasonIndex: number
  temperatureShift: number
}

const SEASONS = ['Весна', 'Лето', 'Осень', 'Зима']

export const startCalendar = (): Calendar => ({ elapsed: 0 })

export const OCTOBER_FIRST = (YEAR_SECONDS * 214) / 365

export const advanceCalendar = (calendar: Calendar, seconds: number): Calendar => ({ elapsed: calendar.elapsed + seconds })

const SUMMER_HEAT = 8
const WINTER_COLD = 18

const WINTER_WET = 4

export const winterMoisture = (info: CalendarInfo): number => 1 + (WINTER_WET * Math.max(0, -info.temperatureShift)) / WINTER_COLD

export function calendarInfo(calendar: Calendar): CalendarInfo {
  const phase = (calendar.elapsed % YEAR_SECONDS) / YEAR_SECONDS
  const warmth = Math.sin((phase - 0.125) * Math.PI * 2)
  return {
    year: Math.floor(calendar.elapsed / YEAR_SECONDS) + 1,
    season: SEASONS[Math.floor(phase * 4)],
    seasonIndex: Math.floor(phase * 4),
    temperatureShift: warmth * (warmth > 0 ? SUMMER_HEAT : WINTER_COLD),
  }
}

export const DAY_SECONDS = 120

export interface DayInfo {
  phase: number
  light: number
}

export function dayInfo(clock: number): DayInfo {
  const phase = (clock % DAY_SECONDS) / DAY_SECONDS
  return { phase, light: Math.min(1, Math.max(0.38, Math.sin(phase * Math.PI * 2) * 0.9 + 0.55)) }
}

const TIDE_SECONDS = DAY_SECONDS * 0.517
const SPRING_SECONDS = DAY_SECONDS * 14.8
const TIDE_RANGE = 0.35

export function tide(elapsed: number): number {
  const spring = 0.7 + 0.3 * Math.cos((elapsed / SPRING_SECONDS) * Math.PI * 2)
  return Math.sin((elapsed / TIDE_SECONDS) * Math.PI * 2) * TIDE_RANGE * spring
}
