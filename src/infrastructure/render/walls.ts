import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { CellData, Node, ViewUniforms } from './shared'
import type { TextureName } from './textures'

const { attribute, float, int, mix, mx_noise_float, positionGeometry, positionWorld, sin, smoothstep, texture, varying, vec3 } = tsl

function strip(cells: CellData, along: 'x' | 'z', fixed: number, offset: number): THREE.BufferGeometry {
  const { size, cellMeters, plot } = cells
  const positions: number[] = []
  const places: number[] = []
  const indices: number[] = []
  for (let i = 0; i < size; i++) {
    const t = (i + 0.5) * cellMeters - plot / 2
    for (const top of [0, 1]) {
      positions.push(along === 'x' ? t : offset, top, along === 'x' ? offset : t)
      places.push(along === 'x' ? i : fixed, along === 'x' ? fixed : i, top)
    }
    if (i < size - 1) {
      const a = i * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('place', new THREE.Float32BufferAttribute(places, 3))
  geometry.setIndex(indices)
  return geometry
}

export function createWalls(cells: CellData, maps: Record<TextureName, THREE.Texture>, view: ViewUniforms): { group: THREE.Group; sliced: THREE.Group } {
  const earth = (index: Node) => {
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    const place: Node = attribute('place', 'vec3')
    const surface = cells.surface(index)
    material.positionNode = vec3(positionGeometry.x, place.z.mul(surface), positionGeometry.z)
    const ground = varying(cells.ground(index))
    const fluid = varying(cells.fluid(index))
    const comp = varying(cells.comp(index))
    const world = positionWorld
    const uv = vec3(world.x.add(world.z), world.y, 0).xy.div(22)
    const bands = sin(world.y.mul(0.35).add(mx_noise_float(world.xz.mul(0.025)).mul(4))).mul(0.18).add(sin(world.y.mul(0.11)).mul(0.14)).add(0.72)
    const rock = texture(maps.rock, uv).rgb.mul(bands)
    const gravelAmount = float(1).sub(comp.x).sub(comp.y).sub(comp.z).sub(comp.w).max(0)
    const tint = vec3(1.3, 1.05, 0.7).mul(comp.x).add(vec3(0.8, 0.32, 0.18).mul(comp.y)).add(vec3(0.35, 0.22, 0.13).mul(comp.z)).add(vec3(0.16).mul(comp.w)).add(vec3(0.7, 0.68, 0.62).mul(gravelAmount))
    const loose = texture(maps.gravel, uv.mul(1.6)).rgb.mul(tint).mul(1.3)
    const rockTop = ground.x
    const looseTop = rockTop.add(ground.y)
    const iceTop = looseTop.add(ground.z).add(ground.w)
    let color: Node = world.y.lessThan(rockTop).select(rock, loose)
    color = world.y.greaterThan(looseTop).select(vec3(0.8, 0.86, 0.92), color)
    color = world.y.greaterThan(iceTop).select(mix(vec3(0.25, 0.02, 0.0), vec3(2.2, 0.6, 0.05), fluid.w), color)
    material.colorNode = color.mul(mix(float(0.5), float(1), smoothstep(0, 40, world.y))).mul(view.daylight.mul(0.7).add(0.3))
    material.maskNode = world.z.lessThan(view.slice.add(1.5))
    const mesh = new THREE.Mesh(strip(cells, 'x', 0, 0), material)
    mesh.frustumCulled = false
    return mesh
  }
  const pool = (index: Node) => {
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false })
    const place: Node = attribute('place', 'vec3')
    const depth = cells.fluid(index).x
    material.positionNode = vec3(positionGeometry.x, cells.surface(index).add(place.z.mul(depth)), positionGeometry.z)
    material.colorNode = vec3(0.02, 0.2, 0.3).mul(view.daylight.mul(0.7).add(0.3))
    material.opacityNode = smoothstep(0.01, 0.1, varying(depth)).mul(0.72)
    material.maskNode = positionWorld.z.lessThan(view.slice.add(1.5))
    const mesh = new THREE.Mesh(strip(cells, 'x', 0, 0), material)
    mesh.frustumCulled = false
    return mesh
  }
  const place: Node = attribute('place', 'vec3')
  const group = new THREE.Group()
  const edge = cells.cellMeters / 2 - cells.plot / 2
  const far = -edge
  const last = cells.size - 1
  const sides: [THREE.BufferGeometry][] = [
    [strip(cells, 'x', 0, edge)],
    [strip(cells, 'x', last, far)],
    [strip(cells, 'z', 0, edge)],
    [strip(cells, 'z', last, far)],
  ]
  const index = cells.indexAt(place.x, place.y)
  for (const [geometry] of sides) {
    for (const make of [earth, pool]) {
      const mesh = make(index)
      mesh.geometry = geometry
      group.add(mesh)
    }
  }
  const sliced = new THREE.Group()
  const sliceIndex = cells.indexAt(place.x, int(view.sliceRow))
  for (const make of [earth, pool]) {
    sliced.add(make(sliceIndex))
  }
  sliced.visible = false
  return { group, sliced }
}
