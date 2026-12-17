export type Spell = 'calm' | 'drought' | 'frost' | 'winter'

export const SPELLS: Record<Spell, { temperature: number; humidity: number; news: string; trouble: string }> = {
  calm: { temperature: 0, humidity: 1, news: '', trouble: '' },
  drought: { temperature: 4, humidity: 0.45, news: 'Засуха по всей долине: дожди не идут, поля сохнут', trouble: 'Засуха: хлеб и травы сохнут' },
  frost: { temperature: -9, humidity: 0.9, news: 'Холодная весна: морозы не отпускают, сев задержался', trouble: 'Холодная весна: сев задерживается' },
  winter: { temperature: -10, humidity: 1, news: 'Суровая зима: дров и еды уходит вдвое больше', trouble: 'Суровая зима' },
}

const SPRING = 0
const WINTER = 3
const FROST = 0.1
const DROUGHT = 0.24
const BITTER = 0.15
const STREAK = 0.12

export function rollSpell(season: number, previous: Spell, roll: number): Spell {
  if (season === WINTER) {
    return roll < BITTER ? 'winter' : 'calm'
  }
  if (season !== SPRING) {
    return previous
  }
  if (roll < FROST) {
    return 'frost'
  }
  return roll < DROUGHT + (previous === 'drought' ? STREAK : 0) ? 'drought' : 'calm'
}
