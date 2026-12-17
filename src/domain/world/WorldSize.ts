import { DEFAULT_GRID, type GridSpec } from './GridSpec'

export const WORLD_SIZES = [
  { cells: 256, title: '0,5 км' },
  { cells: 512, title: '1 км' },
  { cells: 768, title: '1,5 км' },
  { cells: 1024, title: '2 км' },
]

const BASE_PLOT = DEFAULT_GRID.size * DEFAULT_GRID.cellMeters

export const gridOf = (cells: number): GridSpec => (WORLD_SIZES.some(size => size.cells === cells) ? { size: cells, cellMeters: DEFAULT_GRID.cellMeters } : DEFAULT_GRID)

export const areaShare = (plotMeters: number): number => (plotMeters / BASE_PLOT) ** 2
