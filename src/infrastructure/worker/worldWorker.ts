import { generateWorld } from '../../domain/world/generateWorld'
import type { GridSpec } from '../../domain/world/GridSpec'
import { presetById } from '../../domain/world/presets'

addEventListener('message', (event: MessageEvent<{ id: number; grid: GridSpec; presetId: string; seed: number }>) => {
  const { id, grid, presetId, seed } = event.data
  const cells = generateWorld(grid, presetById(presetId), seed)
  postMessage({ id, cells }, { transfer: [cells.buffer] })
})
