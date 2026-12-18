import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import cullShader from './treeCull.wgsl?raw'
import type { CellData, Node, ViewUniforms } from './shared'
import { thinningRadius } from './thinning'
import { tsl } from './tsl'

const { float, instanceIndex, int, mix, mx_noise_float, positionGeometry, smoothstep, storage, time, sin, varying, vec3, attribute } = tsl

const SPACING = 1024 / 170
export const VARIANTS = 3
const BUSH = VARIANTS * 4 * 2
const LISTS = BUSH + VARIANTS
const NEAR_METERS = 650

function painted(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const tone = new THREE.Color(color)
  const colors = new Float32Array(flat.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) {
    colors.set([tone.r, tone.g, tone.b], i)
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  flat.deleteAttribute('uv')
  return flat
}

const cone = (radius: number, height: number, sides: number, y: number, color: number) => painted(new THREE.ConeGeometry(radius, height, sides, 1, true).translate(0, y, 0), color)
const post = (radius: number, height: number, sides: number, y: number, color: number) => painted(new THREE.CylinderGeometry(radius * 0.8, radius, height, sides, 1, true).translate(0, y, 0), color)

function shapes(): THREE.BufferGeometry[] {
  const crown = (radius: number, x: number, y: number, z: number, color: number) => painted(new THREE.IcosahedronGeometry(radius, 0).translate(x, y, z), color)
  return [
    mergeGeometries([post(0.4, 2, 4, 1, 0x4a3220), cone(2.2, 4.4, 6, 3.6, 0x1f4a2a), cone(1.6, 3.6, 6, 5.8, 0x2a5c33)]),
    cone(2.2, 6.4, 4, 4, 0x25522e),
    mergeGeometries([post(0.45, 3, 4, 1.5, 0x5b3d25), crown(2.3, 0, 4.4, 0, 0x3f7a2c), crown(1.5, 1.1, 3.7, 0.6, 0x4f8c33)]),
    painted(new THREE.OctahedronGeometry(2.5, 0).translate(0, 3.8, 0), 0x45822f),
    mergeGeometries([post(0.65, 5, 6, 2.5, 0x4c7a3c), post(0.3, 1.8, 4, 3.4, 0x5a8a46).translate(1.2, 0, 0), post(0.28, 1.4, 4, 2.4, 0x5a8a46).translate(-1.1, 0, 0)]),
    cone(0.9, 5.5, 4, 2.75, 0x4f7f3f),
    mergeGeometries([post(0.28, 4, 4, 2, 0xd9d6c8), crown(1.7, 0, 4.9, 0, 0x76a83a), crown(1.0, -0.5, 3.8, 0.4, 0x8dbb45)]),
    painted(new THREE.OctahedronGeometry(1.9, 0).translate(0, 4, 0), 0x80b040),
    mergeGeometries([crown(1.1, 0, 0.7, 0, 0x3d6b2a), crown(0.8, 0.9, 0.5, 0.4, 0x54822f), crown(0.7, -0.7, 0.45, -0.6, 0x47732b)]),
  ]
}

export function expanded(base: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const lists: THREE.BufferGeometry[] = []
  for (let kind = 0; kind < 4; kind++) {
    for (let variant = 0; variant < VARIANTS; variant++) {
      lists.push(base[kind * 2], base[kind * 2 + 1])
    }
  }
  for (let variant = 0; variant < VARIANTS; variant++) {
    lists.push(base[8])
  }
  return lists
}

export function createTrees(cells: CellData, view: ViewUniforms, backend: any, cellBuffer: GPUBuffer, models: THREE.BufferGeometry[] = expanded(shapes())) {
  const SIDE = Math.round(cells.plot / SPACING)
  const TOTAL = SIDE * SIDE
  const device: GPUDevice = backend.device
  const instances = new THREE.StorageBufferAttribute(LISTS * TOTAL * 2, 4)
  const draws = new Uint32Array(LISTS * 4)
  models.forEach((model, list) => (draws[list * 4] = model.getAttribute('position').count))
  const indirect = new THREE.IndirectStorageBufferAttribute(draws, 4)
  backend.createStorageAttribute(instances)
  backend.createIndirectStorageAttribute(indirect)
  const data = storage(instances, 'vec4', instances.count).toReadOnly()
  const group = new THREE.Group()
  models.forEach((model, list) => {
    const geometry = new THREE.InstancedBufferGeometry()
    for (const name of ['position', 'normal', 'color']) {
      geometry.setAttribute(name, model.getAttribute(name))
    }
    geometry.instanceCount = TOTAL
    geometry.setIndirect(indirect, list * 16)
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, flatShading: true })
    const base: Node = int(instanceIndex).add(int(list * TOTAL)).mul(int(2))
    const place = data.element(base)
    const look = data.element(base.add(int(1)))
    const angle = look.w.mul(6.283)
    const local: Node = positionGeometry
    const kind = Math.floor(list / (VARIANTS * 2))
    const leafy = list < BUSH && (kind === 1 || kind === 3)
    const crownOnly = smoothstep(float(2.2), float(3), local.y)
    const thin = leafy ? float(1).sub(view.winter.mul(crownOnly).mul(0.15)) : float(1)
    const bare = vec3(local.x.mul(thin), local.y, local.z.mul(thin))
    const turned = vec3(bare.x.mul(angle.cos()).sub(bare.z.mul(angle.sin())), bare.y, bare.x.mul(angle.sin()).add(bare.z.mul(angle.cos())))
    const sway = sin(time.mul(2).add(place.x.mul(0.1))).mul(local.y).mul(0.025)
    material.positionNode = turned.add(vec3(sway, 0, 0)).mul(place.w).add(place.xyz)
    const state = varying(look)
    const tone: Node = attribute('color', 'vec3')
    let color: Node = tone.mul(state.w.mul(7).fract().mul(0.5).add(0.75))
    color = mix(color.mul(vec3(1.7, 1.2, 0.5)), color, smoothstep(0.05, 0.35, state.z))
    if (leafy) {
      const autumn = mix(vec3(0.78, 0.42, 0.04), vec3(0.62, 0.1, 0.03), smoothstep(0.3, 0.8, state.w.mul(13).fract()))
      color = mix(color, autumn, view.autumn.mul(crownOnly).mul(smoothstep(0.1, 0.5, state.w.mul(5).fract().add(view.autumn.mul(0.5)))))
      color = mix(color, vec3(0.2, 0.15, 0.11), view.winter.mul(crownOnly).mul(0.9))
      const bloom = smoothstep(0.5, 0.72, mx_noise_float(local.mul(3.5).add(state.w.mul(23))).mul(0.5).add(0.5)).mul(smoothstep(0.35, 0.5, state.w.mul(3).fract()))
      color = mix(color, vec3(0.98, 0.84, 0.9), view.spring.mul(crownOnly).mul(bloom).mul(0.9))
    }
    if (list >= BUSH) {
      color = mix(color, vec3(0.6, 0.3, 0.06), view.autumn.mul(0.7))
      color = mix(color, vec3(0.22, 0.18, 0.13), view.winter.mul(0.6))
    }
    color = mix(color, vec3(0.85, 0.9, 0.95), smoothstep(0.03, 0.35, state.y).mul(smoothstep(float(1.5), float(5), local.y)))
    color = mix(color, vec3(0.04, 0.025, 0.02), smoothstep(0.02, 0.4, state.x))
    material.colorNode = color
    if (leafy) {
      const sparse = mx_noise_float(local.mul(4.5).add(state.w.mul(37))).mul(0.5).add(0.5)
      material.maskNode = crownOnly.lessThan(0.5).or(sparse.greaterThan(view.winter.mul(0.65)))
    }
    material.emissiveNode = vec3(1.8, 0.45, 0.03).mul(smoothstep(0.1, 0.9, state.x))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.castShadow = list % 2 === 0 && list < BUSH
    group.add(mesh)
  })
  
  const uniforms = device.createBuffer({ size: 304, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: cullShader }), entryPoint: 'cull' } })
  const drawBuffer: GPUBuffer = backend.get(indirect).buffer
  const bindings = [uniforms, cellBuffer, backend.get(instances).buffer as GPUBuffer, drawBuffer]
  const bindGroup = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: bindings.map((buffer, binding) => ({ binding, resource: { buffer } })) })
  const matrix = new THREE.Matrix4()
  const frame = new Float32Array(76)
  let thinning = false
  const update = (camera: THREE.PerspectiveCamera, focus: THREE.Vector3, clearings: readonly { x: number; z: number; radius: number }[]) => {
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frame.set(matrix.elements, 0)
    frame.set([camera.position.x, camera.position.y, camera.position.z, NEAR_METERS], 16)
    frame.set([SIDE, cells.plot, cells.cellMeters, view.slice.value], 20)
    const reach = camera.position.distanceTo(focus)
    frame.set([focus.x + cells.plot / 2, focus.z + cells.plot / 2, 0, thinningRadius(thinning, reach)], 24)
    frame.fill(0, 28)
    clearings.slice(0, 12).forEach((clearing, i) => frame.set([clearing.x, clearing.z, clearing.radius, 0], 28 + i * 4))
    device.queue.writeBuffer(uniforms, 0, frame)
    device.queue.writeBuffer(drawBuffer, 0, draws)
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bindGroup)
    pass.dispatchWorkgroups(Math.ceil(TOTAL / 64))
    pass.end()
    device.queue.submit([encoder.finish()])
  }
  const setThinning = (enabled: boolean) => {
    thinning = enabled
  }
  return { group, update, setThinning }
}
