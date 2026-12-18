import type { Job, Resident } from './Folk'

const PEAK = 1
const STEP = 0.02
const GAP = 0.2
const NEAR = 15
const LEGACY = 0.3
const KEEPING = 0.6
const GIFT = 0.6
const CRAFTS: Job[] = ['farmer', 'hunter', 'fisher', 'lumberjack', 'builder', 'smith', 'potter', 'miller', 'shepherd']

export const gift = (person: Resident): number => 1 + (person.skill ?? 0) * GIFT

export function practise(person: Resident, others: readonly Resident[]): void {
  const diligence = 0.5 + (person.nature?.diligent ?? 0.5)
  const teacher = others.some(other => other !== person && other.job === person.job && (other.skill ?? 0) > (person.skill ?? 0) + GAP && Math.hypot(other.x - person.x, other.z - person.z) < NEAR)
  person.skill = Math.min(PEAK, (person.skill ?? 0) + STEP * diligence * (teacher ? 2 : 1) * (1 - (person.skill ?? 0) * 0.6))
}

export const seasoned = (age: number, luck: number): number => Math.min(0.7, Math.max(0, (age - 16) / 45) * (0.3 + luck * 0.7))

export function inherit(parents: readonly Resident[], neighbours: readonly Resident[], luck: number, fallback: Job, taught = 0): { job: Job; skill: number } {
  const parent = parents.filter(candidate => CRAFTS.includes(candidate.job)).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0))[0]
  if (parent && luck < KEEPING) {
    return { job: parent.job, skill: Math.max(taught, (parent.skill ?? 0) * LEGACY) }
  }
  const counts = new Map<Job, number>()
  neighbours.filter(other => CRAFTS.includes(other.job)).forEach(other => counts.set(other.job, (counts.get(other.job) ?? 0) + 1))
  const wanted = [...counts.entries()].sort((a, b) => a[1] - b[1])[0]?.[0]
  return { job: luck > 0.85 && wanted ? wanted : fallback, skill: taught }
}
