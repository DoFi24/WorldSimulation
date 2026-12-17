export const CELL_VECTORS = 7
export const CELL_FLOATS = CELL_VECTORS * 4

export const Field = {
  rock: 0,
  loose: 1,
  snow: 2,
  ice: 3,
  water: 4,
  lava: 5,
  sediment: 6,
  lavaHeat: 7,
  temperature: 8,
  moisture: 9,
  fire: 10,
  source: 11,
  grass: 12,
  trees: 13,
  treeKind: 14,
  fertility: 15,
  sand: 16,
  clay: 17,
  soil: 18,
  ash: 19,
  flux: 20,
  salt: 24,
  litter: 25,
  groundwater: 26,
} as const
