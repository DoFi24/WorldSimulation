export type Topic =
  | 'quake' | 'eruption' | 'meteor' | 'tornado' | 'tsunami' | 'flood' | 'lightning' | 'wildfire' | 'landslide' | 'sinkhole' | 'geyser' | 'blizzard' | 'blight'
  | 'fire' | 'ash' | 'carbon' | 'water' | 'bare' | 'recovery' | 'storm' | 'drought' | 'epoch'
  | 'founded' | 'growth' | 'migration' | 'hunger' | 'destroyed' | 'abandoned' | 'dam' | 'conflict' | 'disease' | 'technology' | 'canal' | 'shortage' | 'world'

export interface ChronicleEntry {
  id: number
  year: number
  season: string
  text: string
  topic?: Topic
  point?: { x: number; z: number }
  cause?: number
  because?: string
  saga?: string
}

const CAUSES: Partial<Record<Topic, Topic[]>> = {
  fire: ['wildfire', 'lightning', 'eruption', 'meteor', 'drought'],
  wildfire: ['drought', 'epoch'],
  ash: ['eruption', 'fire', 'meteor'],
  carbon: ['fire', 'eruption'],
  water: ['storm', 'flood', 'tsunami', 'blizzard'],
  bare: ['fire', 'blight', 'drought', 'eruption', 'meteor', 'tornado'],
  tsunami: ['quake'],
  landslide: ['quake', 'storm'],
  destroyed: ['quake', 'eruption', 'tsunami', 'flood', 'water', 'fire', 'wildfire', 'meteor', 'tornado', 'landslide'],
  hunger: ['drought', 'bare', 'fire', 'ash', 'blight', 'water', 'destroyed', 'epoch'],
  abandoned: ['hunger', 'destroyed', 'conflict'],
  migration: ['growth', 'hunger'],
  dam: ['water', 'flood', 'storm'],
  canal: ['drought', 'hunger'],
  conflict: ['hunger', 'drought'],
}

const MEMORY_YEARS = 2

export class Chronicle {
  private list: ChronicleEntry[] = []
  private added = 0
  
  total(): number {
    return this.added
  }
  
  entries(): readonly ChronicleEntry[] {
    return this.list
  }
  
  add(entry: Omit<ChronicleEntry, 'id' | 'cause'>): void {
    const causes = entry.topic ? (CAUSES[entry.topic] ?? []) : []
    const cause = this.list.find(other => other.topic !== undefined && causes.includes(other.topic) && entry.year - other.year <= MEMORY_YEARS)
    this.added++
    this.list.unshift({ ...entry, id: this.added, cause: cause?.id })
    this.list = this.list.slice(0, 300)
  }
  
  chain(entry: ChronicleEntry): ChronicleEntry[] {
    const links: ChronicleEntry[] = []
    let current = entry
    while (links.length < 4) {
      const next = this.list.find(other => other.id === current.cause)
      if (!next) {
        break
      }
      links.push(next)
      current = next
    }
    return links
  }
  
  restore(entries: readonly ChronicleEntry[]): void {
    this.list = entries.map(entry => ({ ...entry }))
    this.added = Math.max(this.added, ...this.list.map(entry => entry.id)) + 1
  }
  
  clear(): void {
    this.list = []
  }
}
