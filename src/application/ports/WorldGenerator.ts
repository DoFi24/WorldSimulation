export interface WorldGenerator {
  generate(presetId: string, seed: number): Promise<Float32Array>
}
