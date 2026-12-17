import * as THREE from 'three/webgpu'
import { createRandom } from '../../domain/world/noise'
import { tsl } from './tsl'

const { float, smoothstep, uniform, uv, vec3 } = tsl

export function createCelestial() {
  const group = new THREE.Group()
  const random = createRandom(7)
  const starGlow = uniform(0)
  const starMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  starMaterial.colorNode = vec3(0.9, 0.93, 1)
  starMaterial.opacityNode = starGlow
  const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(4, 0), starMaterial, 900)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 900; i++) {
    const angle = random() * Math.PI * 2
    const height = random() * 0.9 - 0.15
    const flat = Math.sqrt(1 - height * height)
    dummy.position.set(Math.cos(angle) * flat * 4600, height * 4600, Math.sin(angle) * flat * 4600)
    dummy.scale.setScalar(0.5 + random() * random() * 1.8)
    dummy.updateMatrix()
    stars.setMatrixAt(i, dummy.matrix)
  }
  stars.frustumCulled = false
  const bowGlow = uniform(0)
  const bowMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
  const band = uv().y.mul(2).sub(1).abs()
  const hue = (shift: number) => smoothstep(float(0.34), float(0), band.sub(shift).abs())
  bowMaterial.colorNode = vec3(hue(0.15), hue(0.5), hue(0.85))
  bowMaterial.opacityNode = bowGlow
  const bow = new THREE.Mesh(new THREE.TorusGeometry(640, 16, 24, 128, Math.PI), bowMaterial)
  bow.position.set(0, -150, -640)
  group.add(stars, bow)
  const update = (daylight: number, rainbow: number, seconds: number) => {
    const night = Math.min(1, Math.max(0, (0.65 - daylight) * 4))
    starGlow.value = night * 0.9
    stars.visible = night > 0.01
    bowGlow.value += (rainbow * 0.16 - bowGlow.value) * Math.min(1, seconds * 0.8)
    bow.visible = bowGlow.value > 0.01
  }
  return { group, update }
}
