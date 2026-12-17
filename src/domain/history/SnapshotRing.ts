export class SnapshotRing<T> {
  private entries: T[] = []
  
  constructor(
    private readonly capacity: number,
    private readonly discard: (entry: T) => void = () => {},
  ) {}
  
  push(entry: T): void {
    this.entries.push(entry)
    if (this.entries.length > this.capacity) {
      this.discard(this.entries.shift()!)
    }
  }
  
  items(): readonly T[] {
    return this.entries
  }
  
  rewind(index: number): T | undefined {
    const entry = this.entries[index]
    if (entry !== undefined) {
      this.entries.slice(index + 1).forEach(this.discard)
      this.entries = this.entries.slice(0, index + 1)
    }
    return entry
  }
  
  pop(): T | undefined {
    return this.entries.pop()
  }
  
  clear(): void {
    this.entries.forEach(this.discard)
    this.entries = []
  }
}
