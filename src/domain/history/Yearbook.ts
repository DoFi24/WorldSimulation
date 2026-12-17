export interface YearLine {
  year: number
  people: number
  towns: number
  houses: number
}

const LONGEST = 400

export class Yearbook {
  private lines: YearLine[] = []
  
  constructor(private readonly capacity = LONGEST) {}
  
  record(line: YearLine): void {
    if (this.lines.at(-1)?.year === line.year) {
      this.lines[this.lines.length - 1] = line
    } else {
      this.lines.push(line)
    }
    this.lines = this.lines.slice(-this.capacity)
  }
  
  years(): readonly YearLine[] {
    return this.lines
  }
  
  snapshot(): YearLine[] {
    return this.lines.map(line => ({ ...line }))
  }
  
  restore(lines: readonly YearLine[]): void {
    this.lines = lines.map(line => ({ ...line }))
  }
  
  clear(): void {
    this.lines = []
  }
}
