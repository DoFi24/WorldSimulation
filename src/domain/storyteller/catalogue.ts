import type { AnimalKind } from '../life/species'
import type { Topic } from '../chronicle/Chronicle'
import type { Pulse, TownPulse } from './pulse'
import type { StoryWorld } from './Storyteller'

export interface Target {
  town?: TownPulse
  other?: TownPulse
}

export interface FollowUp {
  event: string
  chance: number
  delay: number
}

export interface Fate {
  id: string
  topic: Topic
  valence: number
  weight: number
  cooldown: number
  targets: (pulse: Pulse) => Target[]
  fit: (pulse: Pulse, target: Target) => number
  because: (pulse: Pulse, target: Target) => string
  apply: (world: StoryWorld, target: Target, severity: number, pulse: Pulse) => string | null
  follow?: FollowUp[]
}

const SEASONS = ['весна', 'лето', 'осень', 'зима']
const SPRING = 0
const SUMMER = 1
const AUTUMN = 2
const WINTER = 3

const everywhere = (): Target[] => [{}]
const towns = (fits: (town: TownPulse) => boolean = () => true) => (pulse: Pulse): Target[] => pulse.towns.filter(fits).map(town => ({ town }))
const pairs = (fits: (town: TownPulse, other: TownPulse) => boolean) => (pulse: Pulse): Target[] =>
  pulse.towns.flatMap(town => pulse.towns.filter(other => other.id > town.id && town.neighbours.includes(other.id) && fits(town, other)).map(other => ({ town, other })))
const crowd = (value: number) => Math.round(value)
const at = (town: TownPulse) => ({ x: town.x, z: town.z })
const herdFor: AnimalKind[] = ['horse', 'aurochs', 'mouflon']

export const EVENTS_OF_FATE: Fate[] = [
  {
    id: 'blight', topic: 'blight', valence: -0.8, weight: 0.6, cooldown: 4, targets: towns(town => town.fields >= 4),
    fit: (pulse, { town }) => (pulse.season === SUMMER || pulse.season === AUTUMN ? Math.min(1.3, town!.fields / 30) + 0.2 : 0),
    because: (_, { town }) => `у «${town!.name}» ${town!.fields} полей сплошняком, вредителям раздолье`,
    apply: (world, { town }, severity) => {
      world.blight(town!.id, severity)
      return `Саранча на полях «${town!.name}»`
    },
    follow: [{ event: 'feud', chance: 0.35, delay: 480 }, { event: 'strangers', chance: 0.2, delay: 700 }],
  },
  {
    id: 'epidemic', topic: 'disease', valence: -1, weight: 0.7, cooldown: 5, targets: towns(town => town.people >= 40),
    fit: (_, { town }) => town!.crowding + town!.sickness,
    because: (_, { town }) => `в «${town!.name}» тесно: ${crowd(town!.people)} человек на ${town!.houses} домов`,
    apply: (world, { town }, severity) => {
      world.outbreak(town!.id, 0.04 + severity * 0.14)
      return `Мор в «${town!.name}»`
    },
    follow: [{ event: 'insight', chance: 0.4, delay: 400 }],
  },
  {
    id: 'bounty', topic: 'growth', valence: 1, weight: 0.5, cooldown: 4, targets: towns(town => town.fields > 0),
    fit: (pulse, { town }) => (pulse.season === AUTUMN ? 0.8 + town!.hunger : 0),
    because: (pulse, { town }) => `тёплая осень ${pulse.year}-го года на ${town!.fields} полях «${town!.name}»`,
    apply: (world, { town }) => {
      world.windfall(town!.id)
      return `Небывалый урожай в «${town!.name}»`
    },
  },
  {
    id: 'strangers', topic: 'migration', valence: 0.5, weight: 0.45, cooldown: 6, targets: towns(town => town.stores > 8),
    fit: (pulse, { town }) => (pulse.year > 1 ? Math.min(1.2, town!.stores / 20) : 0),
    because: (_, { town }) => `о запасах «${town!.name}» (${crowd(town!.stores)} порций на человека) пошла молва`,
    apply: (world, { town }, severity) => {
      world.newcomers(town!.id, 3 + Math.round(severity * 9))
      return `В «${town!.name}» пришли чужаки и принесли своё ремесло`
    },
    follow: [{ event: 'feud', chance: 0.15, delay: 500 }],
  },
  {
    id: 'insight', topic: 'technology', valence: 0.7, weight: 0.5, cooldown: 2, targets: towns(),
    fit: (pulse, { town }) => (pulse.year > 1 ? 0.25 + town!.hunger + town!.crowding * 0.5 : 0),
    because: (_, { town }) => (town!.hunger > 0.3 ? `в «${town!.name}» голодно, и нужда заставляет думать` : `в «${town!.name}» ${crowd(town!.people)} голов, кому-то да придёт мысль`),
    apply: (world, { town }) => (world.insight(town!.id) ? `Озарение в «${town!.name}»` : null),
  },
  {
    id: 'feud', topic: 'conflict', valence: -0.7, weight: 0.6, cooldown: 4, targets: pairs((town, other) => !town.foes.includes(other.id)),
    fit: (_, { town, other }) => town!.hunger + other!.hunger + (town!.crowding + other!.crowding) * 0.5,
    because: (_, { town, other }) => `«${town!.name}» и «${other!.name}» делят одни луга: ${crowd(town!.people)} и ${crowd(other!.people)} ртов`,
    apply: (world, { town, other }, severity) => {
      world.tie(town!.id, other!.id, -0.4 - severity * 0.6)
      return `Распря между «${town!.name}» и «${other!.name}»`
    },
    follow: [{ event: 'alliance', chance: 0.35, delay: 1400 }],
  },
  {
    id: 'alliance', topic: 'growth', valence: 0.6, weight: 0.4, cooldown: 5, targets: pairs((town, other) => !town.friends.includes(other.id)),
    fit: (_, { town, other }) => 0.3 + Math.min(0.7, Math.abs(town!.stores - other!.stores) / 20),
    because: (_, { town, other }) => `у «${town!.name}» запасов на ${crowd(town!.stores)} порций, у «${other!.name}» на ${crowd(other!.stores)}: есть чем меняться`,
    apply: (world, { town, other }, severity) => {
      world.tie(town!.id, other!.id, 0.5 + severity * 0.6)
      return `Свадебный союз «${town!.name}» и «${other!.name}»`
    },
  },
  {
    id: 'schism', topic: 'migration', valence: -0.2, weight: 0.5, cooldown: 8, targets: towns(town => town.people >= 80),
    fit: (_, { town }) => town!.crowding + Math.min(0.5, town!.people / 600),
    because: (_, { town }) => `в «${town!.name}» уже ${crowd(town!.people)} человек, и все не уживаются`,
    apply: (world, { town }) => (world.split(town!.id) ? `Раскол в «${town!.name}»: часть людей уходит` : null),
    follow: [{ event: 'feud', chance: 0.3, delay: 900 }, { event: 'alliance', chance: 0.25, delay: 900 }],
  },
  {
    id: 'wolves', topic: 'conflict', valence: -0.6, weight: 0.45, cooldown: 4, targets: towns(),
    fit: (pulse, { town }) => (pulse.wolves < 6 ? 0.6 : 0.15) + (pulse.season === WINTER ? 0.4 : 0) + town!.stores / 100,
    because: (pulse, { town }) => `${SEASONS[pulse.season]}: волки голодны, а у «${town!.name}» пахнет жильём и скотом`,
    apply: (world, { town }, severity) => {
      world.release('wolf', { x: town!.x + 120, z: town!.z }, 2 + Math.round(severity * 3))
      return `Волчья стая пришла к «${town!.name}»`
    },
  },
  {
    id: 'herd', topic: 'recovery', valence: 0.5, weight: 0.4, cooldown: 4, targets: towns(),
    fit: (pulse, { town }) => (pulse.season === WINTER ? 0.1 : 0.3 + town!.hunger),
    because: (pulse, { town }) => `${SEASONS[pulse.season]}: травы вокруг «${town!.name}» хватает на большое стадо`,
    apply: (world, { town }, severity, pulse) => {
      world.release(herdFor[(pulse.year + town!.id) % herdFor.length], { x: town!.x - 130, z: town!.z + 40 }, 3 + Math.round(severity * 4))
      return `К «${town!.name}» вышло дикое стадо`
    },
  },
  {
    id: 'quake', topic: 'quake', valence: -1, weight: 0.3, cooldown: 12, targets: towns(),
    fit: pulse => Math.min(1, pulse.year / 20),
    because: pulse => `земля под долиной молчала и копила напряжение ${pulse.year} лет`,
    apply: (world, { town }, severity) => {
      world.disaster('quake', { x: town!.x + 90, z: town!.z - 60 }, severity)
      return `Земля дрогнула у «${town!.name}»`
    },
    follow: [{ event: 'quake', chance: 0.3, delay: 200 }],
  },
  {
    id: 'meteor', topic: 'meteor', valence: -1, weight: 0.12, cooldown: 30, targets: towns(),
    fit: () => 0.3,
    because: pulse => `в небе ${pulse.year}-го года долго висела хвостатая звезда`,
    apply: (world, { town }, severity) => {
      world.disaster('meteor', { x: town!.x + 220, z: town!.z + 160 }, severity)
      return `Камень с неба близ «${town!.name}»`
    },
  },
  {
    id: 'wildfire', topic: 'wildfire', valence: -0.8, weight: 0.35, cooldown: 7, targets: towns(),
    fit: pulse => (pulse.season === SUMMER ? 0.8 : 0.1),
    because: (_, { town }) => `лес вокруг «${town!.name}» высох до хруста`,
    apply: (world, { town }, severity) => {
      world.disaster('wildfire', { x: town!.x + 80, z: town!.z + 80 }, severity)
      return `Лесной пожар подступает к «${town!.name}»`
    },
  },
]
