import * as THREE from 'three/webgpu'
import type { CellData, Node } from './shared'
import { STRIDES, strideFor, tilesOf, tileVertices, type Tile } from './terrainTiles'
import { tsl } from './tsl'

const { attribute, int } = tsl

const RELIEF = 400
const MIDDLE = 60

export const cellSpot = (cells: CellData): { at: Node; index: Node } => {
  const spot: Node = attribute('spot', 'vec2')
  return { at: spot, index: int(spot.y).mul(int(cells.size)).add(int(spot.x)) }
}

function sheet(cells: CellData, tile: Tile, stride: number, skirt: number): THREE.BufferGeometry {
  const { cellMeters, plot } = cells
  const { columns, rows } = tileVertices(tile, stride)
  const positions: number[] = []
  const spots: number[] = []
  const indices: number[] = []
  const vertex = (x: number, z: number, drop: number) => {
    positions.push((x + 0.5) * cellMeters - plot / 2, drop, (z + 0.5) * cellMeters - plot / 2)
    spots.push(x, z)
    return spots.length / 2 - 1
  }
  rows.forEach(z => columns.forEach(x => vertex(x, z, 0)))
  const wide = columns.length
  for (let row = 0; row < rows.length - 1; row++) {
    for (let column = 0; column < wide - 1; column++) {
      const a = row * wide + column
      indices.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
    }
  }
  if (skirt > 0) {
    const last = cells.size - 1
    const edges = [
      tile.z0 > 0 ? columns.map(x => [x, tile.z0]) : [],
      tile.z1 < last ? columns.map(x => [x, tile.z1]) : [],
      tile.x0 > 0 ? rows.map(z => [tile.x0, z]) : [],
      tile.x1 < last ? rows.map(z => [tile.x1, z]) : [],
    ]
    for (const edge of edges) {
      const top = edge.map(([x, z]) => vertex(x, z, 0))
      const bottom = edge.map(([x, z]) => vertex(x, z, skirt))
      for (let i = 0; i < edge.length - 1; i++) {
        indices.push(top[i], bottom[i], top[i + 1], top[i + 1], bottom[i], bottom[i + 1])
        indices.push(top[i], top[i + 1], bottom[i], top[i + 1], bottom[i + 1], bottom[i])
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('spot', new THREE.Float32BufferAttribute(spots, 2))
  geometry.setIndex(indices)
  const centre = new THREE.Vector3(((tile.x0 + tile.x1 + 1) / 2) * cellMeters - plot / 2, MIDDLE, ((tile.z0 + tile.z1 + 1) / 2) * cellMeters - plot / 2)
  geometry.boundingSphere = new THREE.Sphere(centre, Math.hypot((tile.x1 - tile.x0) * cellMeters, (tile.z1 - tile.z0) * cellMeters) / 2 + RELIEF)
  geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(centre, new THREE.Vector3((tile.x1 - tile.x0) * cellMeters, RELIEF * 2, (tile.z1 - tile.z0) * cellMeters))
  return geometry
}

export interface TiledSurface {
  group: THREE.Group
  refine: (eye: THREE.Vector3) => void
}

export function tiledSurface(cells: CellData, material: THREE.Material, skirt: number, shade: (mesh: THREE.Mesh) => void): TiledSurface {
  const group = new THREE.Group()
  const tiles = tilesOf(cells.size).map(tile => {
    const levels = STRIDES.map((stride, level) => {
      const mesh = new THREE.Mesh(sheet(cells, tile, stride, skirt * stride), material)
      mesh.visible = level === 0
      shade(mesh)
      group.add(mesh)
      return mesh
    })
    return { levels, centre: levels[0].geometry.boundingSphere!.center }
  })
  const refine = (eye: THREE.Vector3) => {
    for (const { levels, centre } of tiles) {
      const level = STRIDES.indexOf(strideFor(eye.distanceTo(centre)))
      levels.forEach((mesh, i) => (mesh.visible = i === level))
    }
  }
  return { group, refine }
}
