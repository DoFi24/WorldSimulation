import type { Cause } from '../geology/Tectonics'
import type { Random } from '../world/noise'

export interface SkySample {
  rain: number
  temperature: number
  grass: number
  trees: number
  water: number
}

export class Director {
  constructor(
    private readonly random: Random,
    private readonly plotMeters: number,
  ) {}
  
  advance(seconds: number, disasterFrequency: number, sample: (x: number, z: number) => SkySample): Cause[] {
    if (disasterFrequency <= 0) {
      return []
    }
    const causes: Cause[] = []
    const point = { x: this.random() * this.plotMeters, z: this.random() * this.plotMeters }
    const here = sample(point.x, point.z)
    if (here.rain > 0.001 && here.temperature > 8 && this.random() < seconds * here.rain * 90) {
      causes.push({ id: 'lightning', point, power: 0.6, reason: 'Молния из грозовой тучи' })
    }
    const parched = here.temperature > 27 && here.rain < 0.0001 && here.water < 0.05 && Math.max(here.grass, here.trees) > 0.4
    if (parched && this.random() < seconds * disasterFrequency * (here.temperature - 27) * 0.008) {
      causes.push({ id: 'wildfire', point, power: 0.4, reason: 'Жара и сушь воспламенили растительность' })
    }
    if (here.trees > 0.75 && here.temperature > 12 && this.random() < seconds * disasterFrequency * 0.012) {
      causes.push({ id: 'blight', point, power: 0.7, reason: 'Густой лес в тепле стал рассадником' })
    }
    return causes
  }
}
