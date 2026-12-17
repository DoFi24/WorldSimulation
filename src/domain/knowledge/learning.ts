import type { AnimalKind } from '../life/species'
import type { Random } from '../world/noise'
import { DISCOVERIES, discoveryOf, type Discovery, type DiscoveryId, type Field } from './discoveries'

export interface Situation {
  people: number
  hunger: number
  cold: number
  drought: number
  sickness: number
  predators: number
  floods: number
  fires: number
  ruin: number
  exhaustion: number
  crowding: number
  surplus: number
  water: boolean
  coast?: boolean
  clay: boolean
  ore: boolean
  pit: boolean
  rock: boolean
  forest: boolean
  snow: boolean
  neighbours: number
  wild: ReadonlySet<AnimalKind>
}

export interface Mind {
  known: DiscoveryId[]
  trials: Partial<Record<DiscoveryId, number>>
}

export type Bent = Partial<Record<Field, number>>

export const temperament = (random: Random): Bent => Object.fromEntries(BENTS.map(field => [field, 0.35 + random() * 1.3]))

export interface Lesson {
  learned: DiscoveryId[]
  trying: DiscoveryId[]
}

const FORMER: DiscoveryId[][] = [
  ['fields', 'garden', 'manure', 'well', 'nets', 'fowl', 'herding', 'woodwork', 'spring', 'palisade', 'levee', 'barter'],
  ['irrigation', 'cattle', 'dogs', 'pottery'],
  ['mill', 'boats', 'stone', 'wheel'],
  ['metal'],
]

const PACE = 0.2
const TEACHING = 0.001
const BENTS: Field[] = ['Еда', 'Вода', 'Звери', 'Ремесло', 'Защита', 'Общество']
const INSIGHT = 0.001
const DWINDLED = 6
const FORGETTING = 0.002
const MEMORY = 12
const RECORDED: [DiscoveryId, number][] = [['records', 2], ['writing', 5], ['school', 5]]
const HOMELAND: Record<string, Bent> = {
  meadow: { 'Еда': 1.4, 'Общество': 1.2, 'Защита': 0.6, 'Ремесло': 0.8 },
  river: { 'Вода': 1.4, 'Еда': 1.1, 'Звери': 0.6, 'Ремесло': 0.8 },
  forest: { 'Ремесло': 1.5, 'Защита': 1.3, 'Еда': 0.7, 'Общество': 0.7 },
  steppe: { 'Звери': 1.8, 'Общество': 1.1, 'Ремесло': 0.5, 'Вода': 0.7 },
  swamp: { 'Защита': 1.4, 'Вода': 1.3, 'Общество': 0.6, 'Ремесло': 0.7 },
}

export const memoryOf = (people: number, mind: Mind, extra = 0): number =>
  Math.floor(RECORDED.reduce((room, [id, gain]) => room + (mind.known.includes(id) ? gain : 0), MEMORY + Math.sqrt(Math.max(0, people)) + extra))

export const suited = (bent: Bent, terrain: string): Bent => Object.fromEntries(BENTS.map(field => [field, (bent[field] ?? 1) * (HOMELAND[terrain]?.[field] ?? 1)]))

export const beginnings = (): Mind => ({ known: [], trials: {} })

export const inherited = (mind: Mind, random: Random): Mind => ({ known: mind.known.filter(() => random() < 0.9), trials: {} })

export function former(tech: number): Mind {
  return { known: FORMER.slice(0, tech + 1).flat(), trials: {} }
}

export function knows(holder: { knowledge?: Mind; tech?: number }, id: DiscoveryId): boolean {
  return (holder.knowledge ?? former(holder.tech ?? 0)).known.includes(id)
}

export function eraOf(mind: Mind): number {
  const has = (id: DiscoveryId) => mind.known.includes(id)
  if (has('metal')) {
    return 3
  }
  if (has('mill') || has('boats')) {
    return 2
  }
  return has('irrigation') || has('plough') || has('cattle') ? 1 : 0
}

const DISPLACE = 0.8
const HARD_WON = 1 / 2500

const leaves = (mind: Mind): Discovery[] => {
  const needed = new Set(DISCOVERIES.filter(item => mind.known.includes(item.id)).flatMap(item => item.requires))
  return [...mind.known].reverse().filter(id => !needed.has(id)).map(discoveryOf)
}

function makeRoom(mind: Mind, situation: Situation, coming: Discovery, bent: Bent, extra: number): boolean {
  if (mind.known.length < memoryOf(situation.people, mind, extra)) {
    return true
  }
  const worth = (item: Discovery) => Math.min(1, item.urge(situation) * (bent[item.field] ?? 1)) + item.effort * HARD_WON
  const [weakest] = leaves(mind).filter(item => !coming.requires.includes(item.id)).sort((a, b) => worth(a) - worth(b))
  if (!weakest || worth(weakest) >= worth(coming) * DISPLACE) {
    return false
  }
  mind.known = mind.known.filter(id => id !== weakest.id)
  return true
}

export function study(mind: Mind, situation: Situation, seconds: number, teachers: readonly Mind[], random: Random, bent: Bent = {}, extra = 0): Lesson {
  const lesson: Lesson = { learned: [], trying: [] }
  const known = new Set(mind.known)
  const wit = 0.35 + Math.sqrt(Math.max(0, situation.people)) * 0.16
  for (const item of DISCOVERIES) {
    if (known.has(item.id) || !item.requires.every(id => known.has(id))) {
      continue
    }
    const urge = Math.min(1, item.urge(situation) * (bent[item.field] ?? 1))
    const taught = teachers.some(teacher => teacher.known.includes(item.id))
    if (urge <= 0 && !taught) {
      continue
    }
    const before = mind.trials[item.id] ?? 0
    const insight = random() < seconds * urge * INSIGHT ? random() * 0.15 : 0
    const after = before + (seconds * urge * wit * (0.3 + random() * 1.4)) * PACE / item.effort + insight + (taught ? seconds * TEACHING : 0)
    if (after >= 1 && makeRoom(mind, situation, item, bent, extra)) {
      mind.known.push(item.id)
      delete mind.trials[item.id]
      lesson.learned.push(item.id)
      continue
    }
    mind.trials[item.id] = after >= 1 ? 0.99 : after
    if (before < 0.35 && after >= 0.35) {
      lesson.trying.push(item.id)
    }
  }
  return lesson
}

export function forget(mind: Mind, people: number, seconds: number, random: Random, extra = 0): DiscoveryId | null {
  const dwindled = people < DWINDLED && !mind.known.includes('records') && !mind.known.includes('writing')
  if ((!dwindled && mind.known.length <= memoryOf(people, mind, extra)) || random() > seconds * FORGETTING) {
    return null
  }
  const lost = leaves(mind)[0]?.id
  if (!lost) {
    return null
  }
  mind.known = mind.known.filter(id => id !== lost)
  return lost
}
