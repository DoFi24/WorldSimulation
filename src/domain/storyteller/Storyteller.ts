import type { Topic } from '../chronicle/Chronicle'
import type { EventId } from '../events/EventSystem'
import type { WeatherKind } from '../events/Weather'
import type { Point } from '../life/Land'
import type { AnimalKind } from '../life/species'
import type { Stream } from '../random/RngHub'
import { YEAR_SECONDS } from '../time/Calendar'
import { EVENTS_OF_FATE, type Fate, type Target } from './catalogue'
import type { Pulse } from './pulse'

export interface StoryWorld {
  disaster: (id: EventId, point: Point, power: number) => void
  weather: (kind: WeatherKind, seconds: number) => void
  tie: (first: number, second: number, change: number) => void
  outbreak: (town: number, share: number) => void
  insight: (town: number) => boolean
  newcomers: (town: number, count: number) => void
  split: (town: number) => boolean
  blight: (town: number, share: number) => void
  windfall: (town: number) => void
  release: (kind: AnimalKind, point: Point, count: number) => void
}

export type Temperament = 'calm' | 'balanced' | 'harsh' | 'cyclic' | 'capricious'
export const TEMPERAMENTS: Temperament[] = ['calm', 'balanced', 'harsh', 'cyclic', 'capricious']
export const TEMPER_TITLES: Record<Temperament, string> = { calm: 'тихая', balanced: 'ровная', harsh: 'суровая', cyclic: 'волнами', capricious: 'капризная' }

export interface StoryRecord {
  event: string
  topic: Topic
  valence: number
  headline: string
  because: string
  point?: Point
  saga?: string
}

interface Pending {
  event: string
  due: number
  saga: { title: string; steps: number }
}

export interface StoryState {
  temperament: Temperament
  tension: number
  clock: number
  wait: number
  drift: number
  period: number
  pending: Pending[]
  last: Record<string, number>
  recent: string[]
  random: number
}

const BEAT = 210
const SILENCE = 0.3
const SHARPNESS = 0.22
const RELIEF = YEAR_SECONDS * 4
const MERCY_PEOPLE = 40
const MERCY_YEARS = 10
const LONGEST = 4
const SAGAS = 3
const MEMORABLE = 0.75
const LANDMARKS = ['Долина Плача', 'Горелый Яр', 'Чёрный Лог', 'Вдовий Брод', 'Кривая Гора', 'Мёртвый Плёс', 'Камень-Свидетель', 'Тихая Падь', 'Волчий Угол', 'Солёный Ключ', 'Сиротский Бор', 'Красный Обрыв']
const PACE: Record<Temperament, { tension: number; beat: number; harm: number }> = {
  calm: { tension: 0.15, beat: 1.6, harm: 0.45 },
  balanced: { tension: 0.4, beat: 1, harm: 1 },
  harsh: { tension: 0.7, beat: 0.65, harm: 1.8 },
  cyclic: { tension: 0.4, beat: 1, harm: 1 },
  capricious: { tension: 0.45, beat: 0.9, harm: 1.1 },
}

export class Storyteller {
  private temper: Temperament = 'balanced'
  private level = 0.2
  private clock = 0
  private wait = BEAT
  private drift = 0.45
  private period = 20
  private pending: Pending[] = []
  private last: Record<string, number> = {}
  private recent: string[] = []
  
  constructor(private readonly random: Stream) {}
  
  temperament(): Temperament {
    return this.temper
  }
  
  tension(): number {
    return this.level
  }
  
  choose(temperament: Temperament): void {
    this.temper = temperament
  }
  
  awaken(): void {
    this.clear()
    this.temper = TEMPERAMENTS[Math.floor(this.random() * TEMPERAMENTS.length)]
  }
  
  clear(): void {
    this.level = 0.2
    this.clock = 0
    this.wait = BEAT
    this.drift = 0.45
    this.period = 15 + this.random() * 25
    this.pending = []
    this.last = {}
    this.recent = []
  }
  
  snapshot(): StoryState {
    return structuredClone({ temperament: this.temper, tension: this.level, clock: this.clock, wait: this.wait, drift: this.drift, period: this.period, pending: this.pending, last: this.last, recent: this.recent, random: this.random.state() })
  }
  
  restore(state: StoryState): void {
    const copy = structuredClone(state)
    this.temper = copy.temperament
    this.level = copy.tension
    this.clock = copy.clock
    this.wait = copy.wait
    this.drift = copy.drift
    this.period = copy.period
    this.pending = copy.pending
    this.last = copy.last
    this.recent = copy.recent
    this.random.restore(copy.random)
  }
  
  advance(seconds: number, pulse: Pulse, world: StoryWorld, frequency: number): StoryRecord | null {
    this.clock += seconds
    this.level *= Math.exp(-seconds / RELIEF)
    if (this.temper === 'capricious') {
      this.drift = Math.max(0.05, Math.min(0.85, this.drift + (0.45 - this.drift) * seconds / RELIEF + (this.random() - 0.5) * 0.02 * Math.sqrt(seconds)))
    }
    const due = this.pending.find(item => item.due <= this.clock)
    if (due) {
      this.pending = this.pending.filter(item => item !== due)
      return this.enact(EVENTS_OF_FATE.find(fate => fate.id === due.event)!, pulse, world, frequency, due.saga)
    }
    this.wait -= seconds
    if (this.wait > 0 || pulse.towns.length === 0) {
      return null
    }
    this.wait = -Math.log(1 - this.random()) * BEAT * PACE[this.temper].beat / Math.max(0.3, Math.min(3, frequency))
    return this.choice(pulse, world, frequency)
  }
  
  private aim(): number {
    if (this.temper === 'cyclic') {
      return 0.4 + 0.35 * Math.sin((this.clock / (this.period * YEAR_SECONDS)) * Math.PI * 2)
    }
    return this.temper === 'capricious' ? this.drift : PACE[this.temper].tension
  }
  
  private score(fate: Fate, pulse: Pulse, target: Target, frequency: number): number {
    const last = this.last[`${fate.id}:${target.town?.id ?? '*'}`]
    if (last !== undefined && this.clock - last < fate.cooldown * YEAR_SECONDS) {
      return 0
    }
    const pacing = Math.max(0.1, 1 + 2 * (this.aim() - this.level) * -fate.valence)
    const novelty = this.recent.includes(fate.id) ? 0.3 : 1
    const frail = pulse.year <= MERCY_YEARS && pulse.towns.reduce((sum, town) => sum + town.people, 0) < MERCY_PEOPLE
    const harm = fate.valence < 0 ? PACE[this.temper].harm * Math.min(2, frequency) * (frail ? 0.15 : 1) : 1
    return fate.weight * Math.max(0, fate.fit(pulse, target)) * pacing * novelty * harm
  }
  
  private choice(pulse: Pulse, world: StoryWorld, frequency: number): StoryRecord | null {
    const options = EVENTS_OF_FATE.flatMap(fate => {
      const targets = fate.targets(pulse)
      return targets.map(target => ({ fate, target, score: this.score(fate, pulse, target, frequency) / Math.sqrt(targets.length) })).filter(option => option.score > 0.02)
    })
    const weigh = (score: number) => Math.exp(score / SHARPNESS) - 1
    const total = options.reduce((sum, option) => sum + weigh(option.score), weigh(SILENCE))
    let roll = this.random() * total
    const picked = options.find(option => (roll -= weigh(option.score)) <= 0)
    return picked ? this.happen(picked.fate, picked.target, pulse, world, undefined) : null
  }
  
  private enact(fate: Fate, pulse: Pulse, world: StoryWorld, frequency: number, saga: Pending['saga']): StoryRecord | null {
    const targets = fate.targets(pulse).filter(target => fate.fit(pulse, target) > 0)
    if (targets.length === 0 || (fate.valence < 0 && frequency <= 0)) {
      return null
    }
    const target = targets[Math.floor(this.random() * targets.length)]
    return this.happen(fate, target, pulse, world, saga)
  }
  
  private happen(fate: Fate, target: Target, pulse: Pulse, world: StoryWorld, saga: Pending['saga'] | undefined): StoryRecord | null {
    const because = fate.because(pulse, target)
    const severity = 0.35 + this.random() * 0.65
    const told = fate.apply(world, target, severity, pulse)
    if (!told) {
      return null
    }
    const marked = severity > MEMORABLE && fate.valence < -0.7 && target.town !== undefined
    const headline = marked ? `${told}. Это место прозвали «${LANDMARKS[Math.floor(this.random() * LANDMARKS.length)]}»` : told
    this.last[`${fate.id}:${target.town?.id ?? '*'}`] = this.clock
    this.recent = [fate.id, ...this.recent].slice(0, 3)
    this.level = Math.max(0, Math.min(1, this.level + (fate.valence < 0 ? -fate.valence * 0.28 : -fate.valence * 0.15)))
    const chain = saga ?? { title: told, steps: 1 }
    for (const next of fate.follow ?? []) {
      if (chain.steps < LONGEST && this.pending.length < SAGAS && this.random() < next.chance) {
        this.pending.push({ event: next.event, due: this.clock + next.delay * (0.5 + this.random()), saga: { title: chain.title, steps: chain.steps + 1 } })
        break
      }
    }
    return { event: fate.id, topic: fate.topic, valence: fate.valence, headline, because, point: target.town ? { x: target.town.x, z: target.town.z } : undefined, saga: saga?.title }
  }
}
