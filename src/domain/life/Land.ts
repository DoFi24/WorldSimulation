import type { Topic } from '../chronicle/Chronicle'
import type { AnimalKind } from './species'

export interface LandSample {
  height: number
  water: number
  lava: number
  fire: number
  grass: number
  trees: number
  snow: number
  temperature: number
  foul?: number
  salt?: number
  ice?: number
}

export interface Land {
  wildlife?: readonly { kind: AnimalKind; x: number; z: number }[]
  plotMeters: number
  sample: (x: number, z: number) => LandSample
  solid?: (x: number, z: number) => boolean
  wind?: Point
  folk?: readonly Human[]
  deck?: (x: number, z: number) => boolean
  rain?: number
  season?: number
  guarded?: readonly Refuge[]
}

export interface Human {
  x: number
  z: number
  armed: boolean
}

export interface Impact {
  kind: 'shock' | 'wind' | 'bury' | 'ash'
  x: number
  z: number
  radius: number
  force: number
}

export interface Refuge {
  x: number
  z: number
  radius: number
}

export interface Point {
  x: number
  z: number
}

export interface News {
  text: string
  point: Point
  topic: Topic
}
