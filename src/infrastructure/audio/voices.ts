import type { AnimalKind } from '../../domain/life/species'

export interface Scene {
  animals: readonly { kind: AnimalKind; x: number; z: number; state: string }[]
  people: readonly { x: number; z: number; state: string }[]
}

export interface Voices {
  wolf: number
  sheep: number
  cow: number
  chicken: number
  frog: number
  dog: number
  talk: number
  work: number
}

const EARSHOT = 90
const HOWL = 450
const DEAF = 450

export function voicesNear(focus: { x: number; z: number }, height: number, night: boolean, { animals, people }: Scene): Voices {
  const loudness = Math.max(0, Math.min(1, (DEAF - height) / (DEAF - 80)))
  const near = (item: { x: number; z: number }, reach: number) => Math.hypot(item.x - focus.x, item.z - focus.z) < reach
  const chorus = (kind: AnimalKind, reach = EARSHOT) => Math.min(1, animals.filter(animal => animal.kind === kind && animal.state !== 'sleep' && near(animal, reach)).length / 5) * loudness
  const crowd = (state: (value: string) => boolean) => Math.min(1, people.filter(person => state(person.state) && near(person, EARSHOT)).length / 12) * loudness
  return {
    wolf: night ? chorus('wolf', HOWL) : 0,
    sheep: chorus('sheep'),
    cow: chorus('cow'),
    chicken: night ? 0 : chorus('chicken'),
    frog: chorus('frog'),
    dog: chorus('dog'),
    talk: crowd(state => state !== 'sleep'),
    work: crowd(state => state === 'work'),
  }
}
