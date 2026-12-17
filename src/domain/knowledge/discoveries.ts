import type { AnimalKind } from '../life/species'
import type { Situation } from './learning'

export type DiscoveryId =
  | 'garden' | 'fields' | 'irrigation' | 'manure' | 'plough' | 'spring' | 'well' | 'boiling'
  | 'nets' | 'boats' | 'shipbuilding' | 'preserving' | 'cellar'
  | 'dogs' | 'fowl' | 'herding' | 'cattle' | 'horses' | 'riding' | 'wool'
  | 'woodwork' | 'pottery' | 'stone' | 'mill' | 'metal' | 'wheel'
  | 'herbs' | 'palisade' | 'levee' | 'firebreak' | 'scouting' | 'barter' | 'records'
  | 'calendar' | 'watermill' | 'brick' | 'paving' | 'walls' | 'aqueduct' | 'healer' | 'baths' | 'writing' | 'school' | 'market'

export type Field = 'Еда' | 'Вода' | 'Звери' | 'Ремесло' | 'Защита' | 'Общество'

export interface Discovery {
  id: DiscoveryId
  title: string
  field: Field
  story: string
  requires: DiscoveryId[]
  effort: number
  urge: (situation: Situation) => number
}

const either = (...values: number[]) => Math.min(1, values.reduce((sum, value) => sum + value, 0))
const when = (chance: boolean, value: number) => (chance ? value : 0)
const seen = (situation: Situation, kind: AnimalKind) => situation.wild.has(kind)
const crowd = (situation: Situation, from: number) => Math.min(1, Math.max(0, (situation.people - from) / from))

const find = (id: DiscoveryId, title: string, field: Field, effort: number, requires: DiscoveryId[], story: string, urge: (situation: Situation) => number): Discovery => ({ id, title, field, effort, requires, story, urge })

export const DISCOVERIES: Discovery[] = [
  find('garden', 'Огороды', 'Еда', 220, [], 'заметили, что брошенные семена всходят, и вскопали первые грядки', s => when(s.water, either(s.hunger * 2.5, crowd(s, 8) * 0.5, 0.04))),
  find('fields', 'Поля', 'Еда', 450, ['garden'], 'расширили грядки до настоящих полей', s => either(s.hunger * 2, crowd(s, 10) * 0.8)),
  find('irrigation', 'Орошение', 'Еда', 700, ['fields', 'spring'], 'прокопали канавы от воды к посевам', s => when(s.water, either(s.drought, s.hunger * 0.5, crowd(s, 30) * 0.3))),
  find('manure', 'Удобрение навозом', 'Еда', 600, ['fields', 'herding'], 'увидели, что там, где стоял скот, хлеб растёт гуще', s => either(s.exhaustion, s.hunger * 0.4, 0.1)),
  find('plough', 'Плуг', 'Еда', 1200, ['fields', 'cattle', 'woodwork'], 'впрягли быка в заострённое бревно', s => either(s.hunger, crowd(s, 30) * 0.5, 0.05)),
  find('spring', 'Обустройство родников', 'Вода', 250, [], 'расчистили родник и выложили его камнем', s => when(s.water, either(s.sickness, s.drought, crowd(s, 10) * 0.3, 0.05))),
  find('well', 'Колодцы', 'Вода', 700, ['spring', 'woodwork'], 'прокопали землю до воды прямо посреди деревни', s => either(s.drought, s.sickness * 0.6, when(!s.water, 0.5))),
  find('boiling', 'Кипячение воды', 'Вода', 500, ['pottery'], 'стали греть дурную воду в горшках', s => s.sickness),
  find('nets', 'Сети', 'Еда', 350, [], 'сплели из лыка первую сеть', s => when(s.water, either(s.hunger * 0.8, 0.12))),
  find('boats', 'Лодки', 'Общество', 700, ['nets', 'woodwork'], 'выдолбили лодку из бревна', s => when(s.water && s.forest, either(s.hunger * 0.5, s.floods, 0.15))),
  find('shipbuilding', 'Кораблестроение', 'Общество', 900, ['boats', 'woodwork'], 'заложили на берегу первый корабль', s => when(s.coast ?? false, either(s.surplus * 0.5, s.hunger * 0.5, 0.2))),
  find('preserving', 'Вяление и сушка', 'Еда', 350, [], 'развесили мясо и рыбу у дыма, чтобы не портились', s => either(s.surplus * 0.6, s.cold * 0.6, s.hunger * 0.3)),
  find('cellar', 'Погреба', 'Еда', 600, ['preserving'], 'вырыли холодные ямы для запасов', s => either(s.surplus, s.cold * 0.4)),
  find('dogs', 'Собаки', 'Звери', 500, [], 'прикормили волчонка, и он стал сторожить дом', s => when(seen(s, 'wolf'), either(s.predators, 0.2))),
  find('fowl', 'Птичий двор', 'Звери', 300, ['garden'], 'стали держать птиц, клевавших крошки у порога', s => when(seen(s, 'bird') || seen(s, 'chicken'), either(s.hunger * 0.6, 0.2))),
  find('herding', 'Пастбища', 'Звери', 450, [], 'отбили от стада ягнят и огородили им луг', s => when(seen(s, 'mouflon'), either(s.hunger, s.cold * 0.5, 0.15))),
  find('cattle', 'Коровы и быки', 'Звери', 800, ['herding'], 'приучили диких туров к загону', s => when(seen(s, 'aurochs'), either(s.hunger * 0.7, 0.2))),
  find('horses', 'Приручение лошадей', 'Звери', 800, [], 'сумели удержать на привязи дикую лошадь', s => when(seen(s, 'horse'), either(s.crowding * 0.4, when(s.neighbours > 0, 0.3), 0.2))),
  find('riding', 'Верховая езда', 'Звери', 600, ['horses'], 'кто-то сел верхом и не упал', s => either(s.crowding * 0.4, when(s.neighbours > 0, 0.3), 0.25)),
  find('wool', 'Шерсть и тёплая одежда', 'Ремесло', 500, ['herding'], 'свалили из шерсти первую тёплую ткань', s => either(s.cold, when(s.snow, 0.3), 0.05)),
  find('woodwork', 'Плотничество', 'Ремесло', 300, [], 'научились тесать брёвна и вязать углы', s => when(s.forest, either(s.ruin, s.crowding, 0.35))),
  find('pottery', 'Гончарство', 'Ремесло', 450, [], 'заметили, что глина у костра становится камнем', s => when(s.clay, either(s.surplus * 0.6, s.sickness * 0.5, 0.2))),
  find('stone', 'Каменная кладка', 'Ремесло', 900, ['woodwork'], 'сложили стену из камня, которую не берёт огонь', s => when(s.rock, either(s.ruin, s.fires, s.cold * 0.3, 0.08))),
  find('mill', 'Мельницы', 'Ремесло', 1400, ['fields', 'woodwork'], 'заставили ветер крутить жёрнов', s => either(s.surplus, crowd(s, 35) * 0.5)),
  find('metal', 'Металл', 'Ремесло', 1800, ['pottery', 'stone'], 'выплавили из красного камня первый нож', s => when(s.ore, either(s.predators * 0.3, crowd(s, 35) * 0.4, 0.06))),
  find('wheel', 'Колесо и телеги', 'Общество', 900, ['woodwork'], 'поставили ящик на два круглых спила', s => when(s.neighbours > 0, either(s.surplus * 0.5, 0.25))),
  find('herbs', 'Лечебные травы', 'Защита', 500, [], 'приметили травы, от которых больным легче', s => either(s.sickness, 0.04)),
  find('palisade', 'Частокол', 'Защита', 250, [], 'обнесли дома заострёнными кольями', s => when(s.forest, s.predators)),
  find('levee', 'Дамбы', 'Защита', 300, [], 'насыпали вал от большой воды', s => s.floods),
  find('firebreak', 'Защита от огня', 'Защита', 350, [], 'стали расчищать полосу вокруг домов', s => s.fires),
  find('scouting', 'Дальняя разведка', 'Общество', 500, [], 'отправили ходоков посмотреть, что за холмом', s => either(s.crowding, s.hunger * 0.6, s.drought * 0.5, crowd(s, 18) * 0.3, 0.08)),
  find('barter', 'Обмен', 'Общество', 400, [], 'договорились с соседями менять лишнее на нужное', s => when(s.neighbours > 0, either(s.hunger * 0.5, s.surplus * 0.5, 0.2))),
  find('records', 'Счёт и зарубки', 'Общество', 1100, ['pottery', 'barter'], 'стали отмечать запасы и сроки зарубками', s => either(s.surplus, crowd(s, 30) * 0.4)),
  find('calendar', 'Календарь', 'Еда', 700, ['fields'], 'по звёздам и зарубкам вычислили, когда сеять', s => either(s.hunger, s.surplus * 0.4, crowd(s, 30) * 0.4)),
  find('watermill', 'Водяное колесо', 'Ремесло', 900, ['mill'], 'поставили колесо в поток, и жернова пошли сами', s => when(s.water, either(s.surplus * 0.6, crowd(s, 60) * 0.5, 0.1))),
  find('brick', 'Кирпич', 'Ремесло', 1200, ['pottery', 'stone'], 'обожгли в печи первые кирпичи', s => when(s.pit, either(s.crowding, crowd(s, 80) * 0.6, 0.05))),
  find('paving', 'Мостовые', 'Общество', 1100, ['stone', 'wheel'], 'вымостили улицу камнем, чтобы телеги не вязли', s => crowd(s, 80)),
  find('walls', 'Каменные стены', 'Защита', 1300, ['stone', 'palisade'], 'сложили стену вокруг домов', s => either(s.predators, crowd(s, 90) * 0.5)),
  find('aqueduct', 'Водопровод', 'Вода', 1600, ['stone', 'irrigation'], 'провели воду издалека по каменным аркам', s => either(crowd(s, 60) * 0.6, s.drought * 0.5, when(!s.water, 0.3))),
  find('healer', 'Лекари', 'Защита', 1200, ['herbs', 'records'], 'у деревни появился свой лекарь', s => either(s.sickness, crowd(s, 90) * 0.5)),
  find('baths', 'Бани', 'Защита', 900, ['well', 'woodwork'], 'срубили первую баню', s => either(s.sickness, crowd(s, 60) * 0.5, 0.04)),
  find('writing', 'Письменность', 'Общество', 1500, ['records'], 'зарубки стали буквами', s => either(crowd(s, 60) * 0.5, s.surplus * 0.4, 0.04)),
  find('school', 'Школы', 'Общество', 1500, ['writing'], 'стали учить детей грамоте и ремёслам', s => crowd(s, 80)),
  find('market', 'Рынок', 'Общество', 900, ['barter', 'wheel'], 'открыли торг, куда везут со всей округи', s => when(s.neighbours > 0, either(s.surplus * 0.7, crowd(s, 60) * 0.5))),
]

export const discoveryOf = (id: DiscoveryId): Discovery => DISCOVERIES.find(item => item.id === id)!
