import { YEAR_SECONDS } from './Calendar'

export type PaceId = 'hour' | 'day' | 'week' | 'month' | 'year'

export interface Pace {
  id: PaceId
  title: string
  perYear: number
  step: number | null
}

export const PACES: Pace[] = [
  { id: 'hour', title: 'Час', perYear: 365 * 24, step: null },
  { id: 'day', title: 'День', perYear: 365, step: null },
  { id: 'week', title: 'Неделя', perYear: 52, step: 4 },
  { id: 'month', title: 'Месяц', perYear: 12, step: 8 },
  { id: 'year', title: 'Год', perYear: 1, step: 12 },
]

export const LISTED_PACES: Pace[] = PACES.filter(pace => pace.id !== 'year')

const MONTHS = ['март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь', 'январь', 'февраль']
const MONTH_DAYS = [31, 30, 31, 30, 31, 31, 30, 31, 30, 31, 31, 28]
const YEAR_DAYS = 365

export const paceOf = (id: PaceId): Pace => PACES.find(pace => pace.id === id)!

export const flowOf = (id: PaceId): number => YEAR_SECONDS / paceOf(id).perYear

export const isChronicle = (id: PaceId): boolean => paceOf(id).step !== null

export function dateOf(elapsed: number): { year: number; month: string; day: number; hour: number } {
  const days = (elapsed / YEAR_SECONDS) * YEAR_DAYS
  let left = Math.floor(days % YEAR_DAYS)
  const month = MONTH_DAYS.findIndex(length => {
    if (left < length) {
      return true
    }
    left -= length
    return false
  })
  return { year: Math.floor(days / YEAR_DAYS) + 1, month: MONTHS[month], day: left + 1, hour: Math.floor((days % 1) * 24) }
}
