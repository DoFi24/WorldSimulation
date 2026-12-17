import type { Animal } from './animal'

export const LABELS = ['боится', 'охотится', 'болен', 'голоден', 'пьёт', 'спит'] as const

export type Label = (typeof LABELS)[number]

export function label(animal: Animal): Label | null {
  if (animal.state === 'flee') {
    return 'боится'
  }
  if (animal.state === 'hunt' || animal.state === 'stalk') {
    return 'охотится'
  }
  if (animal.sick) {
    return 'болен'
  }
  if (animal.energy < 0.3) {
    return 'голоден'
  }
  if (animal.state === 'drink') {
    return 'пьёт'
  }
  return animal.state === 'sleep' ? 'спит' : null
}
