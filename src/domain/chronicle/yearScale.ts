import type { ChronicleEntry, Topic } from './Chronicle'

export type MarkKind = 'good' | 'trouble'

export interface Mark {
  at: number
  year: number
  kind: MarkKind
  count: number
  text: string
  point?: { x: number; z: number }
}

export interface YearScale {
  from: number
  to: number
  now: number
  ticks: number[]
  marks: Mark[]
  journey: { start: number; done: number; total: number } | null
}

const YOUNG = 21
const WINDOW = 40
const TICK = 5
const SEASONS = ['Весна', 'Лето', 'Осень', 'Зима']

const KINDS: Partial<Record<Topic, MarkKind>> = {
  founded: 'good',
  technology: 'good',
  growth: 'good',
  quake: 'trouble',
  eruption: 'trouble',
  meteor: 'trouble',
  tsunami: 'trouble',
  tornado: 'trouble',
  flood: 'trouble',
  wildfire: 'trouble',
  drought: 'trouble',
  disease: 'trouble',
  hunger: 'trouble',
  destroyed: 'trouble',
  abandoned: 'trouble',
  conflict: 'trouble',
  shortage: 'trouble',
}

export const markKindOf = (topic: Topic | undefined): MarkKind | undefined => (topic ? KINDS[topic] : undefined)

export function yearScale(entries: readonly ChronicleEntry[], year: number, journey: { from: number; to: number } | null): YearScale {
  const to = journey ? Math.max(journey.to, year) : Math.max(YOUNG, year)
  const from = Math.max(1, Math.min(to - WINDOW, journey ? Math.floor(journey.from) : Infinity))
  const share = (value: number) => (value - from) / (to - from)
  const ticks: number[] = from === 1 ? [1] : []
  for (let tick = Math.ceil(from / TICK) * TICK; tick <= to; tick += TICK) {
    ticks.push(tick)
  }
  const marks = new Map<string, Mark>()
  for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
    const kind = entry.topic && KINDS[entry.topic]
    if (!kind || entry.year < from) {
      continue
    }
    const key = `${entry.year}:${kind}`
    const known = marks.get(key)
    if (known) {
      known.count++
      continue
    }
    marks.set(key, { at: share(entry.year + SEASONS.indexOf(entry.season) / 4), year: entry.year, kind, count: 1, text: entry.text, point: entry.point })
  }
  return {
    from,
    to,
    now: share(year),
    ticks,
    marks: [...marks.values()].sort((a, b) => a.year - b.year || a.kind.localeCompare(b.kind)),
    journey: journey ? { start: share(journey.from), done: Math.floor(year - journey.from), total: Math.round(journey.to - journey.from) } : null,
  }
}
