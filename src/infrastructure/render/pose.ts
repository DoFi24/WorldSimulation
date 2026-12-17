export type Style = 'walk' | 'hop' | 'fly' | 'swim'

export interface Motion {
  stride: number
  speed: number
  time: number
  seed: number
}

export interface Pose {
  legs: [number, number, number, number]
  lift: number
  wing: number
  tail: number
}

export function pose(style: Style, { stride, speed, time, seed }: Motion): Pose {
  const effort = Math.min(1, speed / 5)
  const rest: Pose = { legs: [0, 0, 0, 0], lift: 0, wing: 0, tail: 0 }
  switch (style) {
    case 'walk': {
      if (effort === 0) {
        return rest
      }
      const swing = Math.sin(stride * 2.2) * 0.7 * effort
      return { legs: [swing, -swing, -swing, swing], lift: Math.abs(Math.cos(stride * 2.2)) * 0.12 * effort, wing: 0, tail: swing * 0.3 }
    }
    case 'hop': {
      if (effort === 0) {
        return rest
      }
      const phase = Math.sin(stride * 1.6)
      const swing = phase * 0.9 * effort
      return { legs: [swing, swing, -swing, -swing], lift: Math.abs(phase) * 1.1 * effort, wing: 0, tail: 0 }
    }
    case 'fly':
      return { ...rest, wing: Math.sin(time * 11 + seed) * 0.65, lift: Math.sin(time * 2 + seed) * 2 }
    case 'swim':
      return { ...rest, tail: Math.sin(stride * 4 + time * 2 + seed) * (0.25 + 0.4 * effort) }
  }
}
