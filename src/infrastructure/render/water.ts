import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { CellData, Node, ViewUniforms } from './shared'
import { cellSpot, tiledSurface, type TiledSurface } from './tiledSurface'

const { abs, cameraPosition, cos, Fn, If, step, clamp, float, fract, int, length, max, min, mix, mx_noise_float, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, transformNormalToView, varying, vec2, vec3, vec4 } = tsl

const CYCLE = 2.6
const MOST_CURRENT = 6
const SWELL = 0.14
const MIRROR_FADE_FROM = 0.5
const MIRROR_FADE_TO = 1.1
const MIRROR_DEPTH = 0.1
const MIRROR_ICE = 0.9

export function createWater(cells: CellData, view: ViewUniforms): TiledSurface {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.12, metalness: 0.05, transparent: true })
  const { at, index } = cellSpot(cells)
  const depth = cells.fluid(index).x
  const base = cells.surface(index)
  const level = (dx: number, dz: number): Node => {
    const other = cells.indexAt(at.x.add(dx), at.y.add(dz))
    const water = cells.fluid(other).x
    return water.greaterThan(0.01).select(cells.surface(other).add(water), base.add(depth))
  }
  const around = max(max(level(-1, 0), level(1, 0)), max(level(0, -1), level(0, 1)))
  const lowest = min(min(level(-1, 0), level(1, 0)), min(level(0, -1), level(0, 1)))
  const deep = (dx: number, dz: number): Node => cells.fluid(cells.indexAt(at.x.add(dx), at.y.add(dz))).x
  const shoreSlope = varying(length(vec2(deep(1, 0).sub(deep(-1, 0)), deep(0, 1).sub(deep(0, -1)))).mul(0.5))
  const wetNeighbor = around.greaterThan(base.add(depth).add(0.001))
  const dryHeight = wetNeighbor.select(base.sub(0.15), base.sub(0.6))
  const open = smoothstep(1, 4, depth).mul(float(1).sub(smoothstep(-1, -4, cells.climate(index).x)))
  const crest = (x: Node, z: Node): Node => sin(x.mul(0.13).add(view.time.mul(0.8))).mul(0.55).add(sin(z.mul(0.19).add(x.mul(0.07)).sub(view.time.mul(0.65))).mul(0.45))
  material.positionNode = vec3(positionGeometry.x, depth.greaterThan(0.02).select(base.add(depth).add(crest(positionGeometry.x, positionGeometry.z).mul(open).mul(SWELL)), dryHeight), positionGeometry.z)
  
  const slope = varying(vec2(level(-1, 0).sub(level(1, 0)), level(0, -1).sub(level(0, 1))))
  const vDepth = varying(depth)
  const drop = varying(max(base.add(depth).sub(lowest), 0).mul(depth.greaterThan(0.02).select(float(1), float(0))))
  const sediment = varying(cells.fluid(index).z)
  const chemistry = varying(cells.chem(index))
  const soil = varying(cells.life(index).w)
  const heat = varying(cells.climate(index).x)
  const speed = varying(length(vec2(cells.flux(index).y.sub(cells.flux(index).x), cells.flux(index).w.sub(cells.flux(index).z))).div(max(depth, 0.15).mul(cells.cellMeters)))
  
  const world = positionWorld
  const drift = varying(vec2(cells.flux(index).y.sub(cells.flux(index).x), cells.flux(index).w.sub(cells.flux(index).z)).div(max(depth, 0.15).mul(cells.cellMeters)))
  const current = drift.mul(min(float(1), float(MOST_CURRENT).div(max(speed, 0.001))))
  const phaseA = fract(view.time.div(CYCLE))
  const phaseB = fract(view.time.div(CYCLE).add(0.5))
  const handover = abs(phaseA.mul(2).sub(1))
  const carried = (scale: number, offset: number, rate: number): Node => {
    const sample = (phase: Node): Node => mx_noise_float(vec3(world.xz.sub(current.mul(phase.mul(CYCLE))).mul(scale).add(offset), view.time.mul(rate)))
    return mix(sample(phaseA), sample(phaseB), handover)
  }
  const rough = float(1).add(smoothstep(0.05, 0.4, drop).mul(4))
  const ripple = (offset: number) => carried(0.22, offset, 0.9).mul(0.35).add(carried(0.7, offset, 1.7).mul(0.15)).mul(rough)
  const swell = smoothstep(1, 4, vDepth).mul(float(1).sub(smoothstep(-1, -4, heat))).mul(SWELL)
  const tilt = (x: Node, z: Node): Node[] => {
    const a = x.mul(0.13).add(view.time.mul(0.8))
    const b = z.mul(0.19).add(x.mul(0.07)).sub(view.time.mul(0.65))
    return [cos(a).mul(0.55 * 0.13).add(cos(b).mul(0.45 * 0.07)), cos(b).mul(0.45 * 0.19)]
  }
  const [tiltX, tiltZ] = tilt(world.x, world.z)
  const normal = normalize(vec3(slope.x.add(ripple(0)).sub(tiltX.mul(swell).mul(cells.cellMeters * 2)), float(cells.cellMeters * 2), slope.y.add(ripple(41)).sub(tiltZ.mul(swell).mul(cells.cellMeters * 2))))
  const cover = smoothstep(-1, -4, heat)
  const floes = carried(0.09, 5, 0.05).mul(0.5).add(0.5)
  const threshold = mix(float(1.1), float(-0.1), cover)
  const ice = cover.mul(smoothstep(0.05, 0.2, vDepth)).mul(smoothstep(threshold.sub(0.04), threshold.add(0.04), floes))
  const crack = float(1).sub(smoothstep(0.0, 0.05, abs(mx_noise_float(vec3(world.xz.mul(0.21), 3)))))
  const crackFine = float(1).sub(smoothstep(0.0, 0.035, abs(mx_noise_float(vec3(world.xz.mul(0.63), 9)))))
  material.normalNode = transformNormalToView(mix(normal, vec3(0, 1, 0), ice.mul(0.9))).normalize()
  
  const shallow = mix(vec3(0.3, 0.52, 0.42), vec3(0.08, 0.36, 0.36), smoothstep(0.05, 0.9, vDepth))
  const macro = mx_noise_float(vec3(world.xz.mul(0.018), view.time.mul(0.04))).mul(0.5).add(0.5)
  const clear = mix(shallow, vec3(0.008, 0.07, 0.14), smoothstep(0.2, 7, vDepth)).mul(macro.mul(0.35).add(0.82))
  const muddy = mix(clear, vec3(0.24, 0.15, 0.07), clamp(sediment.div(max(vDepth, 0.05)).mul(3), 0, 0.85))
  const foamNoise = smoothstep(0.35, 0.75, carried(0.45, 0, 2).mul(0.5).add(0.5))
  const white = smoothstep(0.1, 0.45, drop).mul(smoothstep(1.5, 3.5, speed)).mul(float(1).sub(smoothstep(0.1, 0.4, chemistry.x)))
  const churn = smoothstep(0.3, 0.7, carried(1.1, 23, 3.2).mul(0.5).add(0.5))
  const foam = max(smoothstep(5, 11, speed).mul(foamNoise).mul(0.75), white.mul(mix(float(0.7), float(1), churn)))
  const seaward = smoothstep(0.3, 0.8, chemistry.x).mul(0.7).add(0.3)
  const wash = smoothstep(0.1, 0.8, vDepth).mul(float(1).sub(smoothstep(1.1, 2.2, vDepth)))
  const breaker = pow(sin(vDepth.mul(4.5).add(view.time.mul(1.3)).add(macro.mul(3))).mul(0.5).add(0.5), float(10)).mul(wash).mul(smoothstep(0.04, 0.16, shoreSlope)).mul(seaward).mul(smoothstep(0.35, 0.65, carried(0.5, 61, 0.7).mul(0.5).add(0.5)))
  const still = float(1).sub(smoothstep(0.05, 0.8, speed))
  const bloom = still.mul(smoothstep(17, 26, heat)).mul(clamp(soil.add(chemistry.w).sub(0.35), 0, 1))
  const algae = mix(muddy, vec3(0.12, 0.26, 0.05), clamp(bloom.mul(1.4), 0, 0.85))
  const dirty = mix(algae, vec3(0.1, 0.085, 0.07), clamp(chemistry.w.mul(1.5), 0, 0.85))
  const lap = smoothstep(0.3, 0.75, mx_noise_float(vec3(world.xz.mul(0.55), view.time.mul(0.5))).mul(0.5).add(0.5).add(sin(view.time.mul(1.3).add(world.x.mul(0.21)).add(world.z.mul(0.17))).mul(0.12)))
  const warp = vec2(mx_noise_float(vec3(world.xz.mul(0.35), view.time.mul(0.15))), mx_noise_float(vec3(world.xz.mul(0.35).add(17), view.time.mul(0.15).negate()))).mul(2.2)
  const fleck = smoothstep(0.66, 0.84, mx_noise_float(vec3(world.xz.add(warp).mul(0.8), view.time.mul(0.35))).mul(0.5).add(0.5))
  const caps = fleck.mul(smoothstep(0.55, 0.85, macro)).mul(swell.div(SWELL)).mul(0.6)
  const rim = smoothstep(0.015, 0.04, vDepth).mul(float(1).sub(smoothstep(0.07, 0.2, vDepth))).mul(lap)
  const surf = smoothstep(0.35, 0.05, vDepth).mul(smoothstep(0.02, 0.08, vDepth)).mul(smoothstep(0.45, 0.8, mx_noise_float(vec3(world.xz.mul(0.35), view.time.mul(0.8))).mul(0.5).add(0.5))).mul(float(1).sub(smoothstep(0.3, 0.8, chemistry.x).mul(0.85)))
  const toEye = normalize(cameraPosition.sub(world))
  const ray = vec3(toEye.x.negate(), max(toEye.y, 0.02), toEye.z.negate())
  const distance = length(cameraPosition.sub(world))
  const near = float(1).sub(smoothstep(cells.plot * MIRROR_FADE_FROM, cells.plot * MIRROR_FADE_TO, distance))
  const wanted = near.greaterThan(0).and(vDepth.greaterThan(MIRROR_DEPTH)).and(ice.lessThan(MIRROR_ICE))
  const reflection = Fn(() => {
    const found = float(0).toVar()
    const mirrored = vec3(0).toVar()
    If(wanted, () => {
      for (const reach of [6, 11, 18, 28, 42, 62, 90, 130]) {
        const probe = world.add(ray.mul(reach))
        const column = int(probe.x.add(cells.plot / 2).div(cells.cellMeters))
        const row = int(probe.z.add(cells.plot / 2).div(cells.cellMeters))
        const there = cells.indexAt(column, row)
        const ground = cells.ground(there)
        const flora = cells.life(there)
        const bank = ground.x.add(ground.y).add(ground.z).add(ground.w).add(flora.y.mul(5))
        const hit = step(probe.y, bank).mul(step(0.05, probe.y.sub(world.y))).mul(float(1).sub(found))
        const tint = mix(mix(vec3(0.16, 0.12, 0.08), vec3(0.07, 0.14, 0.04), smoothstep(0.05, 0.4, max(flora.x, flora.y))), vec3(0.6, 0.66, 0.72), smoothstep(0.05, 0.4, ground.z))
        mirrored.addAssign(tint.mul(hit))
        found.addAssign(hit)
      }
    })
    return vec4(mirrored, found)
  })()
  const mirrored: Node = reflection.xyz
  const found: Node = reflection.w.mul(near)
  const glance = float(1).sub(clamp(toEye.y, 0, 1).mul(0.6))
  const calm = found.mul(glance).mul(smoothstep(0.1, 0.6, vDepth))
  const liquid = mix(mix(dirty, mirrored.mul(view.daylight.mul(0.8).add(0.2)), calm), vec3(0.9, 0.95, 0.97), clamp(foam.add(surf.mul(0.55)).add(rim.mul(0.5)).add(caps.mul(0.32)).add(breaker.mul(0.55).mul(float(1).sub(ice))), 0, 1))
  const frozen = mix(vec3(0.72, 0.82, 0.88).mul(mx_noise_float(world.xz.mul(0.13)).mul(0.12).add(1)), vec3(0.34, 0.5, 0.6), clamp(crack.mul(0.55).add(crackFine.mul(0.35)), 0, 1).mul(smoothstep(0.35, 0.9, cover)))
  material.colorNode = mix(liquid, frozen, ice)
  material.roughnessNode = mix(mix(float(0.12), float(0.85), calm), float(0.45), ice)
  material.opacityNode = smoothstep(0.02, 0.14, vDepth).mul(mix(mix(mix(float(0.4), float(0.94), smoothstep(0.1, 3.5, vDepth)), float(0.95), calm), float(0.97), ice))
  const sparkle = smoothstep(0.88, 0.98, mx_noise_float(vec3(world.xz.mul(1.9), view.time.mul(1.3))).mul(0.5).add(0.5)).mul(smoothstep(0.4, 1.5, vDepth)).mul(float(1).sub(ice)).mul(view.daylight)
  material.emissiveNode = vec3(1, 0.96, 0.85).mul(sparkle).mul(0.35)
  material.maskNode = world.z.lessThan(view.slice).and(vDepth.greaterThan(0.02))
  
  return tiledSurface(cells, material, 0, mesh => (mesh.receiveShadow = true))
}
