import { SPELLS, type Spell } from '../climate/Spell'
import { knows } from '../knowledge/learning'
import type { Settlement } from './Civilization'
import { MINERALS, type Deposit } from './deposits'
import { LEAN } from './pressure'
import { stanceOf } from './relations'

export interface Surroundings {
  towns: readonly Settlement[]
  harvest: number
  deposits: readonly Deposit[]
  spell?: Spell
}

export interface Outlook {
  lives: string
  troubles: string[]
  ties: string
}

const SHOWN = 3
const LOW_STORES = 3
const BARE = 0.2
const FLOODED = 0.1

const livelihood = (town: Settlement): string => {
  const sources = [
    town.fields.length > 0 && 'поля',
    town.boats.length > 0 && 'рыба',
    (knows(town, 'herding') || knows(town, 'cattle')) && 'скот',
  ].filter(source => source !== false)
  return `Кормятся: ${sources.join(', ') || 'собирательство и охота'}`
}

const starved = (town: Settlement): boolean => town.hungry || town.food < town.people * LOW_STORES

function troublesOf(town: Settlement, { towns, harvest, deposits, spell = 'calm' }: Surroundings): string[] {
  const lean = harvest <= LEAN
  const raided = town.raid ? towns.find(other => other.id === town.raid!.target) : undefined
  const foes = towns.filter(other => other.id !== town.id && stanceOf(town, other) === 'foe')
  const lacks = (mineral: 'ore' | 'clay') => deposits.some(deposit => deposit.kind === mineral) && !town.supply?.includes(mineral)
  const found: [boolean, string][] = [
    [starved(town), lean ? 'Голодают после неурожая' : 'Голодают: еды не хватает'],
    [spell !== 'calm', SPELLS[spell].trouble],
    [raided !== undefined, `Идут войной на «${raided?.name}»`],
    [raided === undefined && foes.length > 0, `Враждуют с «${foes[0]?.name}»`],
    [town.drowned === true, 'Рудник затоплен водой'],
    [town.plague !== undefined, knows(town, 'healer') || knows(town, 'records') ? 'Болезнь: дороги закрыты' : 'Болезнь в деревне'],
    [(town.wet ?? 0) > FLOODED, 'Половодье: вода подошла к домам'],
    [(town.chill ?? 0) > 0, 'Мёрзнут: кончились дрова'],
    [(town.tainted ?? 0) > 0, 'Пьют отравленную воду'],
    [lean && !starved(town) && town.fields.length > 0, 'Неурожайный год: хлеба будет мало'],
    [town.withering === true && (town.hollow ?? 0) > 0, 'Людей убыло, дома пустеют'],
    [(town.woodland ?? 1) <= BARE, 'Лес вокруг вырублен'],
    [knows(town, 'metal') && lacks('ore'), 'Нет руды: металл не даёт города роста'],
    [knows(town, 'brick') && lacks('clay'), 'Нет глины: кирпич не даёт города роста'],
    [town.cramped !== undefined && town.cramped > town.age, 'Тесно: негде строить'],
  ]
  return found.filter(([holds]) => holds).map(([, text]) => text).slice(0, SHOWN)
}

function tiesOf(town: Settlement): string {
  const parts = [
    town.supply?.length && `Есть ${town.supply.map(kind => MINERALS[kind]).join(', ')}`,
  ].filter(part => typeof part === 'string')
  return parts.join('. ')
}

export const outlookOf = (town: Settlement, surroundings: Surroundings): Outlook => ({
  lives: livelihood(town),
  troubles: troublesOf(town, surroundings),
  ties: tiesOf(town),
})
