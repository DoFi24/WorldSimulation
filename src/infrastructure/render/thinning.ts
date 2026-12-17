export function thinningRadius(enabled: boolean, reach: number): number {
  return enabled && reach < 200 ? Math.max(14, reach * 0.3) : 0
}
