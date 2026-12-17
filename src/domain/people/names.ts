import type { Random } from '../world/noise'

const MEN = ['Иван', 'Пётр', 'Фёдор', 'Матвей', 'Егор', 'Савва', 'Тихон', 'Лука', 'Прохор', 'Арсений', 'Гордей', 'Макар']
const WOMEN = ['Марья', 'Анна', 'Дарья', 'Ульяна', 'Злата', 'Василиса', 'Агафья', 'Пелагея', 'Ксения', 'Настасья', 'Варвара', 'Милана']
const FAMILIES = ['Кузнецов', 'Рыбаков', 'Лесин', 'Зайцев', 'Мельников', 'Быстров', 'Полевой', 'Горин', 'Сомов', 'Дубов', 'Волков', 'Речкин']

export function personName(random: Random, house: number, woman = random() < 0.5, kin?: string): string {
  const list = woman ? WOMEN : MEN
  const family = kin ?? FAMILIES[house % FAMILIES.length]
  const surname = !woman ? family : family.endsWith('ой') ? `${family.slice(0, -2)}ая` : `${family}а`
  return `${list[Math.floor(random() * list.length)]} ${surname}`
}

export const familyOf = (name: string): string => {
  const surname = name.split(' ')[1]
  if (surname.endsWith('ая')) {
    return `${surname.slice(0, -2)}ой`
  }
  return surname.endsWith('а') ? surname.slice(0, -1) : surname
}

export const isWoman = (name: string): boolean => WOMEN.includes(name.split(' ')[0])

const VILLAGES = ['Заречье', 'Родники', 'Яблонево', 'Каменка', 'Ольховка', 'Белый Яр', 'Сосновка', 'Луговое', 'Тихий Брод', 'Верхний Лог', 'Дубрава', 'Ключи']
const ADJECTIVES = ['Старые', 'Новые', 'Дальние', 'Ближние', 'Красные', 'Чёрные', 'Малые', 'Большие', 'Верхние', 'Нижние', 'Сухие', 'Тёплые']
const NOUNS = ['Выселки', 'Дворы', 'Горки', 'Броды', 'Поляны', 'Пруды', 'Холмы', 'Овраги', 'Межи', 'Колодцы', 'Кручи', 'Лужки']

export function villageName(random: Random, used: readonly string[]): string {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]
  const simple = VILLAGES.filter(name => !used.includes(name))
  if (simple.length > 0) {
    return pick(simple)
  }
  const paired = ADJECTIVES.flatMap(adjective => NOUNS.map(noun => `${adjective} ${noun}`)).filter(name => !used.includes(name))
  return paired.length > 0 ? pick(paired) : `Выселки ${used.length + 1}`
}
