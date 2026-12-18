import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import { CELL_VECTORS } from '../../domain/world/CellLayout'
import type { GridSpec } from '../../domain/world/GridSpec'

const { int, storage, uniform } = tsl

export type Node = any

export const PAINT_SIZE = 768

export function createPaintMap() {
  const data = new Uint8Array(PAINT_SIZE * PAINT_SIZE)
  const texture = new THREE.DataTexture(data, PAINT_SIZE, PAINT_SIZE, THREE.RedFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return { data, texture }
}

export type PaintMap = ReturnType<typeof createPaintMap>

export function createViewUniforms() {
  return {
    cursor: uniform(new THREE.Vector3(0, 0, 0)),
    cursorColor: uniform(new THREE.Color(0xffffff)),
    slice: uniform(100000),
    sliceRow: uniform(0),
    overlay: uniform(0),
    overview: uniform(0),
    layer: uniform(0),
    time: uniform(0),
    daylight: uniform(1),
    mist: uniform(0),
    cloudOpacity: uniform(1),
    autumn: uniform(0),
    spring: uniform(0),
    winter: uniform(0),
  }
}

export type ViewUniforms = ReturnType<typeof createViewUniforms>

export class CellData {
  readonly attribute: THREE.StorageBufferAttribute
  readonly size: number
  readonly cellMeters: number
  readonly plot: number
  private readonly nodes: Node
  
  constructor(grid: GridSpec) {
    this.size = grid.size
    this.cellMeters = grid.cellMeters
    this.plot = grid.size * grid.cellMeters
    this.attribute = new THREE.StorageBufferAttribute(grid.size * grid.size * CELL_VECTORS, 4)
    this.nodes = storage(this.attribute, 'vec4', this.attribute.count).toReadOnly()
  }
  
  read(index: Node, vector: number): Node {
    return this.nodes.element(index.mul(int(CELL_VECTORS)).add(int(vector)))
  }
  
  ground = (index: Node): Node => this.read(index, 0)
  fluid = (index: Node): Node => this.read(index, 1)
  climate = (index: Node): Node => this.read(index, 2)
  life = (index: Node): Node => this.read(index, 3)
  comp = (index: Node): Node => this.read(index, 4)
  flux = (index: Node): Node => this.read(index, 5)
  chem = (index: Node): Node => this.read(index, 6)
  
  indexAt(x: Node, z: Node): Node {
    const last = int(this.size - 1)
    return int(z).clamp(int(0), last).mul(int(this.size)).add(int(x).clamp(int(0), last))
  }
  
  surface(index: Node): Node {
    const ground = this.ground(index)
    return ground.x.add(ground.y).add(ground.z).add(ground.w).add(this.fluid(index).y)
  }
}
