import { describe, expect, it } from 'vitest'
import { CELL_FLOATS, Field } from '../src/domain/world/CellLayout'
import { generateWorld } from '../src/domain/world/generateWorld'
import { presetById } from '../src/domain/world/presets'
import { gridOf } from '../src/domain/world/WorldSize'

describe('the lie of the land', () => {
  it('has forests, steppes and swamps side by side', () => {
    for (const seed of [1, 7, 21]) {
      const cells = generateWorld(gridOf(512), presetById('valley'), seed)
      let steppe = 0
      let forest = 0
      let swamp = 0
      for (let i = 0; i < cells.length; i += CELL_FLOATS) {
        steppe += cells[i + Field.sand] > 0.4 && cells[i + Field.trees] === 0 ? 1 : 0
        forest += cells[i + Field.trees] > 0.3 ? 1 : 0
        swamp += cells[i + Field.clay] > 0.45 && cells[i + Field.moisture] > 0.85 ? 1 : 0
      }
      const total = cells.length / CELL_FLOATS
      expect(steppe / total).toBeGreaterThan(0.05)
      expect(forest / total).toBeGreaterThan(0.05)
      expect(swamp / total).toBeGreaterThan(0.02)
    }
  }, 120_000)
})
