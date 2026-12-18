import * as THREE from 'three/webgpu'
import { linksOf } from '../../domain/civilization/links'
import type { Cargo } from '../../domain/civilization/settlement'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const PLUME_CAP = 480
const PUFFS = 6
const DOT_CAP = 520
const CARGO_COLORS: Record<Cargo, number> = { grain: 0xf0d060, wood: 0xb98550, salt: 0xffffff, ore: 0xe08040, clay: 0xe8a070 }
const MIGRANT = 0xfff3c4
const SETTLER = 0x9fe6a0
const CARAVAN = 0xffcf6a
const GAP = 0.013
const BURST_SECONDS = 7
const FRESH = 1500
const BORN = 0xb6ff9a
const ASH = 0x8a857c

const curve = (t: number) => 4 * t * (1 - t)

export class Panorama {
  readonly group = new THREE.Group()
  private readonly plumes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicNodeMaterial({ color: 0xcfcdc8, transparent: true, opacity: 0.3, depthWrite: false }), PLUME_CAP)
  private readonly dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicNodeMaterial({ vertexColors: false }), DOT_CAP)
  private readonly dummy = new THREE.Object3D()
  private readonly tint = new THREE.Color()
  private clock = 0
  private readonly known = new Map<number, { x: number; z: number }>()
  private readonly bursts: { x: number; z: number; born: boolean; start: number }[] = []
  private primed = false
  
  constructor(private readonly plot: number) {
    for (const mesh of [this.plumes, this.dots]) {
      mesh.count = 0
      mesh.frustumCulled = false
      this.group.add(mesh)
    }
    this.dots.setColorAt(0, this.tint.set(0xffffff))
    this.group.visible = false
  }
  
  update(seconds: number, life: Life, map: HeightMap, overview: number, camera: THREE.Camera, wind: { x: number; z: number }): void {
    this.clock += seconds
    const now = performance.now() / 1000
    const alive = new Set<number>()
    for (const town of life.people.settlements()) {
      if (town.houses.length === 0) {
        continue
      }
      alive.add(town.id)
      if (!this.known.has(town.id) && (this.primed || town.age < FRESH)) {
        this.bursts.push({ x: town.x, z: town.z, born: true, start: now })
      }
      this.known.set(town.id, { x: town.x, z: town.z })
    }
    for (const [id, spot] of this.known) {
      if (!alive.has(id)) {
        this.bursts.push({ x: spot.x, z: spot.z, born: false, start: now })
        this.known.delete(id)
      }
    }
    this.primed = true
    while (this.bursts.length > 0 && now - this.bursts[0].start > BURST_SECONDS) {
      this.bursts.shift()
    }
    this.group.visible = overview > 0.12
    if (!this.group.visible) {
      return
    }
    const half = this.plot / 2
    const scale = Math.max(1, camera.position.length() * 0.0016)
    const push = Math.hypot(wind.x, wind.z) || 1
    const lean = { x: (wind.x / push) * Math.min(1, push), z: (wind.z / push) * Math.min(1, push) }
    let puffs = 0
    for (const town of life.people.settlements()) {
      if (town.houses.length === 0 || puffs + PUFFS > PLUME_CAP) {
        continue
      }
      const columns = Math.min(3, 1 + Math.floor(town.people / 80))
      const rise = 26 + Math.min(110, Math.sqrt(town.people) * 7)
      for (let column = 0; column < columns; column++) {
        const house = town.houses[(column * 5 + town.id) % town.houses.length]
        for (let k = 0; k < PUFFS; k++) {
          const t = (this.clock * 0.07 + k / PUFFS + column * 0.31 + town.id * 0.13) % 1
          const spread = 1 + t * 2.2
          this.dummy.position.set(house.x - half + lean.x * t * 70, heightAt(map, house.x, house.z) + 8 + rise * t, house.z - half + lean.z * t * 70)
          this.dummy.scale.setScalar(scale * (1.1 + t * 1.6) * spread * (1 - t * t * 0.5))
          this.dummy.updateMatrix()
          this.plumes.setMatrixAt(puffs++, this.dummy.matrix)
        }
      }
    }
    this.plumes.count = puffs
    this.plumes.instanceMatrix.needsUpdate = true
    let dots = 0
    const dot = (from: { x: number; z: number }, to: { x: number; z: number }, t: number, hex: number, size: number, arc: number) => {
      if (dots >= DOT_CAP) {
        return
      }
      const x = from.x + (to.x - from.x) * t
      const z = from.z + (to.z - from.z) * t
      this.dummy.position.set(x - half, heightAt(map, x, z) + 5 + arc * curve(t), z - half)
      this.dummy.scale.setScalar(scale * size)
      this.dummy.updateMatrix()
      this.dots.setMatrixAt(dots, this.dummy.matrix)
      this.dots.setColorAt(dots++, this.tint.set(hex))
    }
    for (const flow of life.people.streams()) {
      const length = Math.hypot(flow.to.x - flow.from.x, flow.to.z - flow.from.z)
      const crowd = Math.min(16, 3 + Math.floor(flow.size / 5))
      for (let i = 0; i < crowd; i++) {
        dot(flow.from, flow.to, (this.clock * (40 / Math.max(80, length)) + i / crowd) % 1, flow.kind === 'move' ? MIGRANT : SETTLER, 1.9, 14 + length * 0.04)
      }
    }
    for (const road of life.roads()) {
      const busy = Math.min(8, (road.to as { traffic?: number }).traffic ?? 0)
      if (busy < 0.2) {
        continue
      }
      const path = road.path
      const total = path.reduce((sum, point, i) => sum + (i === 0 ? 0 : Math.hypot(point.x - path[i - 1].x, point.z - path[i - 1].z)), 0)
      const carts = 1 + Math.floor(busy / 2)
      for (let i = 0; i < carts; i++) {
        let walk = ((this.clock * 22 + (i / carts) * total + road.path.length * 37) % Math.max(1, total))
        for (let k = 1; k < path.length; k++) {
          const leg = Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z)
          if (walk <= leg || k === path.length - 1) {
            dot(path[k - 1], path[k], Math.min(1, walk / Math.max(1, leg)), CARAVAN, 1.4, 0)
            break
          }
          walk -= leg
        }
      }
    }
    for (const link of linksOf(life.people.settlements()).filter(item => item.kind === 'trade')) {
      for (let i = 0; i < 5; i++) {
        dot(link.from, link.to, (this.clock * GAP * 4 + i / 5) % 1, CARGO_COLORS[link.cargo!], 1.5, 10)
      }
    }
    for (const burst of this.bursts) {
      const t = (now - burst.start) / BURST_SECONDS
      const ground = heightAt(map, burst.x, burst.z)
      const count = burst.born ? 18 : 14
      for (let k = 0; k < count && dots < DOT_CAP; k++) {
        const angle = (k / count) * Math.PI * 2 + k * 0.7
        const reach = burst.born ? 6 + 55 * Math.sqrt(t) : 5 + 14 * t
        const lift = burst.born ? 6 + 40 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5) : 5 + 70 * t
        this.dummy.position.set(burst.x - half + Math.cos(angle) * reach, ground + lift + (k % 3) * 3, burst.z - half + Math.sin(angle) * reach)
        this.dummy.scale.setScalar(scale * (burst.born ? 2.4 * (1 - t * 0.8) : 1.8 + t * 2.4))
        this.dummy.updateMatrix()
        this.dots.setMatrixAt(dots, this.dummy.matrix)
        this.dots.setColorAt(dots++, this.tint.set(burst.born ? BORN : ASH))
      }
    }
    this.dots.count = dots
    this.dots.instanceMatrix.needsUpdate = true
    if (this.dots.instanceColor) {
      this.dots.instanceColor.needsUpdate = true
    }
  }
}
