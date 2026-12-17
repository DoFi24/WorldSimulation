import * as THREE from 'three/webgpu'
import type { Node, ViewUniforms } from './shared'
import { tsl } from './tsl'

const { abs, cameraPosition, float, floor, fract, Fn, If, int, Loop, max, min, mix, mx_noise_float, normalize, positionWorld, screenCoordinate, sin, smoothstep, storage, vec2, vec3, vec4 } = tsl

const SIZE = 128

export class AirData {
  readonly attribute = new THREE.StorageBufferAttribute(SIZE * SIZE, 4)
  private readonly nodes: Node = storage(this.attribute, 'vec4', SIZE * SIZE).toReadOnly()
  
  constructor(private readonly plot: number) {}
  
  at(x: Node, z: Node): Node {
    const place = vec2(x, z).div(this.plot).add(0.5).mul(SIZE).sub(0.5)
    const base = floor(place)
    const blend = place.sub(base)
    const read = (dx: number, dz: number) => {
      const column = int(base.x).add(int(dx)).clamp(int(0), int(SIZE - 1))
      const row = int(base.y).add(int(dz)).clamp(int(0), int(SIZE - 1))
      return this.nodes.element(row.mul(int(SIZE)).add(column))
    }
    return mix(mix(read(0, 0), read(1, 0), blend.x), mix(read(0, 1), read(1, 1), blend.x), blend.y)
  }
}

const BASE = 252
const THICKNESS = 72
const STEPS = 18

export function createClouds(air: AirData, plot: number, view: ViewUniforms): THREE.Group {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide })
  const half = plot / 2
  const world: Node = positionWorld
  const eye: Node = cameraPosition
  const ray = normalize(world.sub(eye))
  const inverse = vec3(1).div(ray)
  const low = vec3(-half, BASE, -half).sub(eye).mul(inverse)
  const high = vec3(half, BASE + THICKNESS, min(float(half), view.slice)).sub(eye).mul(inverse)
  const entry = max(max(min(low.x, high.x), min(low.y, high.y)), max(min(low.z, high.z), float(0)))
  const exit = min(min(max(low.x, high.x), max(low.y, high.y)), max(low.z, high.z))
  const stride = max(exit.sub(entry), float(0)).div(STEPS)
  const jitter = fract(sin(screenCoordinate.x.mul(12.9898).add(screenCoordinate.y.mul(78.233))).mul(43758.5453))
  const shading = Fn(() => {
    const light = vec3(0).toVar()
    const clearness = float(1).toVar()
    Loop(STEPS, ({ i }: { i: Node }) => {
      const point = eye.add(ray.mul(entry.add(stride.mul(float(i).add(jitter)))))
      const cloud = air.at(point.x, point.z).y
      If(cloud.greaterThan(0.004), () => {
        const lift = point.y.sub(BASE).div(THICKNESS)
        const billow = mx_noise_float(point.mul(vec3(0.016, 0.03, 0.016)).add(vec3(view.time.mul(0.05), 0, 0)))
          .add(mx_noise_float(point.mul(0.05).add(vec3(0, view.time.mul(0.08), 0))).mul(0.5))
        const profile = smoothstep(0, 0.2, lift).mul(smoothstep(1, smoothstep(0.012, 0.07, cloud).mul(0.6).add(0.25), lift))
        const border = smoothstep(half, half * 0.84, max(abs(point.x), abs(point.z)))
        const density = smoothstep(0.012, 0.055, cloud.add(billow.mul(0.03)).sub(0.006)).mul(profile).mul(border)
        const absorbed = float(1).sub(density.mul(stride).mul(-0.045).exp())
        const tone = mix(vec3(0.95, 0.96, 0.98), vec3(0.28, 0.31, 0.38), smoothstep(0.015, 0.07, cloud))
          .mul(lift.mul(0.45).add(0.65))
          .mul(view.daylight.mul(0.75).add(0.2))
        light.addAssign(tone.mul(absorbed).mul(clearness))
        clearness.mulAssign(float(1).sub(absorbed))
      })
    })
    const opacity = float(1).sub(clearness)
    return vec4(light.div(max(opacity, 0.001)), opacity.mul(0.85).mul(view.cloudOpacity))
  })()
  material.colorNode = shading.rgb
  material.opacityNode = shading.a
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(plot, THICKNESS, plot), material)
  mesh.position.y = BASE + THICKNESS / 2
  mesh.renderOrder = 2
  group.add(mesh)
  return group
}
