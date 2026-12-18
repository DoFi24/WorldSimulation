import type { ChronicleEntry, Topic } from './Chronicle'

const GRAVE: Topic[] = ['founded', 'abandoned', 'hunger', 'conflict', 'quake', 'eruption', 'meteor', 'tsunami', 'tornado', 'flood', 'wildfire', 'shortage', 'epoch', 'destroyed']
const EVERYDAY: Topic[] = ['technology', 'growth', 'recovery']
const MOMENTOUS = /большой город|великий город|теперь это город|срослись|союз|обоз|поветрие|Мор в|Раскол|тесноте и грязи|вырублен|вождём выбрали|идут войной|в набег|Война за|Прошло |Появился новый мир/
const ECHO_YEARS = 2

const weighty = ({ topic, text, because }: ChronicleEntry): boolean =>
  MOMENTOUS.test(text) || (topic !== undefined && GRAVE.includes(topic)) || (because !== undefined && topic !== undefined && !EVERYDAY.includes(topic))

export function majorEntries(entries: readonly ChronicleEntry[]): ChronicleEntry[] {
  return entries.filter((entry, i) => weighty(entry) && !entries.slice(i + 1).some(older => older.text === entry.text && entry.year - older.year <= ECHO_YEARS))
}

export function nextSight(entries: readonly ChronicleEntry[], seen: number): { point: { x: number; z: number } | null; seen: number } {
  const newest = Math.max(seen, ...entries.map(entry => entry.id))
  const fresh = majorEntries(entries).find(entry => entry.id > seen && entry.point)
  return { point: fresh?.point ?? null, seen: newest }
}
