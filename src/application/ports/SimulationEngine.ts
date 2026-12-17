import type { Stamp } from '../../domain/sim/Stamp'
import type { StepParams } from '../../domain/sim/StepParams'

export const SUMMARY_FLOATS = 16

export interface LandSummary {
  size: number
  data: Float32Array
}

export interface Checkpoint {
  release(): void
}

export interface SimulationEngine {
  load(cells: Float32Array): void
  step(params: StepParams, stamps: Stamp[]): void
  summary(): Promise<LandSummary>
  checkpoint(): Checkpoint
  restore(checkpoint: Checkpoint): void
}
