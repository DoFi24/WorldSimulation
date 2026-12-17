const ALWAYS = 0.004
const AGEING = 0.00023
const STEEPNESS = 0.09
const INFANT = 0.3
const OUTGROWN = 2.5

export const hazard = (age: number): number => ALWAYS + AGEING * Math.exp(STEEPNESS * age) + INFANT * Math.exp(-OUTGROWN * age)
