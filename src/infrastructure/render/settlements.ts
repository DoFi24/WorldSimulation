import type { Sight } from './sight'
import type { Cargo, Settlement } from '../../domain/civilization/Civilization'
import { rampart } from '../../domain/civilization/stature'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

function swarm(geometry: THREE.BufferGeometry, color: number, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85, flatShading: true }), count)
  mesh.count = 0
  mesh.castShadow = true
  mesh.frustumCulled = false
  return mesh
}

const LOADS: Record<Cargo, number> = { grain: 0xe0bc4a, wood: 0x8a6134, salt: 0xf2efe6, ore: 0x8f4a32, clay: 0xc4744a }

const TOWN_REACH = 320
const TURRET_EVERY = 8

export class Settlements {
  readonly group = new THREE.Group()
  private readonly ramparts = swarm(new THREE.BoxGeometry(6.6, 4.8, 1.8).translate(0, 2.4, 0), 0x9b948a, 2400)
  private readonly turrets = swarm(mergeGeometries([new THREE.CylinderGeometry(2.3, 2.6, 8, 8).translate(0, 4, 0), new THREE.ConeGeometry(3, 2.8, 8).translate(0, 9.4, 0)]), 0xa8836a, 200)
  private readonly gatehouses = swarm(mergeGeometries([box(4, 9, 4, 0, 4.5, 0), new THREE.ConeGeometry(3.4, 3.4, 4).rotateY(Math.PI / 4).translate(0, 10.7, 0), box(0.2, 3, 0.2, 0, 13.6, 0), box(1.6, 1, 0.1, 0.9, 14.4, 0)]), 0x8d6a52, 120)
  private readonly gateposts = swarm(mergeGeometries([box(0.9, 7, 0.9, 0, 3.5, 0), box(2.6, 0.5, 0.5, 0, 6.4, 0), new THREE.ConeGeometry(0.8, 1.2, 4).translate(0, 7.6, 0)]), 0x5b3d25, 120)
  private readonly stakes = swarm(new THREE.CylinderGeometry(0.15, 0.55, 4.2, 5).translate(0, 2.1, 0), 0x6e4d2c, 4000)
  private readonly embers = swarm(mergeGeometries([box(2.6, 0.45, 0.5, 0, 0.25, 0), box(0.5, 0.45, 2.6, 0, 0.3, 0)]), 0x3a2414, 5)
  private readonly flames = swarm(new THREE.ConeGeometry(0.8, 2.4, 6).translate(0, 1.4, 0), 0xffa428, 5)
  private readonly carts = swarm(mergeGeometries([box(3, 1.2, 1.8, 0, 1.2, 0), box(1, 1, 0.3, -0.6, 0.6, 1), box(1, 1, 0.3, -0.6, 0.6, -1), box(1.8, 1.1, 0.8, 2.8, 1.1, 0)]), 0x8f6a3f, 12)
  private readonly towers = swarm(new THREE.CylinderGeometry(2, 2.8, 9, 7).translate(0, 4.5, 0), 0xd9cfba, 12)
  private readonly blades = swarm(mergeGeometries([box(11, 1.1, 0.3, 0, 0, 0), box(1.1, 11, 0.3, 0, 0, 0)]), 0x7a5a3a, 12)
  private readonly boats = swarm(mergeGeometries([box(6, 1, 2.4, 0, 0.3, 0), box(0.25, 5, 0.25, 0, 3, 0), box(0.12, 3.4, 2.2, 0.2, 3.5, 0)]), 0xb98a55, 18)
  private readonly chimneys = swarm(new THREE.CylinderGeometry(1.2, 1.6, 15, 8).translate(0, 7.5, 0), 0x8a3d30, 6)
  private readonly mines = swarm(mergeGeometries([box(5, 3, 5, 0, 1.5, 0), box(0.7, 10, 0.7, 2, 5, 2), box(7, 0.6, 0.6, -1, 10, 2)]), 0x55504a, 6)
  private readonly cargo = swarm(mergeGeometries([box(2.6, 0.9, 1.5, 0, 2.2, 0), box(1.8, 0.5, 1.1, 0, 2.9, 0)]), 0xffffff, 12)
  private readonly dummy = new THREE.Object3D()
  private clock = 0
  
  constructor(private readonly plot: number) {
    const fire = this.flames.material as THREE.MeshStandardNodeMaterial
    fire.emissive.set(0xff7a18)
    fire.emissiveIntensity = 2.5
    this.cargo.setColorAt(0, new THREE.Color(0xffffff))
    this.group.add(this.ramparts, this.turrets, this.gatehouses, this.gateposts, this.cargo, this.stakes, this.embers, this.flames, this.carts, this.towers, this.blades, this.boats, this.chimneys, this.mines)
  }
  
  private routes(life: Life): { path: { x: number; z: number }[]; idle: boolean; load: Cargo | null; carts: number }[] {
    return life.roads().map(road => {
      const ends = [road.from, road.to] as { quarrel?: number; age?: number; x: number; z: number }[]
      const { shipment, age, traffic } = road.to as Settlement
      return { path: road.path, idle: ends.some(town => (town.quarrel ?? 0) > (town.age ?? 0)), load: shipment && shipment.until > age ? shipment.cargo : null, carts: Math.min(3, 1 + Math.floor((traffic ?? 0) / 3)) }
    })
  }
  
  update(seconds: number, life: Life, map: HeightMap, daylight: number, sight: Sight): void {
    this.clock += seconds
    const counts = new Map<THREE.InstancedMesh, number>()
    const put = (mesh: THREE.InstancedMesh, x: number, z: number, lift: number, heading: number, roll = 0) => {
      const i = counts.get(mesh) ?? 0
      if (i >= mesh.instanceMatrix.count) {
        return
      }
      counts.set(mesh, i + 1)
      this.dummy.position.set(x - this.plot / 2, heightAt(map, x, z) + lift, z - this.plot / 2)
      this.dummy.rotation.set(0, -heading, roll)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    for (const town of life.people.settlements()) {
      if (!sight.sees(town, TOWN_REACH)) {
        continue
      }
      const stone = rampart(town) === 'stone'
      for (const [i, piece] of (town.wall ?? []).entries()) {
        if (piece.gate) {
          put(stone ? this.gatehouses : this.gateposts, piece.x, piece.z, -0.6, piece.heading)
        }
        if (stone) {
          if (i % TURRET_EVERY === 0 && !piece.gate) {
            put(this.turrets, piece.x, piece.z, -0.8, piece.heading)
          }
          const ahead = heightAt(map, piece.x + Math.cos(piece.heading) * 3, piece.z + Math.sin(piece.heading) * 3)
          const behind = heightAt(map, piece.x - Math.cos(piece.heading) * 3, piece.z - Math.sin(piece.heading) * 3)
          put(this.ramparts, piece.x, piece.z, -0.6, piece.heading, Math.atan2(ahead - behind, 6))
          continue
        }
        for (const along of [-2, 0, 2]) {
          put(this.stakes, piece.x + Math.cos(piece.heading) * along, piece.z + Math.sin(piece.heading) * along, -0.3, piece.heading)
        }
      }
      if (daylight < 0.55 && !town.hall) {
        put(this.embers, town.x + 6, town.z + 9, 0, this.clock * 2)
        put(this.flames, town.x + 6, town.z + 9, 0.4 + Math.sin(this.clock * 13) * 0.2, this.clock * 3)
      }
      for (const mill of town.mills) {
        put(this.towers, mill.x, mill.z, -0.5, 0)
        put(this.blades, mill.x, mill.z + 2.8, 8.5, 0, this.clock * 1.4)
      }
      town.boats.forEach((boat, i) => {
        put(this.boats, boat.x, boat.z, 0.1 + Math.sin(this.clock * 1.6 + i) * 0.12, i * 2.1 + Math.sin(this.clock * 0.3 + i) * 0.3)
      })
      if (town.tech >= 3) {
        put(this.chimneys, town.x + 18, town.z - 14, -0.5, 0)
      }
      if (town.mine) {
        put(this.mines, town.mine.x, town.mine.z, -0.5, 0)
      }
    }
    const cargo: number[] = []
    for (const { path, idle, load, carts } of this.routes(life)) {
      const length = path.slice(1).reduce((sum, point, k) => sum + Math.hypot(point.x - path[k].x, point.z - path[k].z), 0)
      if (idle || !load || length < 40 || daylight < 0.55 || !(sight.sees(path[0], 0) || sight.sees(path[path.length - 1], 0) || sight.sees(path[Math.floor(path.length / 2)], length / 3))) {
        continue
      }
      for (let cart = 0; cart < carts; cart++) {
        const walk = ((this.clock * 3) / length + path[0].x * 0.01 + (cart * 2) / carts) % 2
        let left = (walk < 1 ? walk : 2 - walk) * length
        for (let k = 1; k < path.length; k++) {
          const from = path[k - 1]
          const to = path[k]
          const stretch = Math.hypot(to.x - from.x, to.z - from.z)
          if (left <= stretch && stretch > 0) {
            const t = left / stretch
            const heading = Math.atan2(to.z - from.z, to.x - from.x) + (walk < 1 ? 0 : Math.PI)
            put(this.carts, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0.9, heading)
            put(this.cargo, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0.9, heading)
            cargo.push(LOADS[load])
            break
          }
          left -= stretch
        }
      }
    }
    cargo.forEach((color, i) => this.cargo.setColorAt(i, new THREE.Color(color)))
    if (this.cargo.instanceColor) {
      this.cargo.instanceColor.needsUpdate = true
    }
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      mesh.count = counts.get(mesh) ?? 0
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
