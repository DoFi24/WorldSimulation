import { describeChief } from '../domain/civilization/chief'
import { outlookOf } from '../domain/civilization/outlook'
import { MINERALS } from '../domain/civilization/deposits'
import { describeNature } from '../domain/people/nature'
import type { Settlement } from '../domain/civilization/Civilization'
import { stanceOf } from '../domain/civilization/relations'
import { discoveryOf, type DiscoveryId } from '../domain/knowledge/discoveries'
import type { Mind } from '../domain/knowledge/learning'
import type { WorldSession } from '../application/WorldSession'
import { TECHNOLOGIES } from '../domain/civilization/Civilization'
import { FOREIGNERS } from '../domain/civilization/sea'
import { garrison, rampart, titleOf, workshop } from '../domain/civilization/stature'
import { knows } from '../domain/knowledge/learning'
import { SPECIES } from '../domain/life/Ecosystem'
import type { Subject } from '../domain/life/Life'
import type { PlotPoint } from '../domain/world/HeightMap'
import { button, element } from './dom'

const mood = (standing: number): string => (standing >= 0.3 ? 'друзья' : standing > -0.2 ? 'присматриваются' : 'враги')
const TERRAINS = { meadow: 'луг', river: 'берег', forest: 'лес', steppe: 'степь', swamp: 'болото' }
const STATES = { wander: 'бродит', graze: 'кормится', seek: 'ищет пищу', drink: 'идёт на водопой', home: 'возвращается домой', sleep: 'спит', flee: 'убегает', stalk: 'подкрадывается', hunt: 'гонится за добычей', eat: 'ест добычу', follow: 'держится возле матери', rest: 'переводит дух', leave: 'улетает на зимовку' }

const JOBS = { farmer: 'пахарь', hunter: 'охотник', fisher: 'рыбак', lumberjack: 'лесоруб', builder: 'строитель', guard: 'сторож', shepherd: 'пастух', child: 'ребёнок', smith: 'кузнец', potter: 'гончар', miller: 'мельник', scout: 'разведчик', healer: 'знахарь', trader: 'купец' }
const DEEDS = { sleep: 'спит дома', home: 'идёт домой', walk: 'в пути', work: 'за работой', hunt: 'на охоте', carry: 'несёт добычу домой', flee: 'спасается', douse: 'тушит пожар', gather: 'на сходке у колодца', chat: 'беседует', water: 'ходит по воду', dance: 'пляшет на празднике', shelter: 'пережидает непогоду' }
const LOADS = { meat: 'мясо', fish: 'рыбу', wood: 'брёвна', water: 'воду', grain: 'сноп', timber: 'брёвна на стройку' }

export type Inspected = Subject | { type: 'land'; point: PlotPoint }

const trials = (mind: Mind | undefined): string =>
  Object.entries(mind?.trials ?? {})
    .filter(([, progress]) => progress > 0.05)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([id, progress]) => `${discoveryOf(id as DiscoveryId).title.toLowerCase()} ${Math.round(progress * 100)} %`)
    .join(', ')

const LONG = 18
const PLACE_NAMES = { spring: 'родник', cave: 'пещера', ore: 'руда', meadow: 'луг', herd: 'стадо' }
const STANCES = { friend: 'друзья', neutral: 'соседи', foe: 'враги' }

const neighbours = (town: Settlement, towns: readonly Settlement[]): string =>
  towns
    .filter(other => other.id !== town.id)
    .map(other => `${other.name}: ${STANCES[stanceOf(town, other)]}`)
    .join(', ') || 'никого'

interface Card {
  title: string
  summary?: { text: string; tone: 'plain' | 'trouble' }[]
  rows: [string, string][]
  notes: string[]
}

export class Inspector {
  readonly root = element('section', { className: 'panel card', hidden: true })
  private subject: Inspected | null = null
  private following = false
  private readonly body = element('div')
  private riding = false
  private expanded = false
  private readonly follow = button('Следить', () => this.setFollowing(!this.following))
  private readonly eyes = button('Его глазами', () => this.setRiding(!this.riding), 'wide')
  
  constructor(
    private readonly session: WorldSession,
    private readonly onFollow: (following: boolean) => void,
    private readonly onRide: (riding: boolean) => void,
  ) {
    this.root.append(this.body, element('div', { className: 'grid' }, this.follow, button('Закрыть', () => this.show(null)), this.eyes))
  }
  
  show(subject: Inspected | null): void {
    this.subject = subject
    this.setFollowing(false)
    this.setRiding(false)
    this.eyes.hidden = subject?.type !== 'animal' && subject?.type !== 'person'
    this.root.hidden = subject === null
    this.refresh()
  }
  
  position(): PlotPoint | null {
    const subject = this.subject
    if (!subject) {
      return null
    }
    if (subject.type === 'land') {
      return subject.point
    }
    const { life } = this.session
    const found = subject.type === 'animal' ? life.animal(subject.id) : subject.type === 'person' ? life.person(subject.id) : life.town(subject.id)
    return found ? { x: found.x, z: found.z } : null
  }
  
  view(): { point: PlotPoint; heading: number; eye: number } | null {
    const subject = this.subject
    if (subject?.type !== 'animal' && subject?.type !== 'person') {
      return null
    }
    const { life } = this.session
    const found = subject.type === 'animal' ? life.animal(subject.id) : life.person(subject.id)
    if (!found) {
      return null
    }
    const flying = 'kind' in found && SPECIES[found.kind].gait.ground === 'air'
    return { point: { x: found.x, z: found.z }, heading: found.heading, eye: flying ? 24 : 'kind' in found ? 2.2 + SPECIES[found.kind].meat : 3 }
  }
  
  isFollowing(): boolean {
    return this.following
  }
  
  refresh(): void {
    if (!this.subject) {
      return
    }
    const card = this.describe(this.subject)
    if (!card) {
      this.setFollowing(false)
      this.setRiding(false)
      this.eyes.disabled = true
      this.body.replaceChildren(element('h3', {}, 'Больше не существует'))
      this.follow.disabled = true
      return
    }
    this.follow.disabled = false
    this.eyes.disabled = false
    const table = element('dl', {}, ...card.rows.flatMap(([name, value]) => {
      const className = value.length > LONG ? 'long' : ''
      return [element('dt', { className }, name), element('dd', { className }, value)]
    }))
    this.body.replaceChildren(
      element('h3', {}, card.title),
      ...(card.summary ?? []).map(line => element('p', { className: `gist ${line.tone}` }, line.text)),
      card.summary ? this.folded(table) : table,
      ...card.notes.map(note => element('p', { className: 'muted' }, note)),
    )
  }
  
  private folded(content: HTMLElement): HTMLElement {
    const caption = element('summary', {}, 'Подробности')
    const details = element('details', { open: this.expanded }, caption, content)
    caption.addEventListener('click', event => {
      event.preventDefault()
      this.expanded = !this.expanded
      details.open = this.expanded
    })
    return details
  }
  
  release(): void {
    if (this.following) {
      this.setFollowing(false)
    }
  }
  
  private setFollowing(following: boolean): void {
    this.following = following
    this.follow.classList.toggle('active', following)
    this.onFollow(following)
  }
  
  private setRiding(riding: boolean): void {
    if (riding === this.riding) {
      return
    }
    this.riding = riding
    this.eyes.classList.toggle('active', riding)
    this.onRide(riding)
  }
  
  private describe(subject: Inspected): Card | null {
    const percent = (value: number) => `${Math.round(Math.max(0, Math.min(1, value)) * 100)} %`
    if (subject.type === 'animal') {
      const animal = this.session.life.animal(subject.id)
      if (!animal) {
        return null
      }
      const species = SPECIES[animal.kind]
      return {
        title: species.name,
        rows: [
          ['Занятие', STATES[animal.state]],
          ['Сытость', percent(animal.energy)],
          ['Жажда', percent(1 - animal.water)],
          ['Силы', percent(animal.stamina)],
          ['Запас на зиму', percent(animal.store)],
          ['Бег/зрение/рост', [animal.genes.speed, animal.genes.sight, animal.genes.size].map(gene => Math.round(gene * 100)).join('/')],
          ['Возраст', `${percent(animal.age / species.lifespan)} жизни`],
          ['Здоровье', animal.sick ? 'болеет' : 'здоров'],
          ['Сородичей', String(this.session.life.ecosystem.count(animal.kind))],
        ],
        notes: [animal.age < species.maturity ? 'Ещё детёныш' : animal.energy < 0.3 ? 'Голодает и ищет пищу' : 'Взрослая особь'],
      }
    }
    if (subject.type === 'person') {
      const person = this.session.life.person(subject.id)
      if (!person) {
        return null
      }
      return {
        title: person.name,
        rows: [
          ['Занятие', JOBS[person.job]],
          ['Сейчас', DEEDS[person.state]],
          ['Лет', String(Math.floor(person.age))],
          ['Мастерство', person.job === 'child' ? 'учится' : percent(person.skill ?? 0)],
          ['Усталость', percent(person.fatigue ?? 0)],
          ['Жажда', percent(person.thirst ?? 0)],
          ['Голод', percent(person.hunger ?? 0)],
          ['Холод', percent(person.cold ?? 0)],
          ['Родители', person.parents?.join(', ') ?? 'пришли издалека'],
          ['Семья', this.session.life.person(person.spouse ?? -1)?.name ?? 'пока нет'],
          ['Дети', String(this.session.life.folk.residents().filter(other => other.motherId === person.id || other.fatherId === person.id).length)],
          ['Должность', this.session.life.town(person.town)?.chief?.id === person.id ? 'вождь' : 'нет'],
          ['Придумано', this.session.life.town(person.town)?.sages?.filter(sage => sage.name === person.name).map(sage => discoveryOf(sage.id).title.toLowerCase()).join(', ') || 'ничего'],
          ['Здоровье', person.ill > 0 ? 'болеет' : 'здоров'],
          ['Нрав', person.nature ? describeNature(person.nature) : 'неизвестен'],
          ['На душе', (person.grief ?? 0) > 0 ? 'горюет' : 'спокойно'],
          ['Дом', this.session.life.town(person.town)?.name ?? 'нет'],
          ['Несёт', person.carrying ? LOADS[person.carrying] : 'ничего'],
        ],
        notes: [],
      }
    }
    if (subject.type === 'town') {
      const town = this.session.life.town(subject.id)
      if (!town) {
        return null
      }
      const { people } = this.session.life
      const { lives, troubles, ties } = outlookOf(town, { towns: people.settlements(), harvest: people.harvestQuality(), deposits: people.deposits(), spell: people.spell() })
      return {
        title: town.hall ? `Город ${town.name}` : town.name,
        summary: [
          { text: lives, tone: 'plain' },
          ...(troubles.length > 0 ? troubles : ['Живут спокойно']).map(text => ({ text, tone: troubles.length > 0 ? ('trouble' as const) : ('plain' as const) })),
          ...(ties ? [{ text: ties, tone: 'plain' as const }] : []),
        ],
        rows: [
          ['Жителей', String(Math.round(town.people))],
          ['Домов', String(town.houses.length)],
          ['Вождь', describeChief(town)],
          ['Звание', town.hall ? 'союзный город' : titleOf(town)],
          ...(town.hall ? ([['Ратуша и стены', 'есть'], ['Районы', town.quarters?.map(quarter => quarter.name).join(', ') || 'пока один центр']] as [string, string][]) : []),
          ...(town.port ? ([['Море', [town.pier ? 'причал' : 'берег', knows(town, 'shipbuilding') ? 'верфь' : '', town.ships ? `кораблей ${town.ships}` : ''].filter(Boolean).join(', ')], ['За морем', FOREIGNERS.map((foreign, k) => `${foreign.name}: ${mood(people.standing(k))}`).join(', ')]] as [string, string][]) : []),
          ['Постройки', [workshop(town) ? 'мастерская' : '', knows(town, 'metal') ? 'кузница' : '', garrison(town) ? 'казармы и плац' : '', { none: '', fence: 'частокол с воротами', stone: 'каменные стены с воротами' }[rampart(town)], town.weir ? 'плотина' : '', town.sewer ? 'канал для стоков' : ''].filter(Boolean).join(', ') || 'только дома'],
          ['Полей', String(town.fields.length)],
          ['Запас еды', town.hungry ? 'голод' : String(Math.round(town.food))],
          ['Травы и снадобья', String(Math.floor(town.remedies ?? 0))],
          ['Вера', (town.faith ?? 0) > 0.05 ? `${Math.round((town.faith ?? 0) * 100)} %` : 'нет'],
          ['Слухи', town.rumours?.filter(rumour => rumour.until > town.age).map(rumour => `${rumour.kind === 'plague' ? 'мор' : 'голод'} в ${this.session.life.town(rumour.about)?.name ?? 'дальнем селе'}`).join(', ') || 'тихо'],
          ['Дождевая вода', String(Math.round(town.cistern ?? 0))],
          ['Орудия', `${Math.round((town.tools ?? 1) * 100)} %`],
          ['Укрытия в пути', String(town.shelters?.length ?? 0)],
          ['Обычаи', town.customs?.join(', ') || 'пока нет'],
          ['Соседская помощь', String(town.helped ?? 0)],
          ['Сено на зиму', String(Math.round(town.hay ?? 0))],
          ['Урожай на поле', `${Math.round((town.fields.reduce((sum, field) => sum + (field.crop ?? 0), 0) / Math.max(1, town.fields.length)) * 100)} %`],
          ['Уклад', TECHNOLOGIES[town.tech]],
          ['Памятные места', town.haunts?.filter(haunt => haunt.told).map(haunt => haunt.name).join(', ') || 'пока нет'],
          ['Нашли', town.places?.map(place => PLACE_NAMES[place.kind]).join(', ') || 'пока ничего'],
          ['Добывают и выменивают', town.supply?.map(kind => MINERALS[kind]).join(', ') || 'ничего'],
          ['Соседи', neighbours(town, this.session.life.people.settlements())],
          ['Умеют', town.knowledge?.known.map(id => discoveryOf(id).title.toLowerCase()).join(', ') || 'собирать и охотиться'],
          ['Пробуют', trials(town.knowledge) || 'ничего нового'],
          ['Каналы, мельницы, лодки', `${town.canals.length}, ${town.mills.length}, ${town.boats.length}`],
          ['Дамба', town.levee ? 'построена' : 'нет'],
          ['Вода в город', town.conduit ? 'канал проведён' : 'нет'],
          ['Поля под паром', String(town.fields.filter(field => field.fallow).length)],
          ['Место', TERRAINS[town.terrain ?? 'meadow']],
          ['Дрова', String(Math.round(town.wood))],
          ['Лес вокруг', (town.woodland ?? 1) > 0.6 ? 'густой' : (town.woodland ?? 1) > 0.2 ? 'редеет' : 'вырублен'],
          ['Умерли', Object.entries(town.deaths ?? {}).map(([cause, count]) => `${cause} ${count}`).join(', ') || 'никто'],
        ],
        notes: town.log,
      }
    }
    const land = this.session.sampleAt(subject.point)
    if (!land) {
      return null
    }
    const air = this.session.airAt(subject.point)
    return {
      title: 'Участок земли',
      rows: [
        ['Высота', `${land.height.toFixed(1)} м`],
        ['Вода', `${land.water.toFixed(2)} м`],
        ['Температура', `${Math.round(land.temperature)} °C`],
        ['Трава', percent(land.grass)],
        ['Лес', percent(land.trees)],
        ['Загрязнение воды', percent(land.foul ?? 0)],
        ...(air ? ([['Давление', air.pressure], ['Воздух', air.mass], ['Ветер', air.wind]] as [string, string][]) : []),
      ],
      notes: [],
    }
  }
}
