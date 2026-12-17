export interface Quality {
  pixels: number
  shadowEvery: number
  maxSubsteps: number
}

const LEVELS: Quality[] = [
  { pixels: 4_200_000, shadowEvery: 3, maxSubsteps: 12 },
  { pixels: 3_000_000, shadowEvery: 4, maxSubsteps: 10 },
  { pixels: 2_200_000, shadowEvery: 6, maxSubsteps: 8 },
  { pixels: 1_500_000, shadowEvery: 10, maxSubsteps: 6 },
]

export class QualityGovernor {
  private level = 1
  private total = 0
  private frames = 0
  private calm = 0
  
  current(): Quality {
    return LEVELS[this.level]
  }
  
  observe(seconds: number): boolean {
    this.total += Math.min(seconds, 0.1)
    this.frames++
    if (this.total < 2) {
      return false
    }
    const average = this.total / this.frames
    this.total = 0
    this.frames = 0
    const before = this.level
    if (average > 1 / 48) {
      this.level = Math.min(LEVELS.length - 1, this.level + 1)
      this.calm = 0
    } else if (average < 1 / 57) {
      this.calm++
      if (this.calm >= 4) {
        this.level = Math.max(0, this.level - 1)
        this.calm = 0
      }
    } else {
      this.calm = 0
    }
    return before !== this.level
  }
}
