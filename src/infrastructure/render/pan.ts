export function isPanScroll({ metaKey, ctrlKey }: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return !metaKey && !ctrlKey
}

export function panStep(offset: { x: number; z: number }, right: number, down: number): { x: number; z: number } {
  const length = Math.hypot(offset.x, offset.z) || 1
  const forward = { x: -offset.x / length, z: -offset.z / length }
  return { x: -forward.z * right - forward.x * down, z: forward.x * right - forward.z * down }
}
