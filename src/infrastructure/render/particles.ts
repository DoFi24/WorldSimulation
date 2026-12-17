import { tsl } from './tsl'
import * as THREE from 'three/webgpu'

const { float, instancedBufferAttribute, smoothstep, uv, vec2 } = tsl

export interface Puff {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  grow: number
  life: number
  gravity: number
  color: number
  alpha: number
}

export class Particles {
  readonly mesh: THREE.Mesh
  private readonly offsets: THREE.InstancedBufferAttribute
  private readonly tints: THREE.InstancedBufferAttribute
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private live: (Puff & { age: number })[] = []
  
  constructor(
    private readonly capacity: number,
    glowing: boolean,
  ) {
    const quad = new THREE.PlaneGeometry(1, 1)
    this.geometry.index = quad.index
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    this.geometry.setAttribute('uv', quad.getAttribute('uv'))
    this.offsets = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.geometry.instanceCount = 0
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })
    material.blending = glowing ? THREE.AdditiveBlending : THREE.NormalBlending
    const offset: any = instancedBufferAttribute(this.offsets, 'vec4')
    const tint: any = instancedBufferAttribute(this.tints, 'vec4')
    material.positionNode = offset.xyz
    material.scaleNode = offset.w
    material.colorNode = tint.rgb
    material.opacityNode = tint.a.mul(smoothstep(float(0.5), float(0.1), uv().sub(vec2(0.5)).length()))
    this.mesh = new THREE.Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
  }
  
  emit(puff: Puff): void {
    if (this.live.length < this.capacity) {
      this.live.push({ ...puff, age: 0 })
    }
  }
  
  clear(): void {
    this.live = []
    this.geometry.instanceCount = 0
  }
  
  update(seconds: number): void {
    const color = new THREE.Color()
    this.live = this.live.filter(puff => (puff.age += seconds) < puff.life)
    this.live.forEach((puff, i) => {
      puff.vy -= puff.gravity * seconds
      puff.x += puff.vx * seconds
      puff.y += puff.vy * seconds
      puff.z += puff.vz * seconds
      const t = puff.age / puff.life
      this.offsets.array.set([puff.x, puff.y, puff.z, puff.size + puff.grow * puff.age], i * 4)
      color.set(puff.color)
      this.tints.array.set([color.r, color.g, color.b, puff.alpha * Math.min(1, t * 6) * (1 - t)], i * 4)
    })
    this.offsets.needsUpdate = true
    this.tints.needsUpdate = true
    this.geometry.instanceCount = this.live.length
    this.mesh.visible = this.live.length > 0
  }
}
