import * as THREE from 'three/webgpu'
import { linksOf, type LinkKind } from '../../domain/civilization/links'
import type { Cargo } from '../../domain/civilization/Civilization'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const LIFT = 9
const SAMPLE = 22
const BEAM = 70
const REFRESH = 1

const KIND_COLORS: Record<LinkKind, number> = { friend: 0x5ad07a, foe: 0xe5533d, war: 0xff2a2a, trade: 0x5aa9ff }
const CARGO_COLORS: Record<Cargo, number> = { grain: 0xe0bc4a, wood: 0x9b6a3a, salt: 0xffffff, ore: 0xd2693a, clay: 0xe0905a }
const LODE_COLORS = { ore: 0xd2693a, clay: 0xe0905a, salt: 0xffffff }

export class Links {
  readonly group = new THREE.Group()
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicNodeMaterial({ vertexColors: true }))
  private since = REFRESH
  private on = false
  
  constructor(private readonly plot: number) {
    this.lines.frustumCulled = false
    this.group.add(this.lines)
    this.group.visible = false
  }
  
  setEnabled(enabled: boolean): void {
    this.on = enabled
    this.group.visible = enabled
    this.since = REFRESH
  }
  
  update(seconds: number, life: Life, map: HeightMap): void {
    this.since += seconds
    if (!this.on || this.since < REFRESH) {
      return
    }
    this.since = 0
    const half = this.plot / 2
    const positions: number[] = []
    const colors: number[] = []
    const color = new THREE.Color()
    const segment = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, hex: number) => {
      positions.push(ax, ay, az, bx, by, bz)
      color.set(hex)
      colors.push(color.r, color.g, color.b, color.r, color.g, color.b)
    }
    for (const link of linksOf(life.people.settlements())) {
      const length = Math.hypot(link.to.x - link.from.x, link.to.z - link.from.z)
      const steps = Math.max(1, Math.ceil(length / SAMPLE))
      const lift = LIFT + (link.kind === 'trade' ? 3 : 0)
      const hex = link.kind === 'trade' ? CARGO_COLORS[link.cargo!] : KIND_COLORS[link.kind]
      for (let i = 0; i < steps; i++) {
        const at = (t: number) => {
          const x = link.from.x + (link.to.x - link.from.x) * t
          const z = link.from.z + (link.to.z - link.from.z) * t
          return [x - half, heightAt(map, x, z) + lift, z - half]
        }
        const [ax, ay, az] = at(i / steps)
        const [bx, by, bz] = at((i + 1) / steps)
        segment(ax, ay, az, bx, by, bz, hex)
      }
    }
    for (const deposit of life.people.deposits()) {
      if (deposit.stock > 0) {
        const ground = heightAt(map, deposit.x, deposit.z)
        segment(deposit.x - half, ground, deposit.z - half, deposit.x - half, ground + BEAM * (0.4 + 0.6 * (deposit.stock / deposit.reserve)), deposit.z - half, LODE_COLORS[deposit.kind])
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    this.lines.geometry.dispose()
    this.lines.geometry = geometry
  }
}
