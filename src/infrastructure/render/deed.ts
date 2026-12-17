import type { Resident } from '../../domain/life/Life'

export const DEEDS = ['chop', 'hoe', 'reap', 'hammer', 'angle'] as const

export type Deed = (typeof DEEDS)[number]

export function deedOf({ job, state, aboard }: Resident, season: number): Deed | null {
  if (state !== 'work') {
    return null
  }
  if (aboard) {
    return 'angle'
  }
  switch (job) {
    case 'lumberjack':
      return 'chop'
    case 'builder':
    case 'smith':
      return 'hammer'
    case 'farmer':
      return season === 2 ? 'reap' : 'hoe'
    case 'fisher':
      return 'angle'
    default:
      return null
  }
}
