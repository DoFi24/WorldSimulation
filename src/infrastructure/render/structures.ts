import type { Sight } from './sight'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { streetsOf } from '../../domain/civilization/layout'
import { crowdOf, walked } from '../../domain/civilization/works'
import type { Life } from '../../domain/life/Life'
import { dab, stroke } from './paintbrush'
import { PAINT_SIZE, type PaintMap } from './shared'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const REPAINT_REST = 1500

function swarm(geometry: THREE.BufferGeometry, color: number, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85, flatShading: true }), count)
  mesh.count = 0
  mesh.castShadow = true
  mesh.frustumCulled = false
  return mesh
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

export class Structures {
  readonly group = new THREE.Group()
  private readonly burrows = swarm(new THREE.SphereGeometry(1.5, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), 0x6b5236, 120)
  private readonly dens = swarm(new THREE.DodecahedronGeometry(2.6).scale(1.3, 0.6, 1), 0x6f6b64, 24)
  private readonly lodges = swarm(new THREE.ConeGeometry(3.4, 2.6, 9).translate(0, 1.1, 0), 0x4a3520, 14)
  private readonly carcasses = swarm(new THREE.IcosahedronGeometry(1, 0).scale(1.4, 0.4, 0.8), 0xffffff, 60)
  private readonly bridge = swarm(mergeGeometries([box(7.6, 0.45, 4, 0, 0.6, 0), box(7.6, 0.8, 0.25, 0, 1.2, 1.9), box(7.6, 0.8, 0.25, 0, 1.2, -1.9), box(0.7, 4, 0.7, 0, -1.4, 1.5), box(0.7, 4, 0.7, 0, -1.4, -1.5)]), 0x9a7348, 300)
  private readonly dummy = new THREE.Object3D()
  
  private drawn = ''
  private frames = 0
  private painted = -REPAINT_REST
  
  constructor(private readonly plot: number, private readonly paint: PaintMap) {
    this.carcasses.setColorAt(0, new THREE.Color(0x7c2b23))
    this.group.add(this.burrows, this.dens, this.lodges, this.carcasses, this.bridge)
  }
  
  update(life: Life, map: HeightMap, depth: (x: number, z: number) => number, sight: Sight): void {
    const half = this.plot / 2
    const place = (mesh: THREE.InstancedMesh, i: number, x: number, z: number, lift: number, heading: number, tilt = 0, scale = 1, height = 1) => {
      this.dummy.position.set(x - half, heightAt(map, x, z) + lift, z - half)
      this.dummy.rotation.set(tilt, -heading, 0)
      this.dummy.scale.set(scale, scale * height, scale)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.homes(life, place, sight)
    const remains = life.ecosystem.carcasses().slice(0, 60)
    remains.forEach((carcass, i) => {
      place(this.carcasses, i, carcass.x, carcass.z, 0.3, carcass.id, 0, 0.5 + carcass.meat * 0.6, carcass.plant ? 2 : 1)
      this.carcasses.setColorAt(i, new THREE.Color(carcass.plant ? 0xc9b23a : 0x7c2b23))
    })
    if (this.carcasses.instanceColor) {
      this.carcasses.instanceColor.needsUpdate = true
    }
    this.carcasses.count = remains.length
    this.paved(life, depth)
    let planks = 0
    const laid = new Set<string>()
    for (const { path } of life.roads()) {
      for (let k = 1; k < path.length; k++) {
        const from = path[k - 1]
        const to = path[k]
        const length = Math.hypot(to.x - from.x, to.z - from.z)
        const heading = Math.atan2(to.z - from.z, to.x - from.x)
        for (let at = 0; at < length && planks < 300; at += 5) {
          const x = from.x + ((to.x - from.x) * at) / length
          const z = from.z + ((to.z - from.z) * at) / length
          const key = `${Math.round(x / 4)}:${Math.round(z / 4)}`
          if (!laid.has(key) && depth(x, z) > 0.15) {
            laid.add(key)
            place(this.bridge, planks++, x, z, 0.7, heading)
          }
        }
      }
    }
    this.bridge.count = planks
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  
  private paved(life: Life, depth: (x: number, z: number) => number): void {
    const towns = life.people.settlements()
    const trails = life.trails.paths()
    const state = JSON.stringify([towns.map(town => [town.houses.length, town.route?.surveyed]), trails.length])
    if ((state === this.drawn && this.frames++ < 60) || performance.now() - this.painted < REPAINT_REST) {
      return
    }
    this.painted = performance.now()
    this.drawn = state
    this.frames = 0
    const scale = PAINT_SIZE / this.plot
    const wide = (meters: number) => meters * scale
    const sheet = this.paint.data
    sheet.fill(0)
    const at = (point: { x: number; z: number }) => ({ x: point.x * scale, z: point.z * scale })
    for (const path of trails) {
      dab(sheet, PAINT_SIZE, at(path), wide(3.5), 90 + Math.round(path.strength * 140))
    }
    const homes = life.houses()
    const crowd = crowdOf(homes)
    const open = (point: { x: number; z: number }) => !crowd.any(point, 8)
    for (const { path, to } of life.roads()) {
      const busy = (to as { traffic?: number }).traffic ?? 0
      const stops = walked(path, 5)
      stops.slice(1).forEach((end, i) => {
        if (open(end) && open(stops[i])) {
          stroke(sheet, PAINT_SIZE, at(stops[i]), at(end), wide(3 + Math.min(8, busy) * 0.45), 235)
        }
      })
    }
    for (const field of life.fields()) {
      dab(sheet, PAINT_SIZE, at(field), 10 * scale, 70)
    }
    for (const town of towns) {
      for (const house of town.houses) {
        dab(sheet, PAINT_SIZE, at(house), 7 * scale, 95)
      }
      dab(sheet, PAINT_SIZE, at(town), 14 * scale, 200)
      for (const [from, to] of streetsOf(town)) {
        const length = Math.hypot(to.x - from.x, to.z - from.z)
        const served = town.houses.map(house => {
          const along = ((house.x - from.x) * (to.x - from.x) + (house.z - from.z) * (to.z - from.z)) / length
          const off = Math.abs((house.x - from.x) * (to.z - from.z) - (house.z - from.z) * (to.x - from.x)) / length
          return off < 11 ? along : null
        }).filter(value => value !== null)
        if (served.length === 0) {
          continue
        }
        const begin = Math.max(0, Math.min(length / 2, ...served) - 4)
        const end = Math.min(length, Math.max(length / 2, ...served) + 4)
        const point = (along: number) => ({ x: from.x + ((to.x - from.x) * along) / length, z: from.z + ((to.z - from.z) * along) / length })
        for (let along = begin; along < end; along += 4) {
          const next = point(Math.min(end, along + 4))
          if (depth(next.x, next.z) < 0.15) {
            stroke(sheet, PAINT_SIZE, at(point(along)), at(next), wide(3.2), 215)
          }
        }
      }
      for (const house of town.houses) {
        const door = { x: house.x + Math.cos(house.heading) * 8, z: house.z + Math.sin(house.heading) * 8 }
        stroke(sheet, PAINT_SIZE, at(house), at(door), wide(2.4), 170)
      }
    }
    this.paint.texture.needsUpdate = true
  }
  
  private homes(life: Life, place: (mesh: THREE.InstancedMesh, i: number, x: number, z: number, lift: number, heading: number) => void, sight: Sight): void {
    const meshes = { rabbit: this.burrows, wolf: this.dens, beaver: this.lodges }
    const counts = { rabbit: 0, wolf: 0, beaver: 0 }
    const taken = new Set<string>()
    for (const animal of life.animals()) {
      if ((animal.kind !== 'rabbit' && animal.kind !== 'wolf' && animal.kind !== 'beaver') || !sight.sees({ x: animal.hx, z: animal.hz }, 40)) {
        continue
      }
      const key = `${animal.kind}:${Math.round(animal.hx / 24)}:${Math.round(animal.hz / 24)}`
      if (taken.has(key) || counts[animal.kind] >= meshes[animal.kind].instanceMatrix.count) {
        continue
      }
      taken.add(key)
      place(meshes[animal.kind], counts[animal.kind]++, animal.hx, animal.hz, 0, 0)
    }
    this.burrows.count = counts.rabbit
    this.dens.count = counts.wolf
    this.lodges.count = counts.beaver
  }
}
