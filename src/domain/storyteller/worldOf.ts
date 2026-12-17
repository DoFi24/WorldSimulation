import type { EventId } from '../events/EventSystem'
import type { WeatherKind } from '../events/Weather'
import type { Life } from '../life/Life'
import type { Point } from '../life/Land'
import type { StoryWorld } from './Storyteller'

export interface Heavens {
  disaster: (id: EventId, point: Point, power: number) => void
  weather: (kind: WeatherKind, seconds: number) => void
}

export const worldOf = (life: Life, heavens: Heavens): StoryWorld => ({
  disaster: heavens.disaster,
  weather: heavens.weather,
  tie: (first, second, change) => life.people.tie(first, second, change),
  outbreak: (town, share) => life.people.outbreak(town, share),
  insight: town => life.people.insight(town),
  newcomers: (town, count) => life.people.newcomers(town, count),
  split: town => life.people.split(town),
  blight: (town, share) => life.people.blight(town, share),
  windfall: town => life.people.windfall(town),
  release: (kind, point, count) => {
    for (let i = 0; i < count; i++) {
      life.ecosystem.release(kind, { x: point.x + (i % 3) * 7, z: point.z + Math.floor(i / 3) * 7 })
    }
  },
})
