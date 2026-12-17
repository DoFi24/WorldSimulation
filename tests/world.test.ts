import { describe, expect, it } from 'vitest'
import { CELL_FLOATS, Field } from '../src/domain/world/CellLayout'
import { generateWorld } from '../src/domain/world/generateWorld'
import { PRESETS } from '../src/domain/world/presets'
import { heightAt, raycast, type HeightMap } from '../src/domain/world/HeightMap'

const grid = { size: 64, cellMeters: 2 }
const flat: HeightMap = { size: 64, cellMeters: 2, heights: new Float32Array(64 * 64).fill(10) }

describe('generateWorld', () => {
  it('is deterministic per seed', () => {
    expect(generateWorld(grid, PRESETS[0], 7)).toEqual(generateWorld(grid, PRESETS[0], 7))
    expect(generateWorld(grid, PRESETS[0], 7)).not.toEqual(generateWorld(grid, PRESETS[0], 8))
  })
  it('produces finite non negative layers for every preset', () => {
    for (const preset of PRESETS) {
      const cells = generateWorld(grid, preset, 3)
      expect(cells.length).toBe(64 * 64 * CELL_FLOATS)
      expect(cells.every(Number.isFinite)).toBe(true)
      for (let i = 0; i < cells.length; i += CELL_FLOATS) {
        expect(cells[i + Field.rock]).toBeGreaterThanOrEqual(0)
        expect(cells[i + Field.loose]).toBeGreaterThanOrEqual(0)
        expect(cells[i + Field.water]).toBeGreaterThanOrEqual(0)
      }
    }
  })
})

describe('карты', () => {
  it('их не меньше двадцати, у каждой своё имя и id', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(20)
    expect(new Set(PRESETS.map(preset => preset.id)).size).toBe(PRESETS.length)
    expect(new Set(PRESETS.map(preset => preset.title)).size).toBe(PRESETS.length)
  })

  it('у каждой есть суша и перепад высот', () => {
    for (const preset of PRESETS) {
      const cells = generateWorld({ size: 96, cellMeters: 10 }, preset, 5)
      let land = 0
      let low = Infinity
      let high = -Infinity
      for (let i = 0; i < cells.length; i += CELL_FLOATS) {
        const top = cells[i + Field.rock] + cells[i + Field.loose]
        if (cells[i + Field.water] === 0) {
          land++
        }
        low = Math.min(low, top)
        high = Math.max(high, top)
      }
      expect(land, preset.id).toBeGreaterThan(96 * 96 * 0.25)
      expect(high - low, preset.id).toBeGreaterThan(8)
    }
  })
})

describe('HeightMap', () => {
  it('clamps lookups to the plot', () => {
    expect(heightAt(flat, -50, 900)).toBe(10)
  })
  it('hits flat ground with a vertical ray', () => {
    const hit = raycast(flat, { x: 20, y: 100, z: 30 }, { x: 0, y: -1, z: 0 })
    expect(hit?.x).toBeCloseTo(20, 0)
    expect(hit?.z).toBeCloseTo(30, 0)
  })
  it('misses when looking up or beside the plot', () => {
    expect(raycast(flat, { x: 20, y: 100, z: 30 }, { x: 0, y: 1, z: 0 })).toBeNull()
    expect(raycast(flat, { x: -500, y: 100, z: 30 }, { x: 0, y: -1, z: 0 })).toBeNull()
  })
})

describe('valley river bed', () => {
  it.each([1, 7, 11, 23])('lets water run downhill to the edge without deep traps, seed %i', seed => {
    const size = 256
    const cells = generateWorld({ size, cellMeters: 4 }, PRESETS.find(preset => preset.id === 'valley')!, seed)
    const ground = (x: number, z: number) => cells[(z * size + x) * CELL_FLOATS + Field.rock] + cells[(z * size + x) * CELL_FLOATS + Field.loose]
    const filled = new Float32Array(size * size).fill(Infinity)
    const open: [number, number][] = []
    for (let i = 0; i < size; i++) {
      for (const [x, z] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) {
        filled[z * size + x] = ground(x, z)
        open.push([x, z])
      }
    }
    while (open.length > 0) {
      const [x, z] = open.pop()!
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const nz = z + dz
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) {
          continue
        }
        const level = Math.max(ground(nx, nz), filled[z * size + x])
        if (level < filled[nz * size + nx]) {
          filled[nz * size + nx] = level
          open.push([nx, nz])
        }
      }
    }
    let trapped = 0
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        trapped += (filled[z * size + x] - ground(x, z)) * 16
      }
    }
    expect(trapped).toBeLessThan(60_000)
  }, 60_000)
})
