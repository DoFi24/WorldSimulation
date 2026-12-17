import type { Random } from '../world/noise'

export interface EpochShift {
  temperature: number
  humidity: number
  sea: number
}

const FIRST_YEARS = 12
const SHORTEST = 14
const SPAN = 22
const RARITY = [3, 2, 2, 1, 2]

const EPOCHS: (EpochShift & { title: string })[] = [
  { title: 'Умеренная эпоха', temperature: 0, humidity: 1, sea: 0 },
  { title: 'Потепление', temperature: 3, humidity: 1.1, sea: 6 },
  { title: 'Засушливая эпоха', temperature: 2, humidity: 0.6, sea: 0 },
  { title: 'Ледниковый период', temperature: -6, humidity: 0.85, sea: -9 },
  { title: 'Влажная эпоха', temperature: 1, humidity: 1.35, sea: 2 },
]

export class ClimateEpochs {
  private index = 0
  private yearsLeft = FIRST_YEARS
  private current: EpochShift = { temperature: 0, humidity: 1, sea: 0 }
  
  constructor(private readonly random: Random) {}
  
  title(): string {
    return EPOCHS[this.index].title
  }
  
  shift(): EpochShift {
    return this.current
  }
  
  reset(): void {
    this.index = 0
    this.yearsLeft = FIRST_YEARS
    this.current = { temperature: 0, humidity: 1, sea: 0 }
  }
  
  snapshot(): { index: number; yearsLeft: number; current: EpochShift } {
    return { index: this.index, yearsLeft: this.yearsLeft, current: { ...this.current } }
  }
  
  restore(state: { index: number; yearsLeft: number; current: EpochShift }): void {
    this.index = state.index
    this.yearsLeft = state.yearsLeft
    this.current = { ...state.current }
  }
  
  private next(): number {
    const weights = EPOCHS.map((_, i) => (i === this.index ? 0 : RARITY[i]))
    let roll = this.random() * weights.reduce((sum, weight) => sum + weight, 0)
    const found = weights.findIndex(weight => (roll -= weight) < 0)
    return found < 0 ? 0 : found
  }
  
  advance(years: number): boolean {
    this.yearsLeft -= years
    const changed = this.yearsLeft <= 0
    if (changed) {
      this.index = this.next()
      this.yearsLeft = SHORTEST + this.random() * SPAN
    }
    const target = EPOCHS[this.index]
    const blend = Math.min(1, years * 0.4)
    const towards = (from: number, to: number) => from + (to - from) * blend
    this.current = {
      temperature: towards(this.current.temperature, target.temperature),
      humidity: towards(this.current.humidity, target.humidity),
      sea: towards(this.current.sea, target.sea),
    }
    return changed
  }
}
