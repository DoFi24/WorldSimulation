import { tsl } from './tsl'
import * as THREE from 'three/webgpu'
import type { AirData } from './air'
import type { Node } from './shared'

const { float, hash, instanceIndex, length: lengthOf, mod, positionGeometry, sin, smoothstep, uniform, uv, vec2, vec3 } = tsl

const DROPS = 16000
const CEILING = 320

export interface Fall {
  windX: number
  windZ: number
}

export function createPrecipitation(plot: number, air: AirData) {
  const clock = uniform(0)
  const slant = uniform(new THREE.Vector2())
  const quad = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  geometry.instanceCount = DROPS
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
  const x: Node = hash(instanceIndex.add(1)).mul(plot).sub(plot / 2)
  const z: Node = hash(instanceIndex.add(2)).mul(plot).sub(plot / 2)
  const sky = air.at(x, z)
  const snowing = sky.z.lessThan(0.5)
  const speed = snowing.select(float(28), float(200))
  const height: Node = mod(hash(instanceIndex.add(3)).mul(CEILING).sub(clock.mul(speed)), float(CEILING))
  const fallen = float(CEILING).sub(height)
  const shown = hash(instanceIndex.add(4)).lessThan(sky.w.mul(300)).select(float(1), float(0))
  const width = snowing.select(float(0.5), float(0.14))
  const length = snowing.select(float(0.5), float(11))
  const drag = snowing.select(float(0.5), float(0.12))
  const corner: Node = positionGeometry
  const flutter = sin(clock.mul(1.4).add(hash(instanceIndex.add(5)).mul(40)))
  material.positionNode = vec3(
    x.add(slant.x.mul(drag).mul(fallen)).add(corner.x.mul(width).mul(shown)).add(flutter.mul(snowing.select(float(0.7), float(0)))),
    height.add(corner.y.mul(length).mul(shown)),
    z.add(slant.y.mul(drag).mul(fallen)),
  )
  material.colorNode = snowing.select(vec3(1, 1, 1), vec3(0.4, 0.55, 0.75))
  const streak = float(1).sub(uv().x.sub(0.5).abs().mul(1.4))
  const round = float(1).sub(smoothstep(0.25, 0.5, lengthOf(uv().sub(vec2(0.5, 0.5)))))
  material.opacityNode = float(0.55).mul(snowing.select(round, streak)).mul(shown)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  const update = (seconds: number, fall: Fall) => {
    clock.value += seconds
    slant.value.set(fall.windX, fall.windZ)
  }
  return { mesh, update }
}
