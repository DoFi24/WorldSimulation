import { regionsOf, settleRegion, woodedness, type Region } from './regions'
import { CELL_FLOATS, Field } from './CellLayout'
import { DEFAULT_GRID, type GridSpec } from './GridSpec'
import { sinkDepths } from './drainage'
import { noise2 } from './noise'
import type { Preset } from './presets'

export function generateWorld(grid: GridSpec, preset: Preset, seed: number): Float32Array {
  const { size, cellMeters } = grid
  const cells = new Float32Array(size * size * CELL_FLOATS)
  const columns = new Array(size * size)
  const regions: Region[] = []
  const extent = (size * cellMeters) / (DEFAULT_GRID.size * DEFAULT_GRID.cellMeters)
  const regionAt = preset.zones ? regionsOf(seed, extent) : null
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1)
      const v = z / (size - 1)
      const column = preset.column(u, v, seed, extent)
      const region = regionAt?.(u, v) ?? null
      columns[z * size + x] = region ? settleRegion(column, region, u, v, seed, extent) : column
      if (region) {
        regions[z * size + x] = region
      }
    }
  }
  if (preset.drains) {
    const depths = sinkDepths(Float32Array.from(columns, column => column.height), size)
    columns.forEach((column, i) => {
      if (!column.pond && depths[i] > 0) {
        columns[i] = { ...column, height: column.height + depths[i], loose: column.loose + depths[i] }
      }
    })
  }
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const column = columns[z * size + x]
      const right = columns[z * size + Math.min(size - 1, x + 1)].height
      const down = columns[Math.min(size - 1, z + 1) * size + x].height
      const slope = Math.hypot(right - column.height, down - column.height) / cellMeters
      const flatness = Math.min(1, Math.max(0, 1.25 - slope))
      const loose = Math.max(0, column.loose * flatness)
      const water = Math.max(0, preset.climate.seaLevel - column.height, column.pond ?? 0, column.marsh ?? 0)
      const patch = noise2(x / 22, z / 22, seed + 41)
      const alive = water > 0 || column.snow > 0.5 ? 0 : column.vegetation * flatness
      const i = (z * size + x) * CELL_FLOATS
      cells[i + Field.rock] = Math.max(0, column.height - loose)
      cells[i + Field.loose] = loose
      cells[i + Field.snow] = column.snow * flatness
      cells[i + Field.water] = water
      cells[i + Field.temperature] = preset.climate.baseTemperature - (column.height - 30) * 0.09
      cells[i + Field.moisture] = water > 0 ? 1 : column.moisture
      cells[i + Field.grass] = alive
      const region = regions[z * size + x]
      const sparse = 0.52 - (region ? woodedness(region) * 0.24 : 0) - (column.woods ?? 0)
      cells[i + Field.trees] = patch > sparse && loose > 1 ? Math.min(1, alive * (patch - sparse) * 5) : 0
      const cold = cells[i + Field.temperature] < 9
      const arid = column.moisture < 0.3 || column.sand > 0.7
      cells[i + Field.treeKind] = cold ? 0 : arid ? 2 : 1
      cells[i + Field.fertility] = Math.min(1, column.soil + column.ash * 0.8)
      cells[i + Field.sand] = column.sand
      cells[i + Field.clay] = column.clay
      cells[i + Field.soil] = column.soil
      cells[i + Field.ash] = column.ash
      cells[i + Field.salt] = water > 0 && preset.climate.seaLevel > 0 ? 1 : 0
      cells[i + Field.litter] = alive * 0.2
      cells[i + Field.groundwater] = (0.3 + loose * 0.35) * column.moisture * flatness
    }
  }
  for (const spring of preset.springs) {
    const cx = Math.round(spring.u * (size - 1))
    const cz = Math.round(spring.v * (size - 1))
    for (let z = cz - 2; z <= cz + 2; z++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (x >= 0 && z >= 0 && x < size && z < size) {
          const at = (z * size + x) * CELL_FLOATS
          cells[at + Field.source] = spring.strength
          cells[at + Field.groundwater] = 0.3 + cells[at + Field.loose] * 0.35
        }
      }
    }
  }
  return cells
}
