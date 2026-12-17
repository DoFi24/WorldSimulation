import type { Body } from './motion'
import type { AnimalKind } from './species'

export type AnimalState = 'wander' | 'graze' | 'seek' | 'drink' | 'home' | 'sleep' | 'flee' | 'stalk' | 'hunt' | 'eat' | 'follow' | 'rest' | 'leave'

export interface Genes {
  speed: number
  sight: number
  size: number
}

export interface Animal extends Body {
  id: number
  kind: AnimalKind
  energy: number
  age: number
  sick: boolean
  water: number
  stamina: number
  hx: number
  hz: number
  wx: number | null
  wz: number | null
  mother: number | null
  target: number | null
  genes: Genes
  state: AnimalState
  fright: number
  store: number
  fromX: number
  fromZ: number
}

export interface Carcass {
  id: number
  x: number
  z: number
  meat: number
  age: number
  plant?: boolean
}

type Known = 'id' | 'kind' | 'x' | 'z' | 'heading' | 'energy' | 'age' | 'sick'
export type SavedAnimal = Pick<Animal, Known> & Partial<Omit<Animal, Known>>

export function revive(saved: SavedAnimal): Animal {
  return {
    course: saved.heading,
    speed: 0,
    pace: 0,
    stride: 0,
    water: 1,
    stamina: 1,
    hx: saved.x,
    hz: saved.z,
    wx: null,
    wz: null,
    mother: null,
    target: null,
    genes: { speed: 1, sight: 1, size: 1 },
    state: 'wander',
    fright: 0,
    store: 0,
    fromX: saved.x,
    fromZ: saved.z,
    ...saved,
  }
}
