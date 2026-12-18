import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { CellData, Node, PaintMap, ViewUniforms } from './shared'

const { float, floor, fract, instanceIndex, max, min, mix, positionGeometry, positionWorld, sin, smoothstep, texture, time, uniform, varying, vec2, vec3 } = tsl

const SIDE = 160
const SPACING = 0.9
const REACH = (SIDE * SPACING) / 2
const SHOWN_WITHIN = 150
const BLADES = 5

function tuft(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const tips: number[] = []
  for (let blade = 0; blade < BLADES; blade++) {
    const angle = (blade / BLADES) * Math.PI * 2 + 0.4
    const lean = 0.12 + (blade % 3) * 0.05
    const across = [Math.cos(angle) * 0.055, Math.sin(angle) * 0.055]
    const reach = [Math.cos(angle + 1.1) * lean, Math.sin(angle + 1.1) * lean]
    const top = 0.7 + (blade % 2) * 0.3
    positions.push(-across[0], 0, -across[1], across[0], 0, across[1], reach[0], top, reach[1])
    for (let i = 0; i < 3; i++) {
      normals.push(0, 1, 0)
    }
    tips.push(0, 0, 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('tip', new THREE.Float32BufferAttribute(tips, 1))
  return geometry
}

export function createGrass(cells: CellData, view: ViewUniforms, paint: PaintMap) {
  const blade = tuft()
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', blade.getAttribute('position'))
  geometry.setAttribute('normal', blade.getAttribute('normal'))
  geometry.setAttribute('tip', blade.getAttribute('tip'))
  geometry.instanceCount = SIDE * SIDE
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), cells.plot)
  geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(cells.plot * 2, cells.plot, cells.plot * 2))
  
  const anchor = uniform(new THREE.Vector2(0, 0))
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide })
  const index = float(instanceIndex)
  const row = floor(index.div(SIDE))
  const column = index.sub(row.mul(SIDE))
  const cellX = anchor.x.add(column).sub(SIDE / 2)
  const cellZ = anchor.y.add(row).sub(SIDE / 2)
  const noise = (salt: number): Node => fract(sin(cellX.mul(12.9898 + salt).add(cellZ.mul(78.233 + salt * 0.37))).mul(43758.5453))
  const x = cellX.add(noise(0).mul(0.9)).mul(SPACING)
  const z = cellZ.add(noise(3).mul(0.9)).mul(SPACING)
  const spot = cells.indexAt(floor(x.div(cells.cellMeters)), floor(z.div(cells.cellMeters)))
  const life = cells.life(spot)
  const ground = cells.ground(spot)
  const water = cells.fluid(spot).x
  const moisture = cells.climate(spot).y
  const lushness = smoothstep(0.15, 0.7, life.x)
  const bare = float(1).sub(smoothstep(0.01, 0.12, ground.z)).mul(float(1).sub(smoothstep(0.02, 0.1, water)))
  const centre = vec2(anchor.x.mul(SPACING), anchor.y.mul(SPACING))
  const distance = vec2(x, z).sub(centre).length()
  const fade = float(1).sub(smoothstep(REACH * 0.55, REACH, distance))
  const wanted = smoothstep(noise(7).mul(0.8), noise(7).mul(0.8).add(0.1), lushness)
  const dry = smoothstep(0.1, 0.45, moisture)
  const height = wanted.mul(bare).mul(fade).mul(noise(11).mul(0.6).add(0.55)).mul(life.x.mul(0.5).add(0.5)).mul(dry.mul(0.5).add(0.5))
  
  const tip: Node = tsl.attribute('tip', 'float')
  const local: Node = positionGeometry
  const base = cells.surface(spot)
  const phase = x.mul(0.31).add(z.mul(0.23))
  const sway = sin(time.mul(1.8).add(phase)).mul(0.1).add(sin(time.mul(0.7).add(phase.mul(1.7))).mul(0.06)).mul(local.y).mul(local.y)
  material.positionNode = vec3(x.sub(cells.plot / 2).add(local.x.mul(height).add(sway.mul(height))), base.add(local.y.mul(height).mul(1.15)), z.sub(cells.plot / 2).add(local.z.mul(height)))
  
  const shade = varying(noise(19))
  const wet = varying(dry)
  const hue = varying(tip)
  const green = mix(vec3(0.12, 0.3, 0.06), vec3(0.5, 0.72, 0.22), hue)
  const parched = mix(vec3(0.38, 0.3, 0.12), vec3(0.78, 0.64, 0.28), hue)
  let color: Node = mix(parched, green, wet)
  color = mix(color, color.mul(vec3(1.5, 1.1, 0.4)), view.autumn.mul(0.8))
  color = mix(color, mix(parched.mul(0.75), vec3(0.46, 0.38, 0.26), 0.5), view.winter.mul(0.9))
  color = mix(color, color.mul(vec3(1, 1.15, 0.8)), view.spring.mul(0.5))
  const flower = smoothstep(0.93, 0.97, shade).mul(view.spring).mul(hue)
  color = mix(color, vec3(0.95, 0.9, 0.4), flower.mul(float(1).sub(smoothstep(0.5, 0.8, shade.mul(7).fract()))))
  color = mix(color, vec3(0.9, 0.55, 0.75), flower.mul(smoothstep(0.5, 0.8, shade.mul(7).fract())))
  material.colorNode = color.mul(shade.mul(0.35).add(0.8))
  const trodden = texture(paint.texture, positionWorld.xz.div(cells.plot).add(0.5)).r
  material.maskNode = trodden.lessThan(0.12).and(positionWorld.z.lessThan(view.slice))
  
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  const group = new THREE.Group()
  group.add(mesh)
  group.visible = false
  const update = (eye: THREE.Vector3, focus: THREE.Vector3) => {
    const near = eye.distanceTo(focus) < SHOWN_WITHIN
    group.visible = near
    if (near) {
      anchor.value.set(Math.floor((focus.x + cells.plot / 2) / SPACING), Math.floor((focus.z + cells.plot / 2) / SPACING))
    }
  }
  return { group, update }
}
