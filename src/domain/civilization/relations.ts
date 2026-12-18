import { trusting, warlike } from './chief'
import { rampart } from './stature'
import { knows } from '../knowledge/learning'
import type { News, Point } from '../life/Land'
import { YEAR_SECONDS } from '../time/Calendar'
import type { Random } from '../world/noise'
import type { Mineral } from './deposits'
import type { Settlement } from './Civilization'

export type Stance = 'friend' | 'neutral' | 'foe'

export interface Raid {
  target: number
  until: number
  prize?: Mineral
}

export const NEIGHBOURHOOD = 420
const WARM = 0.35
const RESERVE = 9
const PLENTY = 16
const MARCH = 75
const PEACE = 240
const COOLING = 0.0004
const KINSHIP = 0.00028
const WARINESS = 0.55
const BLOOD = 0.5
const SHORT = 4
const SPARE = 10
const FIREWOOD = 2
const WOODPILE = 8
const HAGGLING = 120
const TRUST = 0.04
const CARRIAGE = 90
const WARBAND = 60
const SPOILS: Record<Mineral, string> = { ore: 'руду', clay: 'глину', salt: 'соль' }

export const tieOf = (a: Settlement, b: Settlement): number => a.ties?.[b.id] ?? 0

export const stanceOf = (a: Settlement, b: Settlement): Stance => (tieOf(a, b) > WARM ? 'friend' : tieOf(a, b) < -WARM ? 'foe' : 'neutral')

export function bond(a: Settlement, b: Settlement, change: number): void {
  const value = Math.max(-1, Math.min(1, tieOf(a, b) + change))
  a.ties = { ...a.ties, [b.id]: value }
  b.ties = { ...b.ties, [a.id]: value }
}

const starving = (town: Settlement) => town.food < town.people * 2
const rich = (town: Settlement) => town.food > town.people * PLENTY
const coveted = (town: Settlement, other: Settlement): Mineral | undefined => (town.people >= WARBAND ? other.supply?.find(kind => !town.supply?.includes(kind)) : undefined)
const note = (towns: Settlement[], text: string, point: Point): News => {
  towns.forEach(town => (town.log = [text, ...town.log].slice(0, 6)))
  return { text, topic: 'conflict', point: { x: point.x, z: point.z } }
}

function likeness(a: Settlement, b: Settlement): number {
  const fields = Object.keys(a.bent ?? b.bent ?? {}) as (keyof NonNullable<Settlement['bent']>)[]
  if (fields.length === 0) {
    return 1
  }
  const apart = fields.reduce((sum, field) => sum + Math.abs((a.bent?.[field] ?? 1) - (b.bent?.[field] ?? 1)), 0) / fields.length
  return Math.max(0.2, Math.min(1.25, 1.35 - apart * 1.4))
}

function drift(a: Settlement, b: Settlement, seconds: number): void {
  const gap = Math.hypot(a.x - b.x, a.z - b.z)
  const value = tieOf(a, b)
  const cooling = -value * Math.min(1, seconds * COOLING)
  const trading = gap < NEIGHBOURHOOD && (knows(a, 'barter') || knows(b, 'barter')) && value > -WARM ? seconds * KINSHIP * likeness(a, b) : 0
  const envy = gap < NEIGHBOURHOOD && ((a.hungry && rich(b)) || (b.hungry && rich(a))) ? -seconds * 0.003 : 0
  const crowding = gap < 260 ? -seconds * (a.people + b.people > 300 ? 0.0009 : 0.0004) : 0
  bond(a, b, cooling + trading + envy + crowding)
}

function help(giver: Settlement, taker: Settlement): News | null {
  if (!starving(taker) || !rich(giver) || stanceOf(giver, taker) !== 'friend') {
    return null
  }
  const gift = Math.min(giver.food - giver.people * RESERVE, taker.people * RESERVE)
  giver.food -= gift
  taker.food += gift
  taker.shipment = { cargo: 'grain', until: taker.age + 90 }
  return note([giver, taker], `«${giver.name}» делится хлебом с голодающими из «${taker.name}»`, taker)
}

function meet(a: Settlement, b: Settlement, random: Random): News | null {
  if (a.ties?.[b.id] !== undefined || Math.hypot(a.x - b.x, a.z - b.z) >= NEIGHBOURHOOD) {
    return null
  }
  const kin = a.parent === b.id || b.parent === a.id
  bond(a, b, kin ? BLOOD : -random() * WARINESS)
  return stanceOf(a, b) === 'foe' ? note([a, b], `«${a.name}» и «${b.name}» узнали друг о друге и встретили чужаков враждебно`, a) : null
}

function deal(seller: Settlement, buyer: Settlement): News | null {
  const apart = Math.hypot(seller.x - buyer.x, seller.z - buyer.z) >= NEIGHBOURHOOD
  const resting = buyer.dealt !== undefined && buyer.age - buyer.dealt < HAGGLING
  if (apart || resting || stanceOf(seller, buyer) === 'foe' || !(knows(seller, 'barter') || knows(buyer, 'barter'))) {
    return null
  }
  if (buyer.food < buyer.people * SHORT && seller.food > seller.people * SPARE && buyer.wood >= FIREWOOD) {
    const grain = Math.min(seller.food - seller.people * RESERVE, buyer.people * SHORT)
    const logs = Math.min(buyer.wood, Math.max(FIREWOOD, grain / 8))
    seller.food -= grain
    buyer.food += grain
    buyer.wood -= logs
    seller.wood += logs
    return struck(seller, buyer, 'grain', `«${buyer.name}» берёт у «${seller.name}» зерно за дрова`)
  }
  if (buyer.wood < FIREWOOD && seller.wood > WOODPILE && buyer.food > buyer.people * RESERVE) {
    const logs = seller.wood - WOODPILE
    const grain = Math.min(buyer.food - buyer.people * RESERVE, logs * 8)
    seller.wood -= logs
    buyer.wood += logs
    buyer.food -= grain
    seller.food += grain
    return struck(seller, buyer, 'wood', `«${buyer.name}» берёт у «${seller.name}» дрова за зерно`)
  }
  return null
}

function struck(seller: Settlement, buyer: Settlement, cargo: 'grain' | 'wood', text: string): News {
  buyer.dealt = buyer.age
  buyer.shipment = { cargo, until: buyer.age + CARRIAGE }
  bond(seller, buyer, TRUST * trusting(seller) * trusting(buyer))
  return note([seller, buyer], text, buyer)
}

function march(town: Settlement, towns: readonly Settlement[], random: Random, seconds: number): News | null {
  if (town.raid || town.quarrel > town.age || town.people < 8) {
    return null
  }
  const foes = towns.filter(other => other !== town && stanceOf(town, other) === 'foe' && Math.hypot(other.x - town.x, other.z - town.z) < NEIGHBOURHOOD)
  const larder = starving(town) ? foes.find(rich) : undefined
  const owner = larder ? undefined : foes.find(other => coveted(town, other))
  const victim = larder ?? owner
  if (!victim || random() > seconds * (larder ? 0.05 : 0.008) * warlike(town)) {
    return null
  }
  const prize = owner ? coveted(town, owner) : undefined
  town.raid = { target: victim.id, until: town.age + MARCH, prize }
  return note([town, victim], prize ? `Люди из «${town.name}» идут войной на «${victim.name}» за ${SPOILS[prize]}` : `${town.name}: голодные мужчины идут в набег на «${victim.name}»`, town)
}

const ALARM = 60

function strike(town: Settlement, towns: readonly Settlement[], random: Random): News | null {
  const raid = town.raid
  if (!raid || town.age < raid.until) {
    return null
  }
  town.raid = undefined
  town.quarrel = town.age + PEACE
  const victim = towns.find(other => other.id === raid.target)
  if (!victim) {
    return null
  }
  const shield = rampart(victim)
  const repelled = shield !== 'none' && random() < (shield === 'stone' ? 0.9 : 0.6)
  victim.alarm = victim.age + ALARM
  if (repelled) {
    victim.cheer = victim.age + ALARM * 2
  }
  const loot = repelled ? 0 : Math.min(victim.food * 0.3, town.people * RESERVE * 1.5)
  victim.food -= loot
  town.food += loot
  const fallen = (side: Settlement, count: number) => {
    const lost = Math.min(count, Math.max(0, side.people - 1))
    side.people -= lost
    side.toll = { ...side.toll, насилие: (side.toll?.насилие ?? 0) + lost }
  }
  const blood = raid.prize ? Math.ceil(Math.min(town.people, victim.people) * 0.03) : 1
  fallen(town, repelled ? blood * 2 : blood)
  fallen(victim, repelled ? 0 : blood)
  victim.losses = (victim.losses ?? 0) + 1
  bond(town, victim, -0.2)
  if (raid.prize) {
    return note([town, victim], repelled ? `Война за ${SPOILS[raid.prize]}: люди из «${victim.name}» отстояли своё` : `Война за ${SPOILS[raid.prize]}: верх взяли люди из «${town.name}»`, victim)
  }
  return note([town, victim], repelled ? `«${victim.name}» отбила набег из «${town.name}» за частоколом` : `Набег из «${town.name}»: у «${victim.name}» увели часть запасов`, victim)
}

export function relate(towns: readonly Settlement[], seconds: number, random: Random): News[] {
  const news: News[] = []
  for (const [i, a] of towns.entries()) {
    for (const b of towns.slice(i + 1)) {
      const met = meet(a, b, random)
      if (met) {
        news.push(met)
      }
      const before = stanceOf(a, b)
      drift(a, b, seconds)
      const after = stanceOf(a, b)
      if (before !== after && after !== 'neutral') {
        news.push(note([a, b], after === 'friend' ? `«${a.name}» и «${b.name}» заключили дружбу` : `«${a.name}» и «${b.name}» теперь враждуют`, a))
      }
      news.push(...[help(a, b), help(b, a), deal(a, b), deal(b, a)].filter(item => item !== null))
    }
  }
  for (const town of towns) {
    news.push(...[march(town, towns, random, seconds), strike(town, towns, random)].filter(item => item !== null))
  }
  return news
}
