import type { Settlement } from '../civilization/Civilization'
import { penOf } from '../civilization/layout'
import { knows } from '../knowledge/learning'
import type { Random } from '../world/noise'
import type { Ecosystem } from './Ecosystem'
import type { News } from './Land'
import type { AnimalKind } from './species'

const RAISE = 0.2
const TAME = 0.08
const DOGS = 3
const LASSO = 320
const FORMS: Partial<Record<AnimalKind, AnimalKind>> = { sheep: 'mouflon', cow: 'aurochs', steed: 'horse' }

const wanted = (town: Settlement): [AnimalKind, number][] => [
  ['chicken', knows(town, 'fowl') ? Math.min(10, Math.floor(town.people / 6)) : 0],
  ['sheep', knows(town, 'herding') ? Math.min(8, Math.ceil(town.people / 8)) : 0],
  ['cow', knows(town, 'cattle') ? Math.min(5, Math.ceil(town.people / 18)) : 0],
  ['steed', knows(town, 'horses') ? Math.min(6, Math.ceil(town.people / 12)) : 0],
]

export function husbandry(seconds: number, towns: readonly Settlement[], ecosystem: Ecosystem, random: Random, winter = false): { food: { town: number; amount: number }[]; manure: { town: number; amount: number }[]; news: News[] } {
  const manure: { town: number; amount: number }[] = []
  const food: { town: number; amount: number }[] = []
  const news: News[] = []
  for (const town of towns.filter(candidate => candidate.houses.length > 0)) {
    const pen = penOf(town)
    if (town.pen && Math.hypot(town.pen.x - pen.x, town.pen.z - pen.z) > 1) {
      ecosystem.rehome(town.pen, pen)
    }
    town.pen = pen
    const own = ecosystem.animals().filter(animal => Math.hypot(animal.hx - pen.x, animal.hz - pen.z) < 1)
    for (const [kind, limit] of wanted(town)) {
      if (own.filter(animal => animal.kind === kind).length < limit && random() < seconds * RAISE) {
        const wild = ecosystem.animals().find(animal => animal.kind === FORMS[kind] && Math.hypot(animal.x - town.x, animal.z - town.z) < LASSO)
        if (wild) {
          ecosystem.take(wild.id)
        }
        ecosystem.introduce(kind, pen.x + (random() - 0.5) * 16, pen.z + (random() - 0.5) * 16, pen)
      }
    }
    const fed = !winter || (town.hay ?? 0) > 0 || own.length === 0
    if (winter && fed) {
      town.hay = Math.max(0, (town.hay ?? 0) - own.length * 0.01 * seconds)
    }
    food.push({ town: town.id, amount: own.length * 0.02 * seconds * (fed ? 1 : 0.3) })
    manure.push({ town: town.id, amount: own.filter(animal => animal.kind !== 'dog').length * 0.012 * seconds })
    const dogs = own.filter(animal => animal.kind === 'dog').length
    const wolf = knows(town, 'dogs') && dogs < DOGS ? ecosystem.animals().find(animal => animal.kind === 'wolf' && animal.energy > 0.6 && Math.hypot(animal.x - town.x, animal.z - town.z) < 90) : undefined
    if (wolf && random() < seconds * TAME) {
      ecosystem.take(wolf.id)
      ecosystem.introduce('dog', wolf.x, wolf.z, pen)
      if (dogs === 0) {
        const text = `${town.name}: прирученный волк стал сторожевым псом`
        town.log = [text, ...town.log].slice(0, 6)
        news.push({ text, topic: 'technology', point: { x: town.x, z: town.z } })
      }
    }
  }
  return { food, manure, news }
}
