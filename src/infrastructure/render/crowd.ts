import { rangeOf, type Sight } from './sight'
import * as THREE from 'three/webgpu'
import type { Job, Resident } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'
import { DEEDS, deedOf, type Deed } from './deed'
import { paint } from './figures'
import { pose } from './pose'

const SHIRTS: Record<Job, number> = { farmer: 0xd9b23f, hunter: 0x3f7a3a, fisher: 0x2f7fb5, lumberjack: 0x9c4a2c, builder: 0xc96f2e, guard: 0x8a2f3a, shepherd: 0xe6e0d0, child: 0xc65f9a, smith: 0x454a52, potter: 0xb06a48, miller: 0xf2efe4, scout: 0x2f8f7f, healer: 0x7fb36a, trader: 0x7a3f8f }
const LOADS = { meat: 0x9b2f25, fish: 0xb9d6e4, wood: 0x6b4a2a, water: 0x3f8fd0, grain: 0xe0bc4a, timber: 0x8a6134 }
const CAPACITY = 380
const ELDERLY = 62
const WANDER = 12
const COAT = new THREE.Color(0x3a3028)
const MOURNING = new THREE.Color(0x1c1a1e)

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

const STEEL = 0xbfc5cc
const HAFT = 0x7a5a38
const TOOLS: Record<Deed, [THREE.BufferGeometry, number][]> = {
  chop: [[box(0.1, 1.5, 0.1, 0, -0.45, 0), HAFT], [box(0.55, 0.3, 0.08, 0.28, -1.1, 0), STEEL]],
  hoe: [[box(0.09, 1.8, 0.09, 0, -0.6, 0), HAFT], [box(0.45, 0.1, 0.35, 0.2, -1.5, 0), STEEL]],
  reap: [[box(0.09, 0.6, 0.09, 0, -0.15, 0), HAFT], [new THREE.TorusGeometry(0.42, 0.045, 4, 8, Math.PI * 1.2).translate(0.25, -0.55, 0), STEEL]],
  hammer: [[box(0.09, 0.9, 0.09, 0, -0.25, 0), HAFT], [box(0.45, 0.22, 0.22, 0, -0.7, 0), 0x6d7278]],
  angle: [[box(0.07, 2.8, 0.07, 0, 0, 0).rotateZ(-1.1).translate(1.1, 0.55, 0), HAFT], [box(0.02, 2.2, 0.02, 2.35, 0.05, 0), 0xe8e4da]],
}
const RHYTHM: Record<Deed, { rate: number; rest: number; reach: number }> = {
  chop: { rate: 4.5, rest: 1.5, reach: 1.3 },
  hoe: { rate: 3.5, rest: 0.9, reach: 0.7 },
  reap: { rate: 3, rest: 0.6, reach: 0.6 },
  hammer: { rate: 8, rest: 1.1, reach: 0.6 },
  angle: { rate: 0.7, rest: 0.2, reach: 0.12 },
}

export class Crowd {
  readonly group = new THREE.Group()
  private readonly torsos = this.mesh(box(0.55, 0.95, 0.8, 0, 1.45, 0), CAPACITY, false)
  private readonly heads = this.mesh(paint([[box(0.55, 0.55, 0.55, 0, 2.25, 0), 0xe8c39e], [box(0.62, 0.22, 0.62, 0, 2.6, 0), 0x5a3b22]]), CAPACITY)
  private readonly legs = this.mesh(paint([[box(0.28, 0.95, 0.28, 0, -0.47, 0), 0x46382c]]), CAPACITY * 2)
  private readonly arms = this.mesh(paint([[box(0.22, 0.85, 0.22, 0, -0.4, 0), 0xd9b08c]]), CAPACITY * 2)
  private readonly spears = this.mesh(paint([[box(0.1, 2.9, 0.1, 0, 1.6, 0.62), 0x7a5a38], [new THREE.ConeGeometry(0.16, 0.5, 5).translate(0, 3.3, 0.62), 0xbfc5cc]]), CAPACITY)
  private readonly banners = this.mesh(paint([[box(0.08, 1.2, 0.08, 0, 3.6, 0.62), 0x5a3b22], [box(0.9, 0.6, 0.05, 0.45, 3.9, 0.62), 0xb8231f], [box(0.3, 0.3, 0.06, 0.45, 3.9, 0.62), 0xf2e2a0]]), CAPACITY)
  private readonly staffs = this.mesh(paint([[box(0.09, 2.1, 0.09, 0.45, 1.05, 0.55), 0x7a5a38], [box(0.2, 0.12, 0.14, 0.45, 2.1, 0.55), 0x5a3b22]]), CAPACITY)
  private readonly herbs = this.mesh(paint([[box(0.5, 0.45, 0.6, -0.6, 1.5, 0.1), 0x8a6a3a], [box(0.4, 0.3, 0.5, -0.6, 1.85, 0.1), 0x5fa84a], [box(0.2, 0.25, 0.2, -0.6, 2.1, 0.15), 0xd9d46a]]), CAPACITY)
  private readonly loads = this.mesh(box(0.55, 0.6, 0.9, -0.55, 1.55, 0), CAPACITY, false)
  private readonly bows = this.mesh(paint([[new THREE.TorusGeometry(0.85, 0.06, 4, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.35, 1.55, 0.62), 0x7a5a38], [box(0.02, 1.7, 0.02, 0.35, 1.55, 0.62), 0xe8e4da]]), CAPACITY)
  private readonly arrows = this.mesh(paint([[box(1.5, 0.08, 0.08), 0x7a5a38], [new THREE.ConeGeometry(0.14, 0.4, 4).rotateZ(-Math.PI / 2).translate(0.9, 0, 0), 0xbfc5cc]]), 60)
  private readonly tools = new Map<Deed, THREE.InstancedMesh>()
  private readonly hats = this.mesh(paint([[box(0.7, 0.34, 0.7, 0, 2.66, 0), 0x6b4a2e], [box(0.72, 0.12, 0.72, 0, 2.48, 0), 0xe8e0d0]]), CAPACITY)
  private readonly logs = this.mesh(paint([-0.22, 0.22].map(z => [new THREE.CylinderGeometry(0.17, 0.17, 2.6, 6).rotateZ(Math.PI / 2).translate(0, 2.55, z + 0.5), 0x8a6134] as [THREE.BufferGeometry, number])), 60)
  private readonly horses = this.mesh(paint([[box(2.3, 0.9, 0.8, 0, 1.45, 0), 0x6e3f22], [box(0.5, 1.1, 0.45, 1.2, 2.05, 0).rotateZ(-0.001), 0x6e3f22], [box(0.9, 0.45, 0.42, 1.55, 2.6, 0), 0x6e3f22], [box(0.55, 0.25, 0.3, 0.95, 2.45, 0), 0x1d1209], [box(0.25, 0.9, 0.25, -1.2, 1.3, 0), 0x1d1209], ...[0.8, -0.8].flatMap(x => [0.28, -0.28].map(z => [box(0.24, 1.05, 0.24, x, 0.52, z), 0x4a2a16] as [THREE.BufferGeometry, number]))]), CAPACITY)
  private readonly coats = this.mesh(paint([[box(0.74, 1.25, 1, 0, 1.25, 0), 0x6e4a32], [box(0.8, 0.22, 1.06, 0, 1.95, 0), 0xd8c9a8], [box(0.66, 0.2, 0.72, 0, 1.98, 0), 0xb8433a], [box(0.3, 0.7, 0.18, 0.4, 1.6, 0.2), 0xb8433a]]), CAPACITY)
  private readonly flying = new THREE.Object3D()
  private readonly root = new THREE.Object3D()
  private readonly joint = new THREE.Object3D()
  private readonly matrix = new THREE.Matrix4()
  private readonly color = new THREE.Color()
  private clock = 0
  
  constructor(private readonly plot: number) {
    this.torsos.setColorAt(0, this.color)
    this.loads.setColorAt(0, this.color)
    for (const deed of DEEDS) {
      this.tools.set(deed, this.mesh(paint(TOOLS[deed]), CAPACITY))
    }
  }
  
  update(seconds: number, residents: readonly Resident[], map: HeightMap, season: number, sight: Sight): void {
    this.clock += seconds
    let shown = 0
    let armed = 0
    let laden = 0
    let archers = 0
    let loosed = 0
    let hauled = 0
    let capped = 0
    let mounted = 0
    const used = new Map<Deed, number>()
    let wrapped = 0
    let leaning = 0
    let flying = 0
    let gathering = 0
    for (const person of residents) {
      const indoors = person.state === 'sleep'
      if (indoors || shown >= CAPACITY || !sight.sees(person, WANDER) || sight.away(person, heightAt(map, person.x, person.z)) > rangeOf('person')) {
        continue
      }
      const moved = pose('walk', { stride: person.stride, speed: person.speed, time: this.clock, seed: person.id })
      const cheer = person.mood === 'joy'
      const panic = person.mood === 'panic'
      const hop = cheer ? Math.abs(Math.sin(this.clock * 6 + person.id)) * 0.7 : 0
      const deed = deedOf(person, season)
      const rhythm = deed ? RHYTHM[deed] : null
      const swing = rhythm ? rhythm.rest + Math.sin(this.clock * rhythm.rate + person.id) * rhythm.reach : 0
      this.root.position.set(person.x - this.plot / 2, heightAt(map, person.x, person.z) + moved.lift + hop + (person.aboard ? 0.2 : 0), person.z - this.plot / 2)
      this.root.rotation.set(0, -person.heading, person.mood === 'grief' ? -0.18 : 0)
      this.root.scale.setScalar(person.job === 'child' ? 0.7 : 1)
      this.root.updateMatrix()
      if (person.mounted) {
        this.horses.setMatrixAt(mounted++, this.root.matrix)
        this.root.position.y += 1.15
        this.root.updateMatrix()
      }
      this.torsos.setMatrixAt(shown, this.root.matrix)
      this.torsos.setColorAt(shown, this.color.set(SHIRTS[person.job]).lerp(COAT, season === 3 ? 0.55 : 0).lerp(MOURNING, person.mood === 'grief' ? 0.75 : 0))
      this.heads.setMatrixAt(shown, this.root.matrix)
      for (const [i, side] of [1, -1].entries()) {
        this.attach(this.legs, shown * 2 + i, [0, 0.98, 0.22 * side], moved.legs[i])
        const flail = cheer || panic ? Math.PI - 0.5 + Math.sin(this.clock * (panic ? 14 : 7) + person.id + i * Math.PI) * (panic ? 0.7 : 0.3) : null
        this.attach(this.arms, shown * 2 + i, [0, 1.85, 0.52 * side], flail ?? (deed ? swing : -moved.legs[i] * 0.8))
      }
      shown++
      if (season === 3) {
        this.hats.setMatrixAt(capped++, this.root.matrix)
        this.coats.setMatrixAt(wrapped++, this.root.matrix)
      }
      if (deed) {
        const at = used.get(deed) ?? 0
        used.set(deed, at + 1)
        this.attach(this.tools.get(deed)!, at, [0.25, 1.85, 0.52], deed === 'angle' ? swing * 0.4 : swing)
      }
      if (person.age >= ELDERLY && person.job !== 'child') {
        this.staffs.setMatrixAt(leaning++, this.root.matrix)
      }
      if (person.job === 'healer') {
        this.herbs.setMatrixAt(gathering++, this.root.matrix)
      }
      if (person.job === 'guard') {
        this.spears.setMatrixAt(armed++, this.root.matrix)
        if (person.raiding) {
          this.banners.setMatrixAt(flying++, this.root.matrix)
        }
      }
      if (person.job === 'hunter') {
        this.bows.setMatrixAt(archers++, this.root.matrix)
        const since = 2 - person.timer
        if (since >= 0 && since < 0.5 && loosed < 60) {
          const reach = 1 + since * 40
          this.flying.position.set(this.root.position.x + Math.cos(person.heading) * reach, this.root.position.y + 1.8 + since * (1 - since * 2) * 3, this.root.position.z + Math.sin(person.heading) * reach)
          this.flying.rotation.set(0, -person.heading, 0)
          this.flying.updateMatrix()
          this.arrows.setMatrixAt(loosed++, this.flying.matrix)
        }
      }
      if (person.carrying === 'timber' && hauled < 60) {
        this.logs.setMatrixAt(hauled++, this.root.matrix)
      } else if (person.carrying) {
        this.loads.setMatrixAt(laden, this.root.matrix)
        this.loads.setColorAt(laden++, this.color.set(LOADS[person.carrying]))
      }
    }
    const counts: [THREE.InstancedMesh, number][] = [[this.torsos, shown], [this.heads, shown], [this.legs, shown * 2], [this.arms, shown * 2], [this.spears, armed], [this.hats, capped], [this.coats, wrapped], [this.staffs, leaning], [this.banners, flying], [this.herbs, gathering], [this.horses, mounted], [this.logs, hauled], ...DEEDS.map((deed): [THREE.InstancedMesh, number] => [this.tools.get(deed)!, used.get(deed) ?? 0]), [this.bows, archers], [this.arrows, loosed], [this.loads, laden]]
    for (const [mesh, count] of counts) {
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true
      }
    }
  }
  
  private mesh(geometry: THREE.BufferGeometry, count: number, painted = true): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardNodeMaterial({ roughness: 0.85, flatShading: true, vertexColors: painted }), count)
    mesh.count = 0
    mesh.castShadow = true
    mesh.frustumCulled = false
    this.group.add(mesh)
    return mesh
  }
  
  private attach(mesh: THREE.InstancedMesh, index: number, pivot: [number, number, number], swing: number): void {
    this.joint.position.set(...pivot)
    this.joint.rotation.set(0, 0, swing)
    this.joint.updateMatrix()
    mesh.setMatrixAt(index, this.matrix.multiplyMatrices(this.root.matrix, this.joint.matrix))
  }
}
