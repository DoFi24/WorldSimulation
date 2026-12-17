export const StampMode = {
  raise: 0,
  lower: 1,
  smooth: 2,
  level: 3,
  channel: 4,
  water: 5,
  drain: 6,
  lava: 7,
  sand: 8,
  clay: 9,
  soil: 10,
  gravel: 11,
  ash: 12,
  snow: 13,
  forest: 14,
  grass: 15,
  ignite: 16,
  spring: 17,
  vent: 18,
  plug: 19,
  rock: 20,
  crater: 21,
  fault: 22,
  uplift: 23,
  blast: 24,
  sinkhole: 25,
  cloud: 26,
  freeze: 27,
  heat: 28,
  graze: 29,
  fell: 30,
  vapor: 31,
  brine: 32,
  pollute: 33,
} as const

export type StampModeId = (typeof StampMode)[keyof typeof StampMode]

export interface Stamp {
  mode: StampModeId
  x: number
  z: number
  radius: number
  amount: number
  startHeight: number
  dirX: number
  dirZ: number
}

export const stampOf = (mode: StampModeId, x: number, z: number, radius: number, amount: number): Stamp => ({
  mode,
  x,
  z,
  radius,
  amount,
  startHeight: 0,
  dirX: 1,
  dirZ: 0,
})
