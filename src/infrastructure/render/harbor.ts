import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MOOR, SAIL, type Port, type Voyage } from '../../domain/civilization/sea'
import { knows } from '../../domain/knowledge/learning'
import type { Life } from '../../domain/life/Life'
import type { Point } from '../../domain/life/Land'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'
import type { Sight } from './sight'

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

function swarm(geometry: THREE.BufferGeometry, color: number, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85, flatShading: true }), count)
  mesh.count = 0
  mesh.castShadow = true
  mesh.frustumCulled = false
  return mesh
}

const hull = () => mergeGeometries([box(13, 2.2, 4.4, 0, 0.8, 0), box(3, 1.2, 3.4, 7.4, 1.3, 0), box(3.4, 1.8, 4.6, -5.6, 2.4, 0), box(0.45, 12, 0.45, 1, 7, 0), box(0.4, 9, 0.4, -4, 6, 0)])
const sails = () => mergeGeometries([box(0.25, 5.4, 6.2, 1.3, 8.6, 0), box(0.25, 3.8, 4.6, -3.7, 6.6, 0)])
const PEOPLE_SAILS = [0x2f9a5a, 0xc8413a, 0x2b2b33]
const OURS = 0xf2ead8
const PIER = 26
const TOWN_REACH = 420
const FLOTILLA = 16

const towards = (from: Point, to: Point) => Math.atan2(to.z - from.z, to.x - from.x)
const between = (from: Point, to: Point, t: number): Point => ({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })

export function courseOf(voyage: Voyage): { at: Point; heading: number } | null {
  const { offing, berth } = voyage.port
  const fleet = voyage.errand === 'fleet'
  const [from, to] = fleet ? [berth, offing] : [offing, berth]
  if (voyage.age < SAIL) {
    return { at: between(from, to, voyage.age / SAIL), heading: towards(from, to) }
  }
  if (voyage.age < SAIL + MOOR) {
    return fleet ? null : { at: berth, heading: towards(from, to) }
  }
  return { at: between(to, from, Math.min(1, (voyage.age - SAIL - MOOR) / SAIL)), heading: towards(to, from) }
}

const beside = (port: Port, at: Point, aside: number, back = 0): Point => {
  const out = towards(port.shore, port.berth)
  return { x: at.x - Math.sin(out) * aside - Math.cos(out) * back, z: at.z + Math.cos(out) * aside - Math.sin(out) * back }
}

export class Harbor {
  readonly group = new THREE.Group()
  private readonly piers = swarm(mergeGeometries([box(PIER, 0.6, 4.2, PIER / 2, 0, 0), ...[2, 9, 16, 23].flatMap(x => [-1.9, 1.9].map(z => box(0.6, 5, 0.6, x, -2.2, z)))]), 0x8a6a48, 16)
  private readonly yards = swarm(mergeGeometries([box(9, 0.5, 7, 0, 0.25, 0), ...[-4, 4].flatMap(x => [-3, 3].map(z => box(0.5, 6, 0.5, x, 3, z))), box(9.4, 0.5, 7.4, 0, 6.2, 0), box(10, 0.8, 1.2, 1, 1.4, 0), ...[-3, -1, 1, 3].map(x => box(0.3, 2.6, 4, x, 2.6, 0))]), 0xa8743f, 16)
  private readonly hulls = swarm(hull(), 0x6b4a2e, 48)
  private readonly canvas = swarm(sails(), 0xffffff, 48)
  private readonly dummy = new THREE.Object3D()
  private readonly tint = new THREE.Color()
  private clock = 0
  
  constructor(private readonly plot: number) {
    this.canvas.setColorAt(0, this.tint)
    this.group.add(this.piers, this.yards, this.hulls, this.canvas)
  }
  
  update(seconds: number, life: Life, map: HeightMap, depth: (x: number, z: number) => number, sight: Sight): void {
    this.clock += seconds
    const counts = new Map<THREE.InstancedMesh, number>()
    const put = (mesh: THREE.InstancedMesh, at: Point, lift: number, heading: number): number => {
      const i = counts.get(mesh) ?? 0
      if (i >= mesh.instanceMatrix.count) {
        return -1
      }
      counts.set(mesh, i + 1)
      this.dummy.position.set(at.x - this.plot / 2, lift, at.z - this.plot / 2)
      this.dummy.rotation.set(0, -heading, 0)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
      return i
    }
    const ship = (at: Point, heading: number, color: number) => {
      const lift = heightAt(map, at.x, at.z) + depth(at.x, at.z) + Math.sin(this.clock * 1.4 + at.x) * 0.2
      put(this.hulls, at, lift, heading)
      const i = put(this.canvas, at, lift, heading)
      if (i >= 0) {
        this.canvas.setColorAt(i, this.tint.set(color))
      }
    }
    const voyages = life.people.voyages()
    for (const town of life.people.settlements()) {
      const port = town.port
      if (!port || !town.pier || !sight.sees(port.shore, TOWN_REACH)) {
        continue
      }
      const out = towards(port.shore, port.berth)
      const level = heightAt(map, port.berth.x, port.berth.z) + depth(port.berth.x, port.berth.z)
      for (const aside of town.hall ? [-18, 0, 18] : [0]) {
        put(this.piers, beside(port, port.shore, aside), level + 0.9, out)
      }
      if (knows(town, 'shipbuilding')) {
        const yard = beside(port, port.shore, town.hall ? 34 : 16, 7)
        put(this.yards, yard, heightAt(map, yard.x, yard.z) - 0.2, out)
      }
      const away = voyages.some(voyage => voyage.errand === 'fleet' && voyage.town === town.id) ? 1 : 0
      for (let i = 0; i < (town.ships ?? 0) - away; i++) {
        ship(beside(port, port.berth, -12 - i * 9, 2), out + Math.PI / 2, OURS)
      }
    }
    for (const voyage of voyages) {
      const course = courseOf(voyage)
      if (!course || !sight.sees(course.at, TOWN_REACH)) {
        continue
      }
      const color = voyage.errand === 'fleet' ? OURS : PEOPLE_SAILS[voyage.people]
      for (let i = 0; i < (voyage.errand === 'war' ? 3 : 1); i++) {
        ship(beside(voyage.port, course.at, 9 + i * FLOTILLA, i * 6), course.heading, color)
      }
    }
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      mesh.count = counts.get(mesh) ?? 0
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
    if (this.canvas.instanceColor) {
      this.canvas.instanceColor.needsUpdate = true
    }
  }
}
