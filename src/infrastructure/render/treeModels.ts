import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

interface Look {
  file: string
  height: number
  bark: number
  low: number
  high: number
}

const CONIFER = { bark: 0x4a3220, low: 0x1f4a2a, high: 0x2f6b3a }
const BROADLEAF = { bark: 0x5b3d25, low: 0x3f7a2c, high: 0x56933a }
const ARID = { bark: 0x4c7a3c, low: 0x4c7a3c, high: 0x5a8a46 }
const BIRCH = { bark: 0xd9d6c8, low: 0x76a83a, high: 0x8dbb45 }
const BUSH = { bark: 0x3d6b2a, low: 0x3d6b2a, high: 0x54822f }

const LOOKS: Look[][] = [
  [
    { file: 'tree_pineDefaultA', height: 8, ...CONIFER },
    { file: 'tree_pineTallA', height: 8, ...CONIFER },
    { file: 'tree_pineTallB', height: 9.5, ...CONIFER },
    { file: 'tree_pineTallA', height: 9, ...CONIFER },
    { file: 'tree_pineRoundA', height: 7, ...CONIFER },
    { file: 'tree_pineTallA', height: 7, ...CONIFER },
  ],
  [
    { file: 'tree_default', height: 7, ...BROADLEAF },
    { file: 'tree_simple', height: 7, ...BROADLEAF },
    { file: 'tree_oak', height: 6, ...BROADLEAF },
    { file: 'tree_fat', height: 6, ...BROADLEAF },
    { file: 'tree_plateau', height: 7.5, ...BROADLEAF },
    { file: 'tree_simple', height: 7.5, ...BROADLEAF },
  ],
  [
    { file: 'cactus_tall', height: 5, ...ARID },
    { file: 'cactus_short', height: 5, ...ARID },
    { file: 'cactus_short', height: 3.5, ...ARID },
    { file: 'cactus_short', height: 3.5, ...ARID },
    { file: 'tree_palmShort', height: 5.5, bark: 0x7a5a36, low: 0x4f8a38, high: 0x6aa044 },
    { file: 'cactus_short', height: 5, ...ARID },
  ],
  [
    { file: 'tree_tall', height: 6.5, ...BIRCH },
    { file: 'tree_small', height: 6.5, ...BIRCH },
    { file: 'tree_thin', height: 6, ...BIRCH },
    { file: 'tree_small', height: 6, ...BIRCH },
    { file: 'tree_tall', height: 7.5, ...BIRCH },
    { file: 'tree_small', height: 7.5, ...BIRCH },
  ],
  [
    { file: 'plant_bushDetailed', height: 1.8, ...BUSH },
    { file: 'plant_bushLarge', height: 1.6, ...BUSH },
    { file: 'plant_bush', height: 1.4, ...BUSH },
  ],
]

const WOOD = /wood|bark/i

function shape(scene: THREE.Object3D, look: Look): THREE.BufferGeometry {
  scene.updateMatrixWorld(true)
  const bark = new THREE.Color(look.bark)
  const low = new THREE.Color(look.low)
  const high = new THREE.Color(look.high)
  const parts: THREE.BufferGeometry[] = []
  scene.traverse(node => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) {
      return
    }
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    flat.deleteAttribute('uv')
    flat.userData.wood = WOOD.test(material.name)
    parts.push(flat)
  })
  const box = new THREE.Box3()
  parts.forEach(part => box.union(new THREE.Box3().setFromBufferAttribute(part.getAttribute('position') as THREE.BufferAttribute)))
  const factor = look.height / (box.max.y - box.min.y)
  const tint = new THREE.Color()
  parts.forEach(part => {
    part.translate(0, -box.min.y, 0)
    part.scale(factor, factor, factor)
    const position = part.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      tint.copy(part.userData.wood ? bark : low).lerp(high, part.userData.wood ? 0 : Math.min(1, position.getY(i) / look.height))
      colors.set([tint.r, tint.g, tint.b], i * 3)
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    part.userData = {}
  })
  return mergeGeometries(parts)
}

export async function loadTreeShapes(): Promise<THREE.BufferGeometry[] | null> {
  try {
    const loader = new GLTFLoader()
    const files = [...new Set(LOOKS.flat().map(look => look.file))]
    const scenes = new Map(await Promise.all(files.map(async file => [file, (await loader.loadAsync(`assets/trees/${file}.glb`)).scene] as const)))
    return LOOKS.flat().map(look => shape(scenes.get(look.file)!, look))
  } catch {
    return null
  }
}
