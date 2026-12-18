import * as THREE from 'three/webgpu'

export type ShadowTier = 'detailed' | 'broad' | 'distant'

export const DETAIL_PIXEL = 0.9
export const BROAD_PIXEL = 1.3
const HYSTERESIS = 0.2
const STRIDE: Record<ShadowTier, number> = { detailed: 1, broad: 2, distant: 4 }

export const metersPerPixel = (distance: number, fovDegrees: number, heightPixels: number): number => (2 * distance * Math.tan((fovDegrees * Math.PI) / 360)) / Math.max(1, heightPixels)

const TIERS: ShadowTier[] = ['detailed', 'broad', 'distant']

export function shadowTier(pixel: number, current: ShadowTier): ShadowTier {
  const rank = TIERS.indexOf(current)
  const beyond = (boundary: number, index: number) => (rank > index ? pixel >= boundary * (1 - HYSTERESIS) : pixel > boundary * (1 + HYSTERESIS))
  return TIERS[(beyond(DETAIL_PIXEL, 0) ? 1 : 0) + (beyond(BROAD_PIXEL, 1) ? 1 : 0)]
}

export const shadowStride = (tier: ShadowTier): number => STRIDE[tier]

export function castFrom(roots: readonly THREE.Object3D[], enabled: boolean): void {
  for (const root of roots) {
    root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) {
        return
      }
      mesh.userData.casts ??= mesh.castShadow
      mesh.castShadow = enabled && mesh.userData.casts === true
    })
  }
}
