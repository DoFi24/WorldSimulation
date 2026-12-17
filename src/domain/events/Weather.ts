import { YEAR_SECONDS } from '../time/Calendar'

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'storm' | 'drought' | 'fog'

export const WEATHER: Record<WeatherKind, { title: string; rain: number; wind: number; cloud: number; fog: number; evaporation: number; humidity: number; cloudWater: number; weight: number }> = {
  clear: { title: 'Ясно', rain: 0, wind: 0.8, cloud: 0.1, fog: 0, evaporation: 1, humidity: 0.55, cloudWater: 0, weight: 5 },
  cloudy: { title: 'Облачно', rain: 0, wind: 1, cloud: 0.6, fog: 0.05, evaporation: 0.6, humidity: 0.9, cloudWater: 0.01, weight: 3 },
  rain: { title: 'Дождь', rain: 0.45, wind: 1.1, cloud: 0.85, fog: 0.15, evaporation: 0.2, humidity: 1.15, cloudWater: 0.032, weight: 3 },
  snow: { title: 'Снег', rain: 0.4, wind: 1, cloud: 0.9, fog: 0.15, evaporation: 0.2, humidity: 1.1, cloudWater: 0.03, weight: 0 },
  storm: { title: 'Гроза', rain: 1, wind: 2.2, cloud: 1, fog: 0.25, evaporation: 0.1, humidity: 1.4, cloudWater: 0.065, weight: 1 },
  drought: { title: 'Засуха', rain: 0, wind: 0.7, cloud: 0, fog: 0, evaporation: 5, humidity: 0.15, cloudWater: 0, weight: 0.4 },
  fog: { title: 'Туман', rain: 0.03, wind: 0.2, cloud: 0.5, fog: 1, evaporation: 0.2, humidity: 1.0, cloudWater: 0.01, weight: 0.8 },
}

export interface WeatherState {
  kind: WeatherKind
  rain: number
  wind: number
  cloud: number
  fog: number
  evaporation: number
  humidity: number
  cloudWater: number
  windAngle: number
}

export interface Observed {
  rain: number
  cloud: number
  temperature: number
  wind: number
  windAngle: number
  humidity: number
}

const RAIN_SCALE = 500
const CLOUD_SCALE = 8
const DRIZZLE = 0.0003
const DOWNPOUR = 0.003
const WARM_STORM = 14
const FREEZING = 1
const OVERCAST = 0.35
const DRY_HEAT = 22
const PARCHED = YEAR_SECONDS * 0.4

export class Weather {
  private kind: WeatherKind = 'clear'
  private forced = false
  private remaining = 0
  private spelled: WeatherKind | null = null
  private dry = 0
  private current: WeatherState = { kind: 'clear', rain: 0, wind: 0.8, cloud: 0.1, fog: 0, evaporation: 1, humidity: 0.55, cloudWater: 0, windAngle: 0.6 }
  
  force(kind: WeatherKind | null): void {
    this.forced = kind !== null
    if (kind !== null) {
      this.kind = kind
      this.apply(kind)
    }
  }
  
  spell(kind: WeatherKind, seconds: number): void {
    if (this.forced) {
      return
    }
    this.spelled = kind
    this.remaining = seconds
    this.apply(kind)
  }
  
  isForced(): boolean {
    return this.forced
  }
  
  overridden(): boolean {
    return this.forced || this.spelled !== null
  }
  
  state(): WeatherState {
    return this.current
  }
  
  advance(seconds: number): void {
    if (this.spelled) {
      this.remaining -= seconds
      if (this.remaining <= 0) {
        this.spelled = null
      }
    }
  }
  
  observe(sky: Observed, seconds: number): void {
    const wet = sky.rain > DRIZZLE
    this.dry = wet ? 0 : sky.temperature > DRY_HEAT ? this.dry + seconds : Math.max(0, this.dry - seconds)
    if (this.forced || this.spelled) {
      this.apply(this.forced ? this.kind : this.spelled!)
      return
    }
    this.kind = this.describe(sky)
    this.current = {
      kind: this.kind,
      rain: Math.min(1, sky.rain * RAIN_SCALE),
      wind: sky.wind,
      cloud: Math.min(1, sky.cloud * CLOUD_SCALE),
      fog: 0,
      evaporation: 1,
      humidity: sky.humidity,
      cloudWater: 0,
      windAngle: sky.windAngle,
    }
  }
  
  private describe(sky: Observed): WeatherKind {
    if (sky.rain > DRIZZLE) {
      if (sky.rain > DOWNPOUR && sky.temperature > WARM_STORM) {
        return 'storm'
      }
      if (sky.temperature < FREEZING) {
        return 'snow'
      }
      return 'rain'
    }
    if (this.dry > PARCHED) {
      return 'drought'
    }
    return Math.min(1, sky.cloud * CLOUD_SCALE) > OVERCAST ? 'cloudy' : 'clear'
  }
  
  private apply(kind: WeatherKind): void {
    const table = WEATHER[kind]
    this.current = { kind, rain: table.rain, wind: table.wind, cloud: table.cloud, fog: table.fog, evaporation: table.evaporation, humidity: table.humidity, cloudWater: table.cloudWater, windAngle: this.current.windAngle }
  }
}
