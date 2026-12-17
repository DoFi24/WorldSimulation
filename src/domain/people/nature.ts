import type { Random } from '../world/noise'

export interface Nature {
  bold: number
  social: number
  curious: number
  diligent: number
}

const SPREAD = 0.14
const STRONG = 0.68
const WEAK = 0.32
const WORDS: [keyof Nature, string, string][] = [['bold', 'смелый', 'осторожный'], ['social', 'общительный', 'замкнутый'], ['curious', 'любопытный', 'домосед'], ['diligent', 'усердный', 'с ленцой']]

const clamp = (value: number) => Math.max(0, Math.min(1, value))

export const newNature = (random: Random): Nature => ({ bold: random(), social: random(), curious: random(), diligent: random() })

export function inheritNature(mother: Nature, father: Nature, random: Random): Nature {
  const blend = (key: keyof Nature) => clamp((mother[key] + father[key]) / 2 + (random() + random() - 1) * SPREAD * 2)
  return { bold: blend('bold'), social: blend('social'), curious: blend('curious'), diligent: blend('diligent') }
}

export function describeNature(nature: Nature): string {
  const words = WORDS.flatMap(([key, high, low]) => (nature[key] > STRONG ? [high] : nature[key] < WEAK ? [low] : []))
  return words.join(', ') || 'обычный нрав'
}
