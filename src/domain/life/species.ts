import type { Gait } from './motion'

export type AnimalKind = 'rabbit' | 'deer' | 'wolf' | 'bird' | 'beaver' | 'fish' | 'bear' | 'fox' | 'boar' | 'hawk' | 'eagle' | 'frog' | 'crow' | 'bee' | 'chicken' | 'sheep' | 'cow' | 'dog' | 'mouflon' | 'aurochs' | 'horse' | 'steed'

export type Diet = 'graze' | 'omni' | 'hunt' | 'forage' | 'scavenge' | 'marsh' | 'dam' | 'swim'

export interface Species {
  name: string
  plural: string
  limit: number
  speed: number
  maturity: number
  lifespan: number
  hunger: number
  breeding: number
  gait: Gait
  diet: Diet
  sight: number
  herd: number
  thirst: number
  meat: number
  prey: AnimalKind[]
  nocturnal: boolean
  litter: number
  domestic: boolean
  dangerous: boolean
  room: number
}

type Traits = Pick<Species, 'name' | 'plural' | 'limit' | 'speed' | 'gait' | 'diet'> & Partial<Species>

const LIFE = 5
const GROWTH = 2
const BROODS = 0.4

const species = (traits: Traits): Species => slowed(draft(traits))

const draft = (traits: Traits): Species => ({
  maturity: 30,
  lifespan: 320,
  hunger: 0.012,
  breeding: 0.04,
  sight: 60,
  herd: 24,
  thirst: 0.004,
  meat: 0.5,
  prey: [],
  nocturnal: false,
  litter: 4,
  domestic: false,
  dangerous: false,
  room: 2,
  ...traits,
})

const slowed = (value: Species): Species => ({ ...value, lifespan: value.lifespan * LIFE, maturity: value.maturity * GROWTH, breeding: value.breeding * BROODS })

const land = (turn: number, accel: number): Gait => ({ turn, accel, ground: 'land' })
const air = (turn: number, accel: number): Gait => ({ turn, accel, ground: 'air' })

export const SPECIES: Record<AnimalKind, Species> = {
  rabbit: species({ room: 1.6, name: 'Заяц', plural: 'зайцев', limit: 240, speed: 4, gait: land(5, 8), diet: 'graze', maturity: 18, lifespan: 220, hunger: 0.016, breeding: 0.09, sight: 55, herd: 18, litter: 6 }),
  deer: species({ room: 3.6, name: 'Олень', plural: 'оленей', limit: 160, speed: 6, gait: land(3, 5), diet: 'graze', maturity: 35, lifespan: 380, breeding: 0.045, sight: 65, herd: 30, thirst: 0.005, meat: 1.4, litter: 6 }),
  wolf: species({ room: 3, name: 'Волк', plural: 'волков', limit: 48, speed: 9, gait: land(3.5, 6), diet: 'hunt', maturity: 55, lifespan: 420, hunger: 0.01, breeding: 0.02, sight: 110, herd: 40, meat: 0.8, prey: ['rabbit', 'deer', 'sheep', 'mouflon'], nocturnal: true, litter: 2, dangerous: true }),
  bear: species({ room: 4.2, name: 'Медведь', plural: 'медведей', limit: 5, speed: 6, gait: land(2.2, 4), diet: 'omni', maturity: 70, lifespan: 600, hunger: 0.008, breeding: 0.006, sight: 70, herd: 30, meat: 1.6, prey: ['deer', 'boar', 'sheep', 'cow', 'mouflon', 'aurochs'], litter: 2, dangerous: true }),
  fox: species({ name: 'Лиса', plural: 'лис', limit: 28, speed: 7, gait: land(5, 8), diet: 'hunt', maturity: 35, lifespan: 300, hunger: 0.01, breeding: 0.025, sight: 80, herd: 30, prey: ['rabbit', 'frog', 'chicken'], nocturnal: true, litter: 2 }),
  boar: species({ room: 3, name: 'Кабан', plural: 'кабанов', limit: 50, speed: 5, gait: land(2.8, 5), diet: 'omni', maturity: 35, lifespan: 340, hunger: 0.011, breeding: 0.04, sight: 45, herd: 22, meat: 1.2, litter: 4 }),
  bird: species({ name: 'Птица', plural: 'птиц', limit: 80, speed: 18, gait: air(1.6, 9), diet: 'forage', lifespan: 260, breeding: 0.045, sight: 90, herd: 45, thirst: 0, meat: 0.2, litter: 6 }),
  crow: species({ name: 'Ворон', plural: 'воронов', limit: 30, speed: 14, gait: air(2, 9), diet: 'scavenge', lifespan: 340, hunger: 0.01, breeding: 0.025, sight: 160, herd: 30, thirst: 0, meat: 0.2, litter: 4 }),
  hawk: species({ name: 'Ястреб', plural: 'ястребов', limit: 12, speed: 20, gait: air(2.2, 10), diet: 'hunt', maturity: 45, lifespan: 420, hunger: 0.008, breeding: 0.012, sight: 130, herd: 80, thirst: 0, meat: 0.2, prey: ['frog', 'rabbit', 'chicken'], litter: 2 }),
  eagle: species({ name: 'Орёл', plural: 'орлов', limit: 6, speed: 17, gait: air(1.4, 8), diet: 'hunt', maturity: 60, lifespan: 520, hunger: 0.007, breeding: 0.008, sight: 180, herd: 100, thirst: 0, meat: 0.4, prey: ['rabbit', 'fox', 'fish'], litter: 2 }),
  frog: species({ room: 1, name: 'Лягушка', plural: 'лягушек', limit: 90, speed: 2, gait: { turn: 6, accel: 8, ground: 'shore' }, diet: 'marsh', maturity: 14, lifespan: 180, breeding: 0.08, sight: 20, herd: 14, thirst: 0, meat: 0.15, litter: 6 }),
  bee: species({ name: 'Пчелиный рой', plural: 'пчёл', limit: 40, speed: 3, gait: air(5, 8), diet: 'forage', maturity: 20, lifespan: 240, hunger: 0.01, breeding: 0.03, sight: 20, herd: 16, thirst: 0, meat: 0, litter: 4 }),
  beaver: species({ name: 'Бобр', plural: 'бобров', limit: 14, speed: 3, gait: { turn: 2.5, accel: 3, ground: 'shore' }, diet: 'dam', maturity: 55, lifespan: 420, hunger: 0.01, breeding: 0.018, sight: 45, herd: 30, thirst: 0, meat: 0.8, litter: 2 }),
  fish: species({ room: 1, name: 'Рыба', plural: 'рыб', limit: 120, speed: 5, gait: { turn: 3, accel: 4, ground: 'water' }, diet: 'swim', maturity: 18, lifespan: 180, breeding: 0.08, sight: 30, thirst: 0, meat: 0.2, litter: 6 }),
  chicken: species({ room: 1.2, name: 'Курица', plural: 'кур', limit: 60, speed: 2.5, gait: land(6, 8), diet: 'graze', lifespan: 400, sight: 25, herd: 8, meat: 0.3, domestic: true }),
  sheep: species({ room: 2.6, name: 'Овца', plural: 'овец', limit: 60, speed: 3, gait: land(3, 4), diet: 'graze', lifespan: 500, sight: 40, herd: 12, meat: 1, domestic: true }),
  cow: species({ room: 4, name: 'Корова', plural: 'коров', limit: 30, speed: 2.5, gait: land(2, 3), diet: 'graze', lifespan: 600, sight: 40, herd: 14, meat: 1.8, domestic: true }),
  mouflon: species({ room: 2.6, name: 'Муфлон', plural: 'муфлонов', limit: 40, speed: 6, gait: land(3, 5), diet: 'graze', maturity: 35, lifespan: 380, breeding: 0.04, sight: 60, herd: 22, meat: 1, litter: 4 }),
  aurochs: species({ room: 4.5, name: 'Тур', plural: 'туров', limit: 24, speed: 5, gait: land(2, 3), diet: 'graze', maturity: 50, lifespan: 500, breeding: 0.025, sight: 55, herd: 30, meat: 2, litter: 3 }),
  horse: species({ room: 4, name: 'Дикая лошадь', plural: 'диких лошадей', limit: 30, speed: 9, gait: land(2.6, 6), diet: 'graze', maturity: 45, lifespan: 500, breeding: 0.03, sight: 80, herd: 34, meat: 1.5, litter: 3 }),
  steed: species({ room: 4, name: 'Лошадь', plural: 'лошадей', limit: 40, speed: 4, gait: land(2.5, 5), diet: 'graze', lifespan: 600, sight: 50, herd: 16, meat: 1.5, domestic: true }),
  dog: species({ room: 2, name: 'Собака', plural: 'собак', limit: 15, speed: 7, gait: land(5, 8), diet: 'omni', lifespan: 500, hunger: 0.004, sight: 80, herd: 20, meat: 0.3, domestic: true }),
}

export const KINDS = Object.keys(SPECIES) as AnimalKind[]
