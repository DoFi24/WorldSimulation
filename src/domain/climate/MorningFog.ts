export interface Night {
  cloud: number
  wind: number
  humidity: number
}

const BY_SEASON = [0.6, 0.25, 0.85, 0.35]
const CALM_UP_TO = 1.3
const CALM_SPAN = 0.8
const DAMPEST = 0.8
const DRIEST = 0.3
const SETS_IN = 0.9
const FULL_FROM = 0.04
const BURNT_OFF = 0.16
const CLOUD_BLANKET = 0.8

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

export function fogChance(season: number, { cloud, wind, humidity }: Night): number {
  const clear = 1 - clamp(cloud) * CLOUD_BLANKET
  const calm = clamp((CALM_UP_TO - wind) / CALM_SPAN)
  const damp = clamp((humidity - DRIEST) / (DAMPEST - DRIEST), 0.1)
  return BY_SEASON[season] * clear * calm * damp
}

export function fogLevel(phase: number, misty: boolean): number {
  if (!misty) {
    return 0
  }
  if (phase >= SETS_IN) {
    return (phase - SETS_IN) / (1 - SETS_IN)
  }
  if (phase < FULL_FROM) {
    return 1
  }
  return phase < BURNT_OFF ? 1 - (phase - FULL_FROM) / (BURNT_OFF - FULL_FROM) : 0
}
