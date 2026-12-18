import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { AirData } from './air'
import type { CellData, Node, PaintMap, ViewUniforms } from './shared'
import type { RealmMaps } from './realm'
import type { TextureName } from './textures'
import { cellSpot, tiledSurface, type TiledSurface } from './tiledSurface'

const { abs, clamp, float, max, mix, mx_noise_float, normalize, positionGeometry, positionWorld, sin, smoothstep, texture, transformNormalToView, varying, vec2, vec3 } = tsl

const SKIRT = 3

function ramp(value: Node, colors: Node[]): Node {
  const scaled = clamp(value, 0, 1).mul(colors.length - 1)
  return colors.slice(1).reduce((result, color, i) => mix(result, color, clamp(scaled.sub(i), 0, 1)), colors[0])
}

export function createTerrain(cells: CellData, air: AirData, maps: Record<TextureName, THREE.Texture>, view: ViewUniforms, paint: PaintMap, realm: RealmMaps): TiledSurface {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 })
  const { at, index } = cellSpot(cells)
  const neighbor = (dx: number, dz: number) => cells.surface(cells.indexAt(at.x.add(dx), at.y.add(dz)))
  const height = cells.surface(index)
  
  material.positionNode = vec3(positionGeometry.x, height.sub(positionGeometry.y), positionGeometry.z)
  const normal = varying(normalize(vec3(neighbor(-1, 0).sub(neighbor(1, 0)), float(cells.cellMeters * 2), neighbor(0, -1).sub(neighbor(0, 1)))))
  material.normalNode = transformNormalToView(normal).normalize()
  
  const ground = varying(cells.ground(index))
  const fluid = varying(cells.fluid(index))
  const climate = varying(cells.climate(index))
  const life = varying(cells.life(index))
  const comp = varying(cells.comp(index))
  
  const world = positionWorld
  const flat = world.xz.div(19)
  const sample = (name: TextureName, uv: Node) => texture(maps[name], uv).rgb
  const up = clamp(abs(normal.y), 0, 1)
  const side = mix(sample('rock', world.zy.div(26)), sample('rock', world.xy.div(26)), smoothstep(0.3, 0.7, abs(normal.z).div(abs(normal.x).add(abs(normal.z)).add(0.001))))
  const rock = mix(side, sample('rock', flat), smoothstep(0.55, 0.9, up))
  const strata = sin(world.y.mul(0.42).add(mx_noise_float(world.xz.mul(0.02)).mul(3))).mul(0.12).add(0.98)
  
  const gravelAmount = max(float(1).sub(comp.x).sub(comp.y).sub(comp.z).sub(comp.w), 0)
  const soil = sample('soil', flat)
  const gravel = sample('gravel', flat)
  const loose = sample('sand', flat).mul(vec3(1.35, 1.15, 0.85)).mul(comp.x)
    .add(soil.mul(vec3(1.5, 0.78, 0.55)).mul(comp.y))
    .add(soil.mul(0.8).mul(comp.z))
    .add(vec3(gravel.r.mul(0.28)).mul(comp.w))
    .add(gravel.mul(gravelAmount))
  
  const steep = smoothstep(0.72, 0.52, up)
  const cover = smoothstep(0.05, 0.6, ground.y).mul(float(1).sub(steep.mul(smoothstep(2.5, 0.5, ground.y))))
  const patches = mx_noise_float(world.xz.mul(0.055)).mul(0.5).add(0.5)
  let color: Node = mix(rock.mul(strata), loose, cover)
  color = color.mul(float(1).sub(climate.y.mul(0.28)))
  
  const green = sample('grass', flat.mul(1.7))
  const lush = mix(vec3(1.15, 1.15, 0.55), vec3(0.55, 1.05, 0.5), smoothstep(0.1, 0.55, climate.y))
  color = mix(color, green.mul(lush).mul(patches.mul(0.4).add(0.8)), smoothstep(0.03, 0.55, life.x).mul(float(1).sub(steep.mul(0.7))))
  const grassed = smoothstep(0.03, 0.55, life.x).mul(float(1).sub(steep.mul(0.7)))
  color = mix(color, color.mul(vec3(1.3, 1, 0.62)), grassed.mul(view.autumn).mul(0.4))
  color = mix(color, color.mul(vec3(1.4, 1.02, 0.6)).add(vec3(0.05, 0.03, 0)), grassed.mul(view.winter).mul(0.8))
  color = mix(color, color.mul(0.55), smoothstep(0.05, 0.8, life.y).mul(0.6))
  const speckle = (scale: number, shift: number) => smoothstep(0.6, 0.72, mx_noise_float(world.xz.mul(scale).add(shift)))
  const meadowed = smoothstep(0.35, 0.7, life.x).mul(float(1).sub(steep))
  color = mix(color, vec3(0.95, 0.92, 0.45), speckle(0.9, 11).mul(meadowed).mul(view.spring).mul(0.65))
  color = mix(color, vec3(0.92, 0.55, 0.72), speckle(0.75, 57).mul(meadowed).mul(view.spring).mul(0.55))
  color = mix(color, vec3(0.72, 0.62, 0.2), smoothstep(0.25, 0.75, mx_noise_float(world.xz.mul(0.09).add(29))).mul(meadowed).mul(float(1).sub(view.spring)).mul(float(1).sub(view.winter)).mul(0.3))
  color = mix(color, vec3(0.6, 0.27, 0.04), speckle(0.55, 83).mul(smoothstep(0.05, 0.4, life.y)).mul(view.autumn).mul(0.9))
  
  const trodden = texture(paint.texture, world.xz.div(cells.plot).add(0.5)).r
  const grain = mx_noise_float(world.xz.mul(0.45)).mul(0.5).add(0.5)
  const dirt = sample('soil', flat.mul(2.2)).mul(vec3(1.9, 1.35, 0.9)).mul(grain.mul(0.3).add(0.85))
  color = mix(color, dirt, smoothstep(0.08, 0.75, trodden.add(grain.mul(0.18).sub(0.09))).mul(smoothstep(0.02, 0.15, trodden)).mul(float(1).sub(smoothstep(0.02, 0.1, fluid.x))))
  const realmUv = world.xz.div(cells.plot).add(0.5)
  const holdings = texture(realm.tint, realmUv)
  const traces = texture(realm.marks, realmUv)
  const spare = texture(realm.extra, realmUv)
  const scarred = texture(realm.scars, realmUv)
  const far = view.overview
  const wet = smoothstep(0.02, 0.1, fluid.x)
  const realms = view.layer.greaterThan(5.5).select(float(1), float(0))
  const stripes = smoothstep(0.35, 0.65, sin(world.x.mul(0.8).add(world.z.mul(0.35)).add(mx_noise_float(world.xz.mul(0.03)).mul(6))).mul(0.5).add(0.5))
  color = mix(color, color.mul(vec3(1.18, 1.08, 0.7)).add(vec3(0.05, 0.04, 0)), spare.b.mul(float(1).sub(wet)).mul(0.5))
  color = mix(color, mix(vec3(0.62, 0.52, 0.28), vec3(0.78, 0.7, 0.34), stripes), traces.b.mul(far.mul(0.5).add(0.06)).mul(float(1).sub(wet)))
  color = mix(color, color.mul(vec3(0.62, 0.74, 0.55)), spare.g.mul(0.4).mul(float(1).sub(wet)))
  color = mix(color, holdings.rgb, holdings.a.mul(realms.mul(0.45)).mul(float(1).sub(wet.mul(0.6))))
  const patchy = mx_noise_float(world.xz.mul(0.18)).mul(0.5).add(0.5)
  const burn = smoothstep(0.25, 0.7, scarred.r.add(patchy.mul(0.25).sub(0.12))).mul(float(1).sub(wet))
  color = mix(color, vec3(0.07, 0.06, 0.05).add(patchy.mul(0.05)), burn.mul(0.85))
  const grey = smoothstep(0.2, 0.7, scarred.g.add(patchy.mul(0.2).sub(0.1))).mul(float(1).sub(wet))
  color = mix(color, vec3(color.r.add(color.g).add(color.b).mul(0.333)).mul(vec3(0.9, 0.95, 0.85)), grey.mul(0.7))
  const bare = smoothstep(0.2, 0.7, scarred.b.add(patchy.mul(0.25).sub(0.12))).mul(float(1).sub(wet))
  color = mix(color, vec3(0.5, 0.38, 0.22).mul(patchy.mul(0.3).add(0.8)), bare.mul(0.6))
  const paved = smoothstep(0.7, 0.9, traces.r)
  color = mix(color, mix(vec3(0.7, 0.55, 0.34), vec3(0.88, 0.86, 0.8), paved), smoothstep(0.12, 0.55, traces.r).mul(far.mul(0.75)).mul(float(1).sub(wet)))
  color = mix(color, holdings.rgb.mul(1.2).add(0.08), traces.a.mul(realms.mul(0.85)))
  color = mix(color, vec3(0.8, 0.08, 0.04), smoothstep(0.2, 0.9, traces.g).mul(far.mul(0.3).add(0.2)))
  color = mix(color, color.mul(vec3(1.45, 0.9, 0.45)), far.mul(view.autumn).mul(0.35))
  color = mix(color, color.mul(0.5).add(vec3(0.5, 0.52, 0.58)), far.mul(view.winter).mul(0.22))
  color = mix(color, color.mul(vec3(0.78, 1.12, 0.74)), far.mul(view.spring).mul(0.3))
  const heat = spare.a.mul(view.layer.greaterThan(0.5).select(float(1), float(0)))
  const layerTone = view.layer.lessThan(1.5).select(vec3(0.2, 0.85, 0.95), view.layer.lessThan(2.5).select(vec3(1, 0.62, 0.1), view.layer.lessThan(3.5).select(vec3(0.5, 0.95, 0.2), view.layer.lessThan(4.5).select(vec3(1, 0.15, 0.1), vec3(0.3, 0.6, 1)))))
  color = mix(color, layerTone, smoothstep(0.05, 0.9, heat).mul(0.8))
  color = mix(color, vec3(0.55, 0.72, 0.85), smoothstep(0.02, 0.35, ground.w))
  color = mix(color, sample('snow', flat).mul(1.15), smoothstep(0.006, 0.16, ground.z))
  color = mix(color, color.mul(vec3(0.62, 0.64, 0.7)), smoothstep(0.1, 0.7, trodden).mul(smoothstep(0.02, 0.3, ground.z)))
  
  color = color.mul(float(1).sub(smoothstep(0.002, 0.05, fluid.x).mul(0.32)))
  const molten = smoothstep(0.02, 0.3, fluid.y)
  const crust = mx_noise_float(vec3(world.xz.mul(0.085), view.time.mul(0.25))).add(mx_noise_float(vec3(world.xz.mul(0.31), view.time.mul(0.4))).mul(0.45)).mul(0.5).add(0.5)
  color = mix(color, vec3(0.025, 0.018, 0.015), molten)
  const flame = mx_noise_float(vec3(world.xz.mul(0.5), view.time.mul(3))).mul(0.5).add(0.5)
  color = mix(color, vec3(0.05, 0.03, 0.02), smoothstep(0.02, 0.5, climate.z).mul(0.8))
  
  const spring = smoothstep(0.001, 0.05, climate.w)
  const vent = smoothstep(-0.001, -0.01, climate.w)
  color = mix(color, vec3(0.1, 0.5, 0.9), spring.mul(0.6))
  color = mix(color, vec3(0.9, 0.2, 0.05), vent.mul(0.6))
  
  const heightRamp = ramp(world.y.div(190), [vec3(0.05, 0.2, 0.45), vec3(0.1, 0.5, 0.2), vec3(0.8, 0.7, 0.2), vec3(0.6, 0.25, 0.1), vec3(1, 1, 1)])
  const moistureRamp = ramp(climate.y, [vec3(0.75, 0.5, 0.2), vec3(0.8, 0.8, 0.4), vec3(0.15, 0.6, 0.5), vec3(0.05, 0.2, 0.8)])
  const heatRamp = ramp(climate.x.add(20).div(60), [vec3(0.35, 0.2, 0.8), vec3(0.2, 0.7, 0.95), vec3(0.4, 0.8, 0.3), vec3(0.95, 0.8, 0.15), vec3(0.9, 0.15, 0.1)])
  const contour = smoothstep(0.9, 1, abs(sin(world.y.mul(0.314)))).mul(0.35)
  color = mix(color, heightRamp.mul(float(1).sub(contour)), view.overlay.equal(1).select(float(1), float(0)))
  color = mix(color, moistureRamp, view.overlay.equal(2).select(float(0.92), float(0)))
  color = mix(color, heatRamp, view.overlay.equal(3).select(float(0.92), float(0)))
  
  const shade = smoothstep(0.004, 0.05, air.at(world.x, world.z).y).mul(0.38).mul(view.overlay.equal(0).select(float(1), float(0)))
  const salt = smoothstep(0.2, 0.9, varying(cells.chem(index)).x).mul(float(1).sub(smoothstep(0.02, 0.2, varying(cells.fluid(index)).x)))
  const sky = air.at(world.x, world.z)
  const humid = sky.x.div(sky.z.mul(0.06).exp().mul(0.02))
  const around = varying(neighbor(-22, 0).add(neighbor(22, 0)).add(neighbor(0, -22)).add(neighbor(0, 22)).mul(0.25).sub(height))
  const mist = view.mist.mul(smoothstep(0.3, 0.8, humid)).mul(smoothstep(-4, 1.5, around))
  const surfaced = mix(color, vec3(0.82, 0.8, 0.74), salt.mul(0.45)).mul(float(1).sub(shade))
  material.colorNode = mix(surfaced, vec3(0.78, 0.8, 0.84), mist.mul(0.7))
  
  const glow = mix(vec3(0.28, 0.008, 0.0), vec3(1.45, 0.27, 0.01), smoothstep(0.2, 1, fluid.w))
  const cracks = smoothstep(0.2, 0.95, crust).mul(0.8).add(0.2)
  const lavaLight = glow.mul(cracks).mul(molten).mul(smoothstep(0.05, 0.3, fluid.w))
  const fireLight = vec3(1.4, 0.3, 0.02).mul(smoothstep(0.02, 0.6, climate.z)).mul(smoothstep(0.35, 0.7, flame))
  const distance = vec2(world.x, world.z).sub(view.cursor.xy).length()
  const ring = smoothstep(2.2, 0.4, abs(distance.sub(view.cursor.z))).mul(view.cursor.z.greaterThan(0).select(float(1), float(0)))
  const lamps = vec3(1, 0.7, 0.34).mul(spare.r).mul(float(1).sub(view.daylight)).mul(far.mul(0.8).add(0.35))
  material.emissiveNode = lavaLight.add(fireLight).add(lamps).add(view.cursorColor.mul(ring).mul(0.9))
  material.maskNode = world.z.lessThan(view.slice)
  
  return tiledSurface(cells, material, SKIRT, mesh => {
    mesh.receiveShadow = true
    mesh.castShadow = true
  })
}
