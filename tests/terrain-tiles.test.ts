import { describe, expect, it } from 'vitest'
import { strideFor, tilesOf, tileVertices } from '../src/infrastructure/render/terrainTiles'

describe('terrain tiles', () => {
  it('cover every strip of ground exactly once, meeting at the edges', () => {
    const tiles = tilesOf(1024)
    const area = tiles.reduce((sum, tile) => sum + (tile.x1 - tile.x0) * (tile.z1 - tile.z0), 0)
    expect(area).toBe(1023 * 1023)
    expect(tiles.every(tile => tile.x1 - tile.x0 <= 128 && tile.x1 > tile.x0)).toBe(true)
  })

  it('are drawn coarser the farther they are', () => {
    expect([strideFor(100), strideFor(1000), strideFor(2600)]).toEqual([1, 2, 4])
  })

  it('keep their outer edge at any coarseness', () => {
    const tile = tilesOf(512).at(-1)!
    for (const stride of [1, 2, 4]) {
      const { columns, rows } = tileVertices(tile, stride)
      expect([columns[0], columns.at(-1), rows[0], rows.at(-1)]).toEqual([tile.x0, tile.x1, tile.z0, tile.z1])
    }
  })
})
