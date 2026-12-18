import { knows } from '../knowledge/learning'
import type { Settlement } from './settlement'

const SPRING = 0
const SUMMER = 1
const AUTUMN = 2
const WINTER = 3

interface Custom {
  title: string
  from: number
  to: number
  fits: (town: Settlement) => boolean
  text: string
}

const CUSTOMS: Custom[] = [
  { title: 'Проводы зимы', from: WINTER, to: SPRING, fits: town => town.people >= 12, text: 'жгут чучело зимы и встречают весну' },
  { title: 'Праздник воды', from: WINTER, to: SPRING, fits: town => town.terrain === 'river' || town.terrain === 'swamp', text: 'благодарят реку за ледоход и пускают по воде венки' },
  { title: 'Выгон стад', from: SPRING, to: SUMMER, fits: town => knows(town, 'herding') && town.houses.length > 3, text: 'выгоняют стада на луга и поют над скотом' },
  { title: 'Праздник первого снопа', from: SUMMER, to: AUTUMN, fits: town => town.fields.length > 0, text: 'жнут первый сноп и угощают всех хлебом' },
  { title: 'Лесной праздник', from: AUTUMN, to: WINTER, fits: town => town.terrain === 'forest' && town.people >= 12, text: 'уходят в лес и приносят дары духам чащи' },
  { title: 'Ярмарка', from: AUTUMN, to: WINTER, fits: town => town.rank >= 1 && town.people >= 40, text: 'открывают осеннюю ярмарку на площади' },
]

export function customFor(town: Settlement, before: number, now: number, pick: number): Custom | null {
  const fitting = CUSTOMS.filter(custom => custom.from === before && custom.to === now && custom.fits(town))
  return fitting.length > 0 ? fitting[Math.floor(pick * fitting.length) % fitting.length] : null
}
