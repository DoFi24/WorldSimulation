import type { Sight } from './sight'
import { rangeOf } from './sight'
import * as THREE from 'three/webgpu'
import { isYoung } from '../../domain/life/behaviour'
import { SPECIES } from '../../domain/life/Ecosystem'
import type { Animal, AnimalKind, AnimalState } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'
import { FIGURES, paint, type Figure } from './figures'
import { pose } from './pose'

interface Rig {
  figure: Figure
  body: THREE.InstancedMesh
  head?: THREE.InstancedMesh
  legs?: THREE.InstancedMesh
  wings?: THREE.InstancedMesh
  tail?: THREE.InstancedMesh
  used: number
}

const LOWERED: AnimalState[] = ['graze', 'drink', 'eat']
const WANDER = 24

export type Depth = (x: number, z: number) => number

export class Herds {
  readonly group = new THREE.Group()
  private readonly material = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, flatShading: true, vertexColors: true, side: THREE.DoubleSide })
  private readonly rigs = new Map<AnimalKind, Rig>()
  private readonly root = new THREE.Object3D()
  private readonly joint = new THREE.Object3D()
  private readonly matrix = new THREE.Matrix4()
  private clock = 0
  
  constructor(private readonly plot: number) {
    this.root.rotation.order = 'YZX'
    for (const [kind, figure] of Object.entries(FIGURES) as [AnimalKind, Figure][]) {
      const limit = SPECIES[kind].limit + 8
      this.rigs.set(kind, {
        figure,
        body: this.mesh(figure.body, limit),
        head: figure.head && this.mesh(figure.head.shapes, limit),
        legs: figure.legs && this.mesh(figure.legs.shapes, limit * 4),
        wings: figure.wings && this.mesh(figure.wings.shapes, limit * 2),
        tail: figure.tail && this.mesh(figure.tail.shapes, limit),
        used: 0,
      })
    }
  }
  
  update(seconds: number, animals: readonly Animal[], map: HeightMap, depth: Depth, sight: Sight): void {
    this.clock += seconds
    this.rigs.forEach(rig => (rig.used = 0))
    for (const animal of animals) {
      const rig = this.rigs.get(animal.kind)!
      if (rig.used >= rig.body.instanceMatrix.count || !sight.sees(animal, WANDER) || sight.away(animal, heightAt(map, animal.x, animal.z)) > rangeOf(SPECIES[animal.kind].room)) {
        continue
      }
      this.draw(rig, rig.used++, animal, map, depth)
    }
    for (const rig of this.rigs.values()) {
      const counts: [THREE.InstancedMesh | undefined, number][] = [[rig.body, 1], [rig.head, 1], [rig.legs, 4], [rig.wings, 2], [rig.tail, 1]]
      for (const [mesh, per] of counts) {
        if (mesh) {
          mesh.count = rig.used * per
          mesh.visible = mesh.count > 0
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    }
  }
  
  private mesh(shapes: Figure['body'], count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(paint(shapes), this.material, count)
    mesh.count = 0
    mesh.castShadow = true
    mesh.frustumCulled = false
    this.group.add(mesh)
    return mesh
  }
  
  private draw(rig: Rig, index: number, animal: Animal, map: HeightMap, depth: Depth): void {
    const { figure } = rig
    const moved = pose(figure.style, { stride: animal.stride, speed: animal.speed, time: this.clock, seed: animal.id })
    const scale = (isYoung(animal) ? 0.65 : 1) * animal.genes.size
    const asleep = animal.state === 'sleep'
    const lowered = !asleep && LOWERED.includes(animal.state) && animal.speed < SPECIES[animal.kind].speed * 0.5
    const flying = figure.style === 'fly' && !asleep && animal.state !== 'eat'
    const water = flying ? 0 : depth(animal.x, animal.z)
    const reach = 1.5
    const rise = heightAt(map, animal.x + Math.cos(animal.heading) * reach, animal.z + Math.sin(animal.heading) * reach) - heightAt(map, animal.x - Math.cos(animal.heading) * reach, animal.z - Math.sin(animal.heading) * reach)
    const sunk = figure.style === 'swim' ? Math.min(0.2, water * 0.3) : Math.min(water, 1.1)
    const height = flying ? this.altitude(animal) : figure.style === 'fly' ? 0.4 : asleep ? -sunk - this.clearance(figure) : -sunk
    this.root.position.set(animal.x - this.plot / 2, heightAt(map, animal.x, animal.z) + height + moved.lift * scale, animal.z - this.plot / 2)
    this.root.rotation.set(0, -animal.heading, flying ? 0 : Math.atan2(rise, reach * 2))
    this.root.scale.setScalar(scale)
    this.root.updateMatrix()
    rig.body.setMatrixAt(index, this.root.matrix)
    if (rig.head) {
      this.attach(rig.head, index, figure.head!.pivot, 0, 0, lowered ? -0.95 : asleep ? -0.6 : 0)
    }
    if (rig.tail) {
      this.attach(rig.tail, index, figure.tail!.pivot, 0, moved.tail, 0)
    }
    if (rig.legs) {
      figure.legs!.hips.forEach((hip, i) => this.attach(rig.legs!, index * 4 + i, hip, 0, 0, moved.legs[i]))
    }
    if (rig.wings) {
      const [x, y, z] = figure.wings!.pivot
      const wing = flying ? moved.wing : 0
      const fold = flying ? 0 : 1.2
      this.attach(rig.wings, index * 2, [x, y, z], -wing, fold, 0)
      this.attach(rig.wings, index * 2 + 1, [x, y, -z], wing, -fold, 0, -1)
    }
  }
  
  private altitude(animal: Animal): number {
    if (animal.kind === 'bee') {
      return 2.2 + Math.sin(this.clock * 3 + animal.id) * 0.7
    }
    return (animal.state === 'hunt' || animal.state === 'seek' ? 9 : 28) + (animal.id % 7) * 2.5
  }
  
  private clearance(figure: Figure): number {
    return figure.legs ? figure.legs.hips[0][1] * 0.75 : 0
  }
  
  private attach(mesh: THREE.InstancedMesh, index: number, pivot: [number, number, number], x: number, y: number, z: number, side = 1): void {
    this.joint.position.set(...pivot)
    this.joint.rotation.set(x, y, z)
    this.joint.scale.set(1, 1, side)
    this.joint.updateMatrix()
    mesh.setMatrixAt(index, this.matrix.multiplyMatrices(this.root.matrix, this.joint.matrix))
  }
}
