import { describe, expect, it } from 'vitest'
import { Civilization } from '../src/domain/civilization/Civilization'
import { Ecosystem } from '../src/domain/life/Ecosystem'
import { SPECIES } from '../src/domain/life/species'
import { CELL_FLOATS } from '../src/domain/world/CellLayout'
import { areaShare, gridOf, WORLD_SIZES } from '../src/domain/world/WorldSize'
import { createRandom } from '../src/domain/world/noise'
import { generateWorld } from '../src/domain/world/generateWorld'
import { PRESETS } from '../src/domain/world/presets'

describe('the size of a world', () => {
  it('offers several sides of the plot with the same detail', () => {
    expect(WORLD_SIZES.map(size => gridOf(size.cells).size * gridOf(size.cells).cellMeters)).toEqual([512, 1024, 1536, 2048])
    expect(gridOf(123).size).toBe(512)
  })

  it('fills a wider land with more hills instead of stretching the same ones', () => {
    const preset = PRESETS.find(candidate => candidate.id === 'glacier')!
    const climbs = (cells: number) => {
      const grid = gridOf(cells)
      const ground = generateWorld(grid, preset, 4)
      const height = (i: number) => ground[i * CELL_FLOATS] + ground[i * CELL_FLOATS + 1]
      let total = 0
      for (let i = 0; i < cells * cells - 1; i++) {
        total += i % cells === cells - 1 ? 0 : Math.abs(height(i + 1) - height(i))
      }
      return total / (cells * (cells - 1))
    }
    expect(climbs(1024)).toBeGreaterThan(climbs(512) * 0.85)
  })

  it('gives a wider land room for more beasts and villages', () => {
    expect(areaShare(2048)).toBe(4)
    const beasts = (plot: number) => {
      const nature = new Ecosystem(createRandom(1))
      nature.expanse(plot)
      for (let i = 0; i < 1000; i++) {
        nature.introduce('sheep', 100, 100, { x: 100, z: 100 })
      }
      return nature.count('sheep')
    }
    expect(beasts(1024)).toBe(SPECIES.sheep.limit)
    expect(beasts(2048)).toBe(SPECIES.sheep.limit * 4)
    const villages = (plot: number) => {
      const people = new Civilization(createRandom(1))
      people.expanse(plot)
      return people.capacity()
    }
    expect([villages(512), villages(1024), villages(2048)]).toEqual([3, 9, 36])
  })
})
