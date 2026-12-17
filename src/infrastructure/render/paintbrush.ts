export interface Spot {
  x: number
  z: number
}

export function dab(buffer: Uint8Array, size: number, { x, z }: Spot, radius: number, strength: number): void {
  for (let row = Math.max(0, Math.floor(z - radius)); row <= Math.min(size - 1, Math.ceil(z + radius)); row++) {
    for (let column = Math.max(0, Math.floor(x - radius)); column <= Math.min(size - 1, Math.ceil(x + radius)); column++) {
      const fade = Math.min(1, Math.max(0, 2 - (2 * Math.hypot(column - x, row - z)) / radius))
      const at = row * size + column
      buffer[at] = Math.max(buffer[at], Math.round(strength * fade))
    }
  }
}

export function stroke(buffer: Uint8Array, size: number, from: Spot, to: Spot, radius: number, strength: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)))
  for (let i = 0; i <= steps; i++) {
    dab(buffer, size, { x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps }, radius, strength)
  }
}
