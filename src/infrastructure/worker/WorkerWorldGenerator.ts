import type { GridSpec } from '../../domain/world/GridSpec'
import type { WorldGenerator } from '../../application/ports/WorldGenerator'

export class WorkerWorldGenerator implements WorldGenerator {
  private readonly worker = new Worker(new URL('./worldWorker.ts', import.meta.url), { type: 'module' })
  private readonly waiting = new Map<number, (cells: Float32Array) => void>()
  private next = 0
  
  constructor(private readonly grid: GridSpec) {
    this.worker.addEventListener('message', (event: MessageEvent<{ id: number; cells: Float32Array }>) => {
      this.waiting.get(event.data.id)?.(event.data.cells)
      this.waiting.delete(event.data.id)
    })
  }
  
  generate(presetId: string, seed: number): Promise<Float32Array> {
    const id = this.next++
    return new Promise(resolve => {
      this.waiting.set(id, resolve)
      this.worker.postMessage({ id, grid: this.grid, presetId, seed })
    })
  }
}
