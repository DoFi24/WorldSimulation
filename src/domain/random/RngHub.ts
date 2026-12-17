import type { Random } from '../world/noise'

export interface Stream extends Random {
  state: () => number
  restore: (value: number) => void
}

const scramble = (masterSeed: number, label: string): number => {
  let value = (masterSeed ^ 0x811c9dc5) >>> 0
  for (const letter of label) {
    value = Math.imul(value ^ letter.charCodeAt(0), 0x01000193) >>> 0
  }
  return value
}

export function createStream(seed: number): Stream {
  let state = seed >>> 0
  const next = (() => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }) as Stream
  next.state = () => state
  next.restore = value => {
    state = value >>> 0
  }
  return next
}

export class RngHub {
  private readonly streams = new Map<string, Stream>()
  
  constructor(private readonly masterSeed: number) {}
  
  fork(label: string): Stream {
    const known = this.streams.get(label)
    if (known) {
      return known
    }
    const stream = createStream(scramble(this.masterSeed, label))
    this.streams.set(label, stream)
    return stream
  }
  
  snapshot(): Record<string, number> {
    return Object.fromEntries([...this.streams].map(([label, stream]) => [label, stream.state()]))
  }
  
  restoreAll(saved: Record<string, number>): void {
    for (const [label, value] of Object.entries(saved)) {
      this.fork(label).restore(value)
    }
  }
  
  reseed(masterSeed: number): void {
    for (const [label, stream] of this.streams) {
      stream.restore(scramble(masterSeed, label))
    }
  }
}
