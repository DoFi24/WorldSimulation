import type { Mind, Bent } from '../knowledge/learning'
import type { DiscoveryId } from '../knowledge/discoveries'
import type { News, Point } from '../life/Land'
import type { Place } from './exploration'
import type { DeathCause } from '../people/death'
import type { Haunt } from '../people/haunts'
import type { Chief } from './chief'
import type { Mineral } from './deposits'
import type { Port } from './sea'
import type { Terrain } from './layout'
import type { Raid } from './relations'
import type { Piece } from './works'

export interface House extends Point {
  heading: number
  grand: boolean
  built: number
  stilted?: boolean
  ground?: number
  stone?: boolean
  damage?: number
  fire?: number
}

export interface Relic extends House {
  age: number
}

export interface Ruin extends Point {
  stone: boolean
  age: number
}

export interface Field extends Point {
  soil?: number
  fallow?: boolean
  crop?: number
  slope?: number
}

export interface Road {
  from: Point
  to: Point
}

export interface Highway extends Road {
  path: Point[]
}

export interface Levee extends Point {
  crest: number
}

export interface Canal extends Road {
  level: number
  fall: number
  tended?: number
}

export interface Rumour {
  about: number
  kind: 'plague' | 'hunger'
  until: number
}

export interface Flow {
  from: Point
  to: Point
  size: number
  born: number
  kind: 'move' | 'found'
}

export interface Site extends Point {
  name: string
}

export type Cargo = 'grain' | 'wood' | Mineral

export interface Settlement extends Point {
  id: number
  name: string
  people: number
  food: number
  wood: number
  houses: House[]
  fields: Field[]
  knowledge?: Mind
  gardens?: Point[]
  pondered?: number
  losses?: number
  burnt?: number
  inundated?: number
  feud?: number
  ailing?: number
  toil?: number
  cramped?: number
  barren?: number
  watered?: { at: number; near: boolean }
  thinker?: string
  bent?: Bent
  plagued?: number
  plague?: { left: number; total: number }
  splitting?: boolean
  quarters?: { x: number; z: number; axis: number; name: string }[]
  wall?: Piece[]
  channel?: Point[]
  shape?: string
  shapedAt?: number
  channelled?: number
  wet?: number
  pen?: Point
  penSite?: Point
  worn?: number
  toll?: Partial<Record<DeathCause, number>>
  deaths?: Partial<Record<DeathCause, number>>
  sages?: { name: string; id: DiscoveryId }[]
  feast?: number
  aqueduct?: Point
  wheel?: Point
  places?: Place[]
  haunts?: Haunt[]
  hay?: number
  helped?: number
  remedies?: number
  customs?: string[]
  tools?: number
  rumours?: Rumour[]
  chief?: Chief
  salted?: number
  cistern?: number
  faith?: number
  omen?: { topic: string; wait: number }
  shelters?: Point[]
  camps?: (Point & { time: number })[]
  ties?: Record<number, number>
  raid?: Raid
  mills: Point[]
  boats: Point[]
  mine: Point | null
  dug?: number
  supply?: Mineral[]
  drowned?: boolean
  hollow?: number
  withering?: boolean
  terrain?: Terrain
  woodland?: number
  surveyedWood?: number
  canals: Canal[]
  parent: number | null
  rank: number
  tech: number
  progress: number
  age: number
  quarrel: number
  hungry: boolean
  levee: boolean
  palisade: boolean
  axis?: number
  flood?: number
  soaked?: Point[]
  ruins?: Ruin[]
  manure?: number
  chill?: number
  warned?: number
  graves?: number
  shipment?: { cargo: Cargo; until: number }
  dealt?: number
  hall?: boolean
  port?: Port | null
  pier?: boolean
  ships?: number
  alarm?: number
  cheer?: number
  weir?: Point & { heading: number }
  conduit?: Canal
  sewer?: Point
  grudge?: { id: number; name: string }
  uprooted?: number
  starved?: number
  traffic?: number
  dispatched?: number
  supplied?: boolean
  tainted?: number
  parched?: number
  route?: { path: Point[] | null; surveyed: number }
  log: string[]
}

export interface CivilizationReport {
  founded: number
  merged?: { from: number; into: number }[]
  destroyedHouses: number
  felled: Point[]
  ploughed: Point[]
  slides?: Point[]
  levees: Levee[]
  canals: Canal[]
  mined: Point[]
  pollution: Point[]
  news: News[]
}

export const RANKS = ['Хутор', 'Деревня', 'Город', 'Большой город', 'Великий город']

export const TECHNOLOGIES = ['Собиратели и охотники', 'Земледельцы и пастухи', 'Ремесленники', 'Мастера металла']
