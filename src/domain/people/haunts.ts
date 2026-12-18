import type { Land, Point } from '../life/Land'
import type { DeathCause } from './death'
import type { Nature } from './nature'

export type HauntKind = 'danger' | 'bounty'
export type HauntSource = DeathCause | 'hunt' | 'fish' | 'wood'

export interface Haunt extends Point {
  kind: HauntKind
  source: HauntSource
  weight: number
  name: string
  told: boolean
}

export interface Mark extends Point {
  town: number
  source: HauntSource
}

const MERGE = 30
const LIMIT = 12
const CAP = 6
const WARY = 1
const KNOWN_DANGER = 2
const KNOWN_BOUNTY = 3
const DANGER_YEARS = 3
const BOUNTY_YEARS = 2
const GAIN: Record<string, number> = { hunt: 0.5, fish: 0.4, wood: 0.4 }
const SAD = 2
const SKIPPED: HauntSource[] = ['старость', 'роды']
const ADJECTIVES: Partial<Record<HauntSource, string>> = {
  хищник: 'Волчья',
  стихия: 'Грозовая',
  холод: 'Стылая',
  жажда: 'Сухая',
  голод: 'Голодная',
  болезнь: 'Моровая',
  насилие: 'Кровавая',
  'несчастный случай': 'Гиблая',
  hunt: 'Охотничья',
  fish: 'Рыбная',
  wood: 'Дровяная',
}

export const isDanger = (source: HauntSource): boolean => !(source in GAIN)

export function terrainWord(point: Point, land: Land): string {
  const spot = land.sample(point.x, point.z)
  if (spot.water > 0.2) {
    return 'переправа'
  }
  const around = [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([dx, dz]) => land.sample(point.x + dx, point.z + dz).height)
  if (Math.max(...around) - Math.min(...around) > 5) {
    return 'круча'
  }
  if (spot.trees > 0.3) {
    return 'роща'
  }
  return spot.height < Math.min(...around) ? 'низина' : 'поляна'
}

export function nameHaunt(source: HauntSource, point: Point, land: Land): string {
  const word = terrainWord(point, land)
  const fishing = source === 'fish' ? 'заводь' : word
  return `${ADJECTIVES[source] ?? 'Памятная'} ${fishing}`
}

export function noteHaunt(haunts: readonly Haunt[], mark: Mark, land: Land): Haunt[] | null {
  if (SKIPPED.includes(mark.source)) {
    return null
  }
  const kind: HauntKind = isDanger(mark.source) ? 'danger' : 'bounty'
  const gain = kind === 'danger' ? SAD : GAIN[mark.source]
  const near = haunts.find(haunt => haunt.kind === kind && Math.hypot(haunt.x - mark.x, haunt.z - mark.z) < MERGE)
  if (near) {
    return haunts.map(haunt => (haunt === near ? { ...haunt, weight: Math.min(CAP, haunt.weight + gain) } : haunt))
  }
  const fresh: Haunt = { x: mark.x, z: mark.z, kind, source: mark.source, weight: gain, name: nameHaunt(mark.source, mark, land), told: false }
  const all = [...haunts, fresh]
  if (all.length <= LIMIT) {
    return all
  }
  const weakest = all.reduce((low, haunt) => (haunt.weight < low.weight ? haunt : low))
  return weakest === fresh ? null : all.filter(haunt => haunt !== weakest)
}

export const isKnown = (haunt: Haunt): boolean => haunt.weight >= (haunt.kind === 'danger' ? KNOWN_DANGER : KNOWN_BOUNTY)

export function fadeHaunts(haunts: readonly Haunt[], seconds: number, yearSeconds: number): Haunt[] {
  return haunts
    .map(haunt => ({ ...haunt, weight: haunt.weight * 0.5 ** (seconds / (yearSeconds * (haunt.kind === 'danger' ? DANGER_YEARS : BOUNTY_YEARS))) }))
    .filter(haunt => haunt.weight > 0.2)
}

export function dreaded(haunts: readonly Haunt[] | undefined, point: Point, nature?: Nature): boolean {
  const nerve = nature?.bold ?? 0.5
  if (nerve > 0.7 || !haunts) {
    return false
  }
  const need = nerve < 0.4 ? WARY : KNOWN_DANGER
  return haunts.some(haunt => haunt.kind === 'danger' && haunt.weight >= need && Math.hypot(haunt.x - point.x, haunt.z - point.z) < MERGE + 10)
}

export function favoured(haunts: readonly Haunt[] | undefined, source: HauntSource, pick: number): Haunt | undefined {
  const rich = (haunts ?? []).filter(haunt => haunt.kind === 'bounty' && haunt.source === source && isKnown(haunt))
  return rich.length > 0 ? rich[pick % rich.length] : undefined
}
