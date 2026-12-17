import type { Side } from '../civilization/sea'
import type { Impact } from '../life/Land'
import { StampMode, stampOf, type Stamp } from '../sim/Stamp'
import type { PlotPoint } from '../world/HeightMap'
import type { Random } from '../world/noise'

const OVERCAST = 3

export type EventId =
  | 'quake'
  | 'eruption'
  | 'meteor'
  | 'tornado'
  | 'tsunami'
  | 'flood'
  | 'lightning'
  | 'wildfire'
  | 'landslide'
  | 'sinkhole'
  | 'geyser'
  | 'blizzard'
  | 'blight'

export interface EventInfo {
  id: EventId
  title: string
  duration: number
  randomWeight: number
}

export const EVENTS: EventInfo[] = [
  { id: 'quake', title: 'Землетрясение', duration: 6, randomWeight: 0 },
  { id: 'eruption', title: 'Извержение', duration: 22, randomWeight: 0 },
  { id: 'meteor', title: 'Метеорит', duration: 3, randomWeight: 0.5 },
  { id: 'tornado', title: 'Торнадо', duration: 14, randomWeight: 1.5 },
  { id: 'tsunami', title: 'Цунами', duration: 5, randomWeight: 0 },
  { id: 'flood', title: 'Паводок', duration: 12, randomWeight: 0 },
  { id: 'lightning', title: 'Молния', duration: 0.5, randomWeight: 0 },
  { id: 'wildfire', title: 'Лесной пожар', duration: 2, randomWeight: 0 },
  { id: 'landslide', title: 'Оползень', duration: 5, randomWeight: 0 },
  { id: 'sinkhole', title: 'Провал', duration: 3, randomWeight: 1 },
  { id: 'geyser', title: 'Гейзер', duration: 15, randomWeight: 1 },
  { id: 'blizzard', title: 'Метель', duration: 16, randomWeight: 0.8 },
  { id: 'blight', title: 'Вредители', duration: 14, randomWeight: 0 },
]

export interface ActiveEvent {
  id: EventId
  x: number
  z: number
  power: number
  age: number
  duration: number
  angle: number
}

export interface EventFrame {
  stamps: Stamp[]
  shaking: number
  impacts: Impact[]
}

export class EventSystem {
  private events: ActiveEvent[] = []
  
  private shore: Side = 'south'
  
  constructor(
    private readonly random: Random,
    private readonly plotMeters: number,
  ) {}
  
  active(): readonly ActiveEvent[] {
    return this.events
  }
  
  clear(): void {
    this.events = []
  }
  
  trigger(id: EventId, point: PlotPoint, power: number): ActiveEvent {
    const info = EVENTS.find(event => event.id === id)!
    const event = { id, x: point.x, z: point.z, power, age: 0, duration: info.duration, angle: this.random() * Math.PI * 2 }
    this.events.push(event)
    return event
  }
  
  maybeSpawn(seconds: number, frequency: number): ActiveEvent | null {
    if (frequency <= 0 || this.random() >= (seconds * frequency) / 25) {
      return null
    }
    const outside = EVENTS.filter(event => event.randomWeight > 0)
    let roll = this.random() * outside.reduce((sum, event) => sum + event.randomWeight, 0)
    const info = outside.find(event => (roll -= event.randomWeight) <= 0) ?? outside[0]
    const point = { x: this.plotMeters * (0.15 + this.random() * 0.7), z: this.plotMeters * (0.15 + this.random() * 0.7) }
    return this.trigger(info.id, point, 0.4 + this.random() * 0.6)
  }
  
  advance(seconds: number): EventFrame {
    const frame: EventFrame = { stamps: [], shaking: 0, impacts: [] }
    for (const event of this.events) {
      const first = event.age === 0
      event.age += seconds
      this.emit(event, seconds, first, frame)
    }
    this.events = this.events.filter(event => event.age < event.duration)
    return frame
  }
  
  face(side: Side): void {
    this.shore = side
  }
  
  private emit(event: ActiveEvent, dt: number, first: boolean, frame: EventFrame): void {
    const { x, z, power, angle, age, duration } = event
    const scatter = (radius: number) => ({ x: x + (this.random() - 0.5) * radius * 2, z: z + (this.random() - 0.5) * radius * 2 })
    const push = (mode: Stamp['mode'], px: number, pz: number, radius: number, amount: number, dirX = 1, dirZ = 0) => {
      frame.stamps.push({ ...stampOf(mode, px, pz, radius, amount), dirX, dirZ })
    }
    const strike = (kind: Impact['kind'], px: number, pz: number, radius: number, force: number) => {
      frame.impacts.push({ kind, x: px, z: pz, radius, force })
    }
    switch (event.id) {
      case 'quake': {
        strike('shock', x, z, 150 + power * 200, (power * 1.8 * dt) / duration)
        frame.shaking = Math.max(frame.shaking, power * Math.min(1, (duration - age) / 2 + 0.2))
        push(StampMode.fault, x, z, 150 + power * 200, (power * 30 * dt) / duration, Math.cos(angle), Math.sin(angle))
        break
      }
      case 'eruption': {
        if (first) {
          push(StampMode.crater, x, z, 14 + power * 8, 5)
          strike('shock', x, z, 140 + power * 80, power * 0.8)
          strike('ash', x, z, 260 + power * 200, 1.6)
        }
        if (age < duration * 0.8) {
          push(StampMode.lava, x, z, 16 + power * 10, (0.4 + power * 0.9) * dt)
          for (let puff = 0; puff < 3; puff++) {
            const reach = 40 + this.random() * (240 + power * 160)
            const bearing = event.angle + (this.random() - 0.5) * (puff === 0 ? Math.PI * 2 : 2)
            push(StampMode.ash, x + Math.cos(bearing) * reach, z + Math.sin(bearing) * reach, 70 + reach * 0.2, 0.35 * power * dt)
          }
          if (this.random() < dt * 2) {
            const bomb = scatter(130)
            push(StampMode.ignite, bomb.x, bomb.z, 8, 1)
          }
        }
        break
      }
      case 'meteor': {
        if (age >= 1.4 && age - dt < 1.4) {
          push(StampMode.crater, x, z, 30 + power * 55, 16 + power * 28)
          push(StampMode.ignite, x, z, 60 + power * 80, 1)
          strike('shock', x, z, 110 + power * 160, 0.8 + power * 1.2)
        }
        if (age >= 1.4) {
          frame.shaking = Math.max(frame.shaking, power * (1 - (age - 1.4) / (duration - 1.4)))
        }
        break
      }
      case 'tornado': {
        const travel = age * 14
        const wobble = Math.sin(age * 1.7) * 30
        const px = x + Math.cos(angle) * travel - Math.sin(angle) * wobble
        const pz = z + Math.sin(angle) * travel + Math.cos(angle) * wobble
        push(StampMode.blast, px, pz, 18 + power * 26, power * 2.5 * dt, Math.cos(angle), Math.sin(angle))
        strike('wind', px, pz, 24 + power * 26, power * 2.2 * dt)
        break
      }
      case 'tsunami': {
        if (age < 1.6) {
          const near = 95
          const far = this.plotMeters - near
          for (let i = 0; i < 9; i++) {
            const along = (i + 0.5) * (this.plotMeters / 9)
            const [px, pz] = { north: [along, near], south: [along, far], west: [near, along], east: [far, along] }[this.shore]
            push(StampMode.brine, px, pz, 80, (12 + power * 24) * dt)
          }
        }
        break
      }
      case 'flood': {
        push(StampMode.water, x, z, 45 + power * 45, (1.5 + power * 4) * dt)
        push(StampMode.cloud, x, z, 220, 1.5 * dt)
        break
      }
      case 'lightning': {
        if (first) {
          push(StampMode.ignite, x, z, 7, 1)
          push(StampMode.crater, x, z, 4, 0.6)
          strike('shock', x, z, 8, 0.6)
        }
        break
      }
      case 'wildfire': {
        push(StampMode.ignite, x, z, 20 + power * 40, 3 * dt)
        break
      }
      case 'landslide': {
        const spot = scatter(40)
        push(StampMode.sinkhole, spot.x, spot.z, 25 + power * 20, power * 3 * dt)
        push(StampMode.gravel, spot.x, spot.z, 35 + power * 20, power * 3.4 * dt)
        frame.shaking = Math.max(frame.shaking, power * 0.7)
        strike('bury', x, z, 35 + power * 25, (power * 1.6 * dt) / duration)
        break
      }
      case 'sinkhole': {
        push(StampMode.sinkhole, x, z, 16 + power * 28, (power * 24 * dt) / duration)
        break
      }
      case 'geyser': {
        if (Math.sin(age * 2.2) > 0) {
          push(StampMode.water, x, z, 7, (5 + power * 10) * dt)
          push(StampMode.vapor, x, z, 40, 2 * dt)
          push(StampMode.heat, x, z, 24, 30 * dt)
        }
        break
      }
      case 'blight': {
        push(StampMode.fell, x + Math.cos(angle) * age * 9, z + Math.sin(angle) * age * 9, 30 + power * 30, power * 0.22 * dt)
        break
      }
      case 'blizzard': {
        const middle = this.plotMeters / 2
        push(StampMode.snow, middle, middle, this.plotMeters * OVERCAST, (0.012 + power * 0.02) * dt)
        push(StampMode.freeze, middle, middle, this.plotMeters * OVERCAST, 3 * dt)
        break
      }
    }
  }
}
