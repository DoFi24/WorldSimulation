import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { CellData, Node, ViewUniforms } from './shared'

const { float, floor, fract, instanceIndex, mix, positionGeometry, sin, cos, smoothstep, time, uniform, vec3 } = tsl

const SIDE = 70
const SPACING = 3.4
const REACH = (SIDE * SPACING) / 2
const SHOWN_WITHIN = 220
const FALL = 14

export function createLeaves(cells: CellData, view: ViewUniforms) {
  const quad = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.instanceCount = SIDE * SIDE
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), cells.plot)
  geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(cells.plot * 2, cells.plot, cells.plot * 2))

  const anchor = uniform(new THREE.Vector2(0, 0))
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: true })
  const index = float(instanceIndex)
  const row = floor(index.div(SIDE))
  const column = index.sub(row.mul(SIDE))
  const cellX = anchor.x.add(column).sub(SIDE / 2)
  const cellZ = anchor.y.add(row).sub(SIDE / 2)
  const noise = (salt: number): Node => fract(sin(cellX.mul(12.9898 + salt).add(cellZ.mul(78.233 + salt * 0.37))).mul(43758.5453))
  const x = cellX.add(noise(0)).mul(SPACING)
  const z = cellZ.add(noise(3)).mul(SPACING)
  const spot = cells.indexAt(floor(x.div(cells.cellMeters)), floor(z.div(cells.cellMeters)))
  const crown = cells.life(spot).y
  const water = cells.fluid(spot).x
  const base = cells.surface(spot)
  const phase = fract(time.mul(noise(5).mul(0.03).add(0.045)).add(noise(7)))
  const wander = sin(time.mul(1.3).add(noise(9).mul(40))).mul(0.9)
  const drift = cos(time.mul(0.9).add(noise(11).mul(40))).mul(0.9)
  const centre = anchor.mul(SPACING)
  const distance = x.sub(centre.x).mul(x.sub(centre.x)).add(z.sub(centre.y).mul(z.sub(centre.y))).sqrt()
  const fade = float(1).sub(smoothstep(REACH * 0.55, REACH, distance))
  const wanted = smoothstep(0.35, 0.6, crown).mul(float(1).sub(smoothstep(0.02, 0.1, water))).mul(fade)
  const shown = wanted.mul(view.autumn).mul(smoothstep(0.25, 0.6, noise(13)))
  const size = shown.mul(0.28)
  const flip = time.mul(noise(15).mul(3).add(1.5)).add(noise(17).mul(6.28))
  const corner: Node = positionGeometry
  const lift = float(1).sub(phase).mul(FALL)
  material.positionNode = vec3(
    x.sub(cells.plot / 2).add(wander).add(corner.x.mul(size).mul(cos(flip))),
    base.add(lift).add(0.15).add(corner.y.mul(size).mul(sin(flip))),
    z.sub(cells.plot / 2).add(drift).add(corner.y.mul(size).mul(cos(flip))),
  )
  const tint = noise(19)
  const color = mix(vec3(0.82, 0.45, 0.06), vec3(0.62, 0.12, 0.04), smoothstep(0.35, 0.8, tint)).mul(view.daylight.mul(0.8).add(0.2))
  material.colorNode = mix(color, vec3(0.85, 0.7, 0.18).mul(view.daylight.mul(0.8).add(0.2)), smoothstep(0.8, 1, tint))

  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  const group = new THREE.Group()
  group.add(mesh)
  group.visible = false
  const update = (eye: THREE.Vector3, focus: THREE.Vector3, autumn: number) => {
    const near = eye.distanceTo(focus) < SHOWN_WITHIN && autumn > 0.05
    group.visible = near
    if (near) {
      anchor.value.set(Math.floor((focus.x + cells.plot / 2) / SPACING), Math.floor((focus.z + cells.plot / 2) / SPACING))
    }
  }
  return { group, update }
}
