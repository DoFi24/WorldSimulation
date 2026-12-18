import { villageStamp } from './villageStamp'
import type { Sight } from './sight'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Life, Settlement } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'
import { knows } from '../../domain/knowledge/learning'
import { walked } from '../../domain/civilization/works'
import { garrison, workshop } from '../../domain/civilization/stature'
import { barracksOf, drillOf, workshopOf, forgeOf, graveyardOf, kilnOf, penOf, streetsOf, wellOf, yardOf } from '../../domain/civilization/layout'
import { paint } from './figures'
import { tsl } from './tsl'
import type { ViewUniforms } from './shared'
import { HOUSE_STYLES, houseStyle, isDowntown, seedOf, stageOf, type HouseStyle } from './houseStyle'

type Shape = [THREE.BufferGeometry, number]

const DRAPE = 4
const STALE = 1000
const ARCH = 8
const SUNKEN = 0.16
const DETAIL_RANGE = 520
const LIGHT_POOL = 6
const LIGHT_REACH = 24
const TOWN_REACH = 320
const OVERGROWN = 250
const PLAZA = 23
const LAMP_STEP = 21
const { abs, attribute, mix, normalWorld, smoothstep, vec3 } = tsl

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
const rod = (radius: number, height: number, sides: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(radius, radius, height, sides).translate(x, y, z)

function gable(width: number, height: number, depth: number, y: number, color: number, trim: number): Shape[] {
  const slope = Math.hypot(depth / 2 + 0.5, height)
  const angle = Math.atan2(height, depth / 2 + 0.5)
  const side = (sign: number): Shape => [new THREE.BoxGeometry(width + 0.9, 0.25, slope).rotateX(sign * angle).translate(0, y + height / 2, (sign * (depth / 2 + 0.5)) / 2), color]
  const end = (x: number): Shape => {
    const shape = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(0, height - 0.15)])
    return [new THREE.ShapeGeometry(shape).rotateY(Math.PI / 2).translate(x, y, 0), trim]
  }
  return [side(1), side(-1), end(width / 2), end(-width / 2), [box(width + 1.1, 0.25, 0.35, 0, y + height, 0), trim]]
}

const logs = (width: number, height: number, depth: number, color: number, joint: number): Shape[] => [
  [box(width, height, depth, 0, height / 2, 0), color],
  ...Array.from({ length: Math.floor(height / 0.8) }, (_, i): Shape => [box(width + 0.12, 0.12, depth + 0.12, 0, 0.75 + i * 0.8, 0), joint]),
  ...[-1, 1].flatMap(sx => [-1, 1].map((sz): Shape => [box(0.45, height, 0.45, (sx * width) / 2, height / 2, (sz * depth) / 2), joint])),
]

const door = (x: number, z: number): Shape[] => [
  [box(1.2, 2.1, 0.2, x, 1.05, z), 0x4a2c17],
  [box(1.6, 0.25, 0.5, x, 0.12, z + 0.2), 0x8b857c],
]

const chimney = (x: number, y: number, z: number): Shape[] => [
  [box(0.8, 2, 0.8, x, y, z), 0x9a5a48],
  [box(1, 0.25, 1, x, y + 1.1, z), 0x5b5550],
]

interface Plan {
  shell: Shape[]
  roof: Shape[]
  windows: [number, number, number][]
  width: number
  depth: number
  height: number
}

const front = (xs: number[], y: number, depth: number): [number, number, number][] => xs.flatMap((x): [number, number, number][] => [[x, y, depth / 2 + 0.1], [x, y, -depth / 2 - 0.1]])

const storeys = (width: number, depth: number, floors: number, wall: number, trim: number): Shape[] => [
  [box(width, floors * 2.7, depth, 0, floors * 1.35, 0), wall],
  [box(width + 0.3, 0.7, depth + 0.3, 0, 0.35, 0), 0x7d776e],
  ...Array.from({ length: floors }, (_, i): Shape => [box(width + 0.25, 0.22, depth + 0.25, 0, (i + 1) * 2.7 - 0.11, 0), trim]),
  ...door(0, depth / 2 + 0.05),
]

const panes = (xs: number[], floors: number, depth: number): [number, number, number][] => Array.from({ length: floors }, (_, floor) => front(floor === 0 ? xs.filter(x => x !== 0) : xs, 1.6 + floor * 2.7, depth)).flat()

const PLANS: Record<HouseStyle, Plan> = {
  townhouse: { width: 8, depth: 6, height: 5.4, shell: storeys(8, 6, 2, 0xe9dcc0, 0x9a6a50), roof: [...gable(8, 2.6, 6, 5.4, 0xb5452f, 0xe9dcc0), ...chimney(-2.6, 7.6, 1), ...chimney(2.6, 7.6, -1)], windows: panes([-2.5, 0, 2.5], 2, 6) },
  tenement: { width: 8.2, depth: 6.2, height: 8.1, shell: storeys(8.2, 6.2, 3, 0xbd6a4c, 0xe6d9bd), roof: [...gable(8.2, 2.4, 6.2, 8.1, 0x3f5468, 0xbd6a4c), ...chimney(-2.8, 10.2, 1), ...chimney(2.8, 10.2, -1)], windows: panes([-2.6, 0, 2.6], 3, 6.2) },
  izba: { width: 5.6, depth: 4.6, height: 3.2, shell: [...logs(5.6, 3.2, 4.6, 0xa8743f, 0x7a5230), ...door(-1.3, 2.35)], roof: [...gable(5.6, 2.4, 4.6, 3.2, 0x8e3b2a, 0xc79a5c), ...chimney(1.6, 5, -0.8)], windows: front([1.2], 1.8, 4.6) },
  hut: { width: 4.4, depth: 4, height: 2.6, shell: [[box(4.4, 2.6, 4, 0, 1.3, 0), 0xe4d5b4], [box(4.5, 0.5, 4.1, 0, 0.25, 0), 0x8b7a66], ...door(-0.9, 2.05)], roof: gable(4.4, 2.6, 4, 2.6, 0xc9a44c, 0xa88538), windows: front([1.1], 1.5, 4) },
  barn: { width: 6, depth: 4.2, height: 2.8, shell: [...logs(6, 2.8, 4.2, 0x8a6a4a, 0x5f4631), [box(2.4, 2.3, 0.2, 0, 1.15, 2.15), 0x4f3520], [box(2.6, 0.2, 0.25, 0, 1.15, 2.18), 0xb98a55]], roof: gable(6, 2, 4.2, 2.8, 0xb59440, 0x8a6a4a), windows: [] },
  long: { width: 8.6, depth: 4.4, height: 3, shell: [...logs(8.6, 3, 4.4, 0xb0804a, 0x80562f), ...door(0, 2.25), [box(2.4, 0.2, 1.3, 0, 2.6, 2.8), 0x6e3226], [rod(0.14, 2.5, 6, -1, 1.25, 3.3), 0x80562f], [rod(0.14, 2.5, 6, 1, 1.25, 3.3), 0x80562f]], roof: [...gable(8.6, 2.2, 4.4, 3, 0x6e3226, 0xd0a466), ...chimney(-2.8, 4.7, 0.6), ...chimney(2.8, 4.7, -0.6)], windows: front([-2.8, 2.8], 1.7, 4.4) },
  stone: { width: 5.4, depth: 5, height: 3.6, shell: [[box(5.4, 3.6, 5, 0, 1.8, 0), 0xb9b2a5], [box(5.6, 0.9, 5.2, 0, 0.45, 0), 0x8b857c], [box(5.5, 0.25, 5.1, 0, 3.5, 0), 0x6b4a2e], ...door(-1.3, 2.55)], roof: [...gable(5.4, 2.6, 5, 3.6, 0x46607a, 0x9b9488), ...chimney(1.5, 5.6, 0.9)], windows: front([1.2], 2.1, 5) },
  terem: { width: 5.4, depth: 5.4, height: 6, shell: [...logs(5.4, 6, 5.4, 0xc08a4e, 0x8a5a30), [box(6, 0.35, 6, 0, 3.2, 0), 0x6e3226], ...door(0, 2.75)], roof: [[new THREE.ConeGeometry(4.6, 4.6, 4).rotateY(Math.PI / 4).translate(0, 8.3, 0), 0x2f7a5a], [rod(0.12, 1.6, 5, 0, 11, 0), 0xe0b23a], [new THREE.SphereGeometry(0.4, 6, 4).translate(0, 11.9, 0), 0xe0b23a]], windows: [...front([-1.4, 1.4], 4.6, 5.4), ...front([1.7], 1.8, 5.4)] },
  yurt: { width: 5, depth: 5, height: 2.2, shell: [[rod(2.6, 2.2, 10, 0, 1.1, 0), 0xe6dcc6], [rod(2.65, 0.3, 10, 0, 1.7, 0), 0x8a5a30], [box(1.1, 1.7, 0.3, 0, 0.85, 2.5), 0x6e3226]], roof: [[new THREE.ConeGeometry(2.9, 1.5, 10).translate(0, 2.95, 0), 0xcdbf9f], [rod(0.5, 0.25, 8, 0, 3.75, 0), 0x6b4a2e]], windows: [] },
  manor: { width: 7.6, depth: 5.6, height: 5.4, shell: [[box(7.6, 5.4, 5.6, 0, 2.7, 0), 0xe8ddc4], [box(7.8, 0.3, 5.8, 0, 2.8, 0), 0x8a3d30], [box(7.8, 0.9, 5.8, 0, 0.45, 0), 0x8b857c], ...door(0, 2.85), [box(3, 0.25, 1.4, 0, 2.9, 3.4), 0x8a3d30]], roof: [...gable(7.6, 2.8, 5.6, 5.4, 0x8a3d30, 0xe8ddc4), ...chimney(-2.4, 8, 0.8), ...chimney(2.4, 8, -0.8)], windows: [...front([-2.4, 2.4], 1.7, 5.6), ...front([-2.4, 0, 2.4], 4.1, 5.6)] },
}

const MAX_HOUSES = 1000
const SPAN = 5.8
const RICH = new THREE.Color(0x6a4628)

export class Village {
  readonly group = new THREE.Group()
  readonly glow = new THREE.Group()
  private readonly pool = Array.from({ length: LIGHT_POOL }, () => new THREE.PointLight(0xffa850, 0, LIGHT_REACH, 1.6))
  private glows: { x: number; y: number; z: number; weight: number }[] = []
  private readonly material = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, flatShading: true, vertexColors: true, side: THREE.DoubleSide })
  private readonly thatch = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, flatShading: true, side: THREE.DoubleSide })
  private readonly glass = new THREE.MeshStandardNodeMaterial({ color: 0x35506b, roughness: 0.25, flatShading: true })
  private readonly shells = new Map<HouseStyle, THREE.InstancedMesh>()
  private readonly roofs = new Map<HouseStyle, THREE.InstancedMesh>()
  private readonly windows = this.mesh(box(1, 1, 0.14), MAX_HOUSES * 10, this.glass, false)
  private readonly frames = this.painted([...[-1, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.18, 3, 5, x * 2.4, 1.5, z * 2), 0x9a7348])), [box(5.1, 0.2, 0.2, 0, 3, 2), 0x9a7348], [box(5.1, 0.2, 0.2, 0, 3, -2), 0x9a7348], [box(0.2, 0.2, 4.3, 2.4, 3, 0), 0x9a7348], [box(0.2, 0.2, 4.3, -2.4, 3, 0), 0x9a7348], [box(2.4, 0.5, 0.8, 3.6, 0.25, 0), 0xc9a06a]], 40)
  private readonly stilts = this.painted([...[-1, 0, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.2, 2.6, 5, x * 2.4, 1.3, z * 1.9), 0x6b4a2e])), [box(6, 0.25, 5, 0, 2.4, 0), 0x8a6a4a]], 80)
  private readonly rubble = this.mesh(mergeGeometries([box(4.5, 0.4, 0.4, 0, 0.3, 0.5), box(0.4, 0.4, 4, -1.2, 0.5, 0).rotateY(0.4), box(1.6, 1.4, 0.5, 1.6, 0.7, -1.6), box(1, 0.8, 1, -1.6, 0.4, 1.4), box(2.4, 0.3, 1.8, 0.4, 0.25, -0.4).rotateZ(0.2), box(0.5, 2, 0.5, 2, 1, 1.6)]), 160, new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), false)
  private readonly blazes = this.mesh(new THREE.ConeGeometry(1.1, 2.6, 6).translate(0, 1.3, 0), 180, new THREE.MeshStandardNodeMaterial({ color: 0xffa428, emissive: 0xff6a12, emissiveIntensity: 2.6 }), false)
  private readonly sacks = this.painted([[new THREE.SphereGeometry(0.55, 7, 5).scale(1, 1.2, 1).translate(0, 0.6, 0), 0xc9a86a], [box(0.3, 0.25, 0.3, 0, 1.3, 0), 0x9a7a48]], 120)
  private readonly stumps = this.painted([[rod(0.55, 0.8, 7, 0, 0.4, 0), 0x6b4a2e], [rod(0.45, 0.06, 7, 0, 0.83, 0), 0xc9a06a]], 220)
  private readonly felled = this.painted([[rod(0.4, 4.2, 6, 0, 0, 0).rotateZ(Math.PI / 2).translate(0, 0.4, 0), 0x7a5433], [new THREE.IcosahedronGeometry(1, 0).translate(2.4, 0.6, 0), 0x6f7a34]], 80)
  private readonly graves = this.painted([[box(0.18, 1.5, 0.18, 0, 0.75, 0), 0x8a6a48], [box(0.8, 0.16, 0.16, 0, 1.15, 0), 0x8a6a48], [new THREE.SphereGeometry(0.8, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.35, 0.8).translate(0.9, 0, 0), 0x6b5236]], 200)
  private readonly heaps = this.painted([[new THREE.IcosahedronGeometry(1.2, 0).scale(1, 0.4, 1).translate(0, 0.25, 0), 0x55504a], [box(0.5, 0.2, 0.7, 0.6, 0.55, 0.2), 0x8a6a48], [box(0.3, 0.2, 0.3, -0.5, 0.6, -0.3), 0xd8d2c4]], 120)
  private readonly forges = this.painted([...[-1, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.18, 3, 5, x * 2.2, 1.5, z * 1.8), 0x5b3d25])), ...gable(4.8, 1.4, 4, 3, 0x46607a, 0x5b3d25), [box(1.4, 1.2, 1.4, 1.2, 0.6, 0), 0x6d6a66], [box(0.9, 0.4, 0.4, -0.8, 1, 0.4), 0x2f3338], [box(0.35, 0.8, 0.35, -0.8, 0.4, 0.4), 0x2f3338], [box(0.8, 2.6, 0.8, 1.6, 3.6, -0.6), 0x6d6a66]], 8)
  private readonly kilns = this.painted([[new THREE.SphereGeometry(1.9, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xb5653f], [rod(0.45, 1.4, 6, 0, 2.3, 0), 0x8a4a30], [box(0.8, 0.9, 0.2, 0, 0.45, 1.85), 0x2a1a10], ...[0, 1, 2, 3].map((i): Shape => [new THREE.SphereGeometry(0.45, 6, 4).scale(1, 1.2, 1).translate(2.8 + (i % 2) * 0.9, 0.5, -1 + i * 0.7), 0xc27a4a])], 8)
  private readonly granaries = this.painted([...[-1, 0, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.28, 1, 6, x * 2.6, 0.5, z * 1.9), 0x8b857c])), ...logs(6.4, 3, 4.6, 0xb0804a, 0x7a5230).map(([geometry, color]): Shape => [geometry.translate(0, 1, 0), color]), [box(1.5, 2, 0.2, 0, 2, 2.4), 0x4a2c17], ...gable(6.4, 2.4, 4.6, 4, 0xb59440, 0x8a6a4a)], 8)
  private readonly wells = this.painted([[rod(1.3, 1.1, 8, 0, 0.55, 0), 0x8b857c], [rod(0.95, 1.14, 8, 0, 0.57, 0), 0x2b5068], [rod(0.12, 2.6, 5, -1.1, 1.3, 0), 0x6b4a2e], [rod(0.12, 2.6, 5, 1.1, 1.3, 0), 0x6b4a2e], ...gable(2.6, 0.9, 2, 2.6, 0x8e3b2a, 0x6b4a2e)], 8)
  private readonly stalls = this.painted([[box(3, 0.25, 1.6, 0, 1.1, 0), 0x9a7348], ...[-1, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.1, 2.6, 4, x * 1.4, 1.3, z * 0.7), 0x6b4a2e])), [box(3.4, 0.18, 1, 0, 2.7, 0.5), 0xc8413a], [box(3.4, 0.18, 1, 0, 2.7, -0.5), 0xf0ead8], [box(0.6, 0.5, 0.6, -0.8, 1.45, 0), 0xd98a2b], [box(0.6, 0.4, 0.6, 0.2, 1.4, 0), 0x7da83c], [box(0.6, 0.45, 0.6, 1, 1.42, 0), 0xb8433a]], 24)
  private readonly towers = this.painted([[box(3.4, 8, 3.4, 0, 4, 0), 0xd9cfba], [box(3.8, 0.4, 3.8, 0, 8, 0), 0x8a3d30], ...[-1, 1].flatMap(x => [-1, 1].map((z): Shape => [box(0.4, 2.2, 0.4, x * 1.4, 9.3, z * 1.4), 0xd9cfba])), [new THREE.SphereGeometry(0.7, 7, 5).translate(0, 9, 0), 0xc99b30], [new THREE.ConeGeometry(2.9, 3.4, 4).rotateY(Math.PI / 4).translate(0, 12.1, 0), 0x46607a], [box(1.2, 2.2, 0.2, 0, 1.1, 1.75), 0x4a2c17]], 8)
  private readonly woodpiles = this.painted([...[0, 1, 2].flatMap(row => [0, 1, 2, 3].slice(row).map((i): Shape => [rod(0.3, 1.8, 6, 0, 0, 0).rotateX(Math.PI / 2).translate(i * 0.62 - 0.93 - row * 0.31 + row * 0.62, 0.3 + row * 0.52, 0), 0x9a6b3c]))], 80)
  private readonly fences = this.painted([[box(4, 0.14, 0.14, 0, 0.9, 0), 0x9a7348], [box(4, 0.14, 0.14, 0, 0.45, 0), 0x9a7348], ...[-1.8, -0.6, 0.6, 1.8].map((x): Shape => [box(0.2, 1.2, 0.2, x, 0.6, 0), 0x7a5a38])], 900)
  private readonly soil = this.mesh(box(11, 0.4, 11), 900, new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 1 }), false)
  private readonly crops = this.mesh(mergeGeometries([-4, -2, 0, 2, 4].flatMap(z => [-4.2, -2.1, 0, 2.1, 4.2].map(x => new THREE.ConeGeometry(0.55, 1, 5).translate(x, 0.7, z)))), 900, new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), true)
  private readonly stacks = this.painted([[new THREE.ConeGeometry(1.8, 2.8, 8).translate(0, 1.4, 0), 0xd9b04a], [rod(0.1, 1, 4, 0, 3, 0), 0x6b4a2e]], 90)
  private readonly torches = this.painted([[rod(0.12, 2.2, 5, 0, 1.1, 0), 0x5b3d25]], 60)
  private readonly lights = this.mesh(new THREE.ConeGeometry(0.35, 0.9, 6), 60, new THREE.MeshStandardNodeMaterial({ color: 0xffb13a, emissive: 0xff7a18, emissiveIntensity: 3 }), false)
  private readonly beds = this.painted([[box(5, 0.35, 3.4, 0, 0.17, 0), 0x5b3d25], ...[-1.1, 0, 1.1].flatMap(z => [-1.8, -0.6, 0.6, 1.8].map((x): Shape => [new THREE.IcosahedronGeometry(0.34, 0).translate(x, 0.55, z), 0x5f9a35]))], 80)
  private readonly springs = this.painted([[new THREE.TorusGeometry(1.5, 0.42, 5, 10).rotateX(Math.PI / 2).translate(0, 0.25, 0), 0x8b857c], [rod(1.3, 0.14, 10, 0, 0.12, 0), 0x3f7fa8]], 8)
  private readonly cellars = this.painted([[new THREE.SphereGeometry(2.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.55, 1).translate(0, 0, 0), 0x6f7a3c], [box(1.1, 1, 0.3, 0, 0.5, 2.05), 0x4a2c17]], 16)
  private readonly grottoes = this.painted([[new THREE.IcosahedronGeometry(4.2, 0).scale(1.2, 0.85, 1).translate(0, 1.2, 0), 0x6d6660], [new THREE.CircleGeometry(1.7, 8, 0, Math.PI).translate(0, 0.2, 4.15), 0x0d0a08], [new THREE.IcosahedronGeometry(1.4, 0).translate(3.6, 0.5, 2.2), 0x837b72]], 40)
  private readonly outcrops = this.painted([[new THREE.IcosahedronGeometry(1.6, 0).translate(0, 0.6, 0), 0x6a5a52], [new THREE.OctahedronGeometry(0.6, 0).translate(1.1, 1.6, 0.4), 0xc8703a], [new THREE.OctahedronGeometry(0.45, 0).translate(-0.8, 1.7, -0.5), 0x3f9c86]], 40)
  private readonly pits = this.painted([[new THREE.CylinderGeometry(4.4, 5, 0.5, 10).translate(0, 0.25, 0), 0x9c5a3c], [new THREE.CylinderGeometry(2.4, 2.4, 0.2, 10).translate(0.4, 0.55, 0.3), 0x6e3c28], [new THREE.IcosahedronGeometry(1.1, 0).translate(-3.2, 0.8, 1.8), 0xb4704c]], 40)
  private readonly pans = this.painted([[new THREE.CylinderGeometry(5.5, 5.8, 0.3, 9).translate(0, 0.15, 0), 0xe9e4da], ...[[-1.6, 1.2], [1.9, -0.7], [0.3, -2.4]].map(([x, z]): Shape => [new THREE.OctahedronGeometry(0.8, 0).translate(x, 0.8, z), 0xffffff])], 40)
  private readonly thickets = this.painted([[new THREE.IcosahedronGeometry(1.4, 0).translate(0, 0.9, 0), 0x4f7a2e], [new THREE.IcosahedronGeometry(1, 0).translate(1.5, 0.6, 0.8), 0x5f8c35], [new THREE.IcosahedronGeometry(0.8, 0).translate(-1.3, 0.5, -0.9), 0x47702a]], 80)
  private readonly leantos = this.painted([[box(3.2, 0.14, 2.6, 0, 1.55, 0).rotateZ(0.42), 0x6b4a2e], [box(0.14, 1.9, 0.14, -1.3, 0.95, 1.1), 0x5a3b22], [box(0.14, 1.9, 0.14, -1.3, 0.95, -1.1), 0x5a3b22], [box(0.14, 1.1, 0.14, 1.3, 0.55, 1.1), 0x5a3b22], [box(0.14, 1.1, 0.14, 1.3, 0.55, -1.1), 0x5a3b22], [new THREE.TorusGeometry(0.7, 0.2, 4, 8).rotateX(Math.PI / 2).translate(2.6, 0.2, 0), 0x6d6660], [new THREE.CircleGeometry(0.45, 6).rotateX(-Math.PI / 2).translate(2.6, 0.3, 0), 0xd1612a]], 20)
  private readonly bonfires = this.painted([[box(1.8, 0.25, 0.25, 0, 0.2, 0).rotateY(0.5), 0x4a3320], [box(1.8, 0.25, 0.25, 0, 0.2, 0).rotateY(2.1), 0x4a3320], [new THREE.ConeGeometry(0.75, 2.2, 6).translate(0, 1.3, 0), 0xf08a2a], [new THREE.ConeGeometry(0.4, 1.5, 5).translate(0, 1.45, 0), 0xffd860]], 20)
  private readonly cairns = this.painted([[rod(0.7, 0.5, 6, 0, 0.25, 0), 0x8b857c], [rod(0.45, 0.45, 6, 0, 0.72, 0), 0x9b948a], [rod(0.12, 2.4, 4, 0, 2, 0), 0x6b4a2e], [box(1, 0.55, 0.05, 0.5, 2.9, 0), 0xc8413a]], 60)
  private readonly schools = this.painted([[box(8, 3.4, 5, 0, 1.7, 0), 0xe4d8be], [box(8.2, 0.4, 5.2, 0, 0.2, 0), 0x8b857c], ...gable(8, 2, 5, 3.4, 0x2f5f7a, 0xe4d8be), ...[-2.6, 0, 2.6].map((x): Shape => [box(1, 1.4, 0.15, x, 1.9, 2.55), 0x35506b]), [rod(0.08, 2.2, 4, 0, 6.4, 0), 0x6b4a2e], [box(1.1, 0.6, 0.05, 0.55, 7.2, 0), 0xc8413a]], 8)
  private readonly halls = this.painted([[box(11, 5, 7, 0, 2.5, 0), 0xd9c9a3], [box(11.3, 0.5, 7.3, 0, 0.25, 0), 0x7d776e], ...gable(11, 2.6, 7, 5, 0x8c3b2e, 0xd9c9a3), [box(3, 11, 3, 0, 5.5, 2.4), 0xe2d3ac], [new THREE.ConeGeometry(2.6, 3.6, 4).rotateY(Math.PI / 4).translate(0, 12.8, 2.4), 0x2f5f7a], [box(1.2, 1.2, 0.15, 0, 9.3, 3.95), 0xf4efe0], [box(1.6, 2.6, 0.15, 0, 1.3, 3.95), 0x5a3d28], ...[-4, -2.6, 2.6, 4].map((x): Shape => [box(0.9, 1.5, 0.15, x, 2.8, 3.55), 0x35506b])], 8)
  private readonly bathhouses = this.painted([...logs(4.4, 2.2, 3.6, 0x8a5a30, 0x5f4631), ...gable(4.4, 1.3, 3.6, 2.2, 0x55504a, 0x8a5a30), [box(0.9, 1.5, 0.15, -0.8, 0.75, 1.85), 0x3a2417], [box(0.6, 1.8, 0.6, 1.2, 3.2, 0), 0x6d6a66]], 8)
  private readonly waterwheels = this.painted([[new THREE.TorusGeometry(2.6, 0.22, 5, 14).translate(0, 2.4, 0), 0x6b4a2e], ...[0, 1, 2, 3].map((i): Shape => [box(5.2, 0.18, 0.7, 0, 0, 0).rotateZ((i * Math.PI) / 4).translate(0, 2.4, 0), 0x8a6a48]), [box(3, 3.4, 2.6, 0, 1.7, -2.2), 0xd9cfba], ...gable(3, 1.3, 2.6, 3.4, 0x8a3d30, 0xd9cfba).map(([geometry, color]): Shape => [geometry.translate(0, 0, -2.2), color])], 8)
  private readonly arches = this.painted([[box(0.9, 5, 1.2, -3.2, 2.5, 0), 0xb9b2a5], [box(0.9, 5, 1.2, 3.2, 2.5, 0), 0xb9b2a5], [new THREE.TorusGeometry(3.2, 0.4, 4, 10, Math.PI).translate(0, 2, 0), 0xa9a296], [box(8, 0.5, 1.5, 0, 5.4, 0), 0xb9b2a5], [box(8, 0.2, 0.7, 0, 5.75, 0), 0x3f7fa8]], 260)
  private readonly barracks = this.painted([...logs(13, 3.6, 5.4, 0x7a5a3c, 0x4f3520), ...gable(13, 2.4, 5.4, 3.6, 0x6b2f28, 0x7a5a3c), ...[-4, 0, 4].map((x): Shape => [box(1.3, 2.2, 0.15, x, 1.1, 2.75), 0x3a2417]), [rod(0.12, 6, 5, 7.4, 3, 2), 0x6b4a2e], [box(1.8, 2.4, 0.1, 8.3, 4.6, 2), 0x8a2f3a], [box(2.6, 0.2, 0.3, -7.6, 1.6, 0), 0x6b4a2e], ...[-1, -0.3, 0.4, 1.1].map((z): Shape => [rod(0.07, 2.8, 4, -7.6, 1.4, z * 1.4), 0xbfc5cc])], 16)
  private readonly drills = this.painted([...[-7, 7].flatMap(x => [-6, -3, 0, 3, 6].map((z): Shape => [box(0.25, 1.3, 0.25, x, 0.65, z), 0x7a5a38])), ...[-7, 7].map((x): Shape => [box(0.15, 0.15, 12.2, x, 1.1, 0), 0x9a7348]), ...[-3.5, 0, 3.5].flatMap((x): Shape[] => [[rod(0.14, 2.2, 5, x, 1.1, -3), 0x6b4a2e], [box(1.5, 0.18, 0.18, x, 1.6, -3), 0x6b4a2e], [new THREE.SphereGeometry(0.42, 6, 4).translate(x, 2.5, -3), 0xd9b04a]]), ...[-3, 3].flatMap((x): Shape[] => [[new THREE.CylinderGeometry(1.1, 1.1, 0.35, 10).rotateX(Math.PI / 2).translate(x, 1.5, 4), 0xf0ead8], [new THREE.CylinderGeometry(0.45, 0.45, 0.4, 8).rotateX(Math.PI / 2).translate(x, 1.5, 4), 0xc8413a], [box(0.2, 1.2, 0.2, x, 0.6, 4.2), 0x6b4a2e]])], 16)
  private readonly workshops = this.painted([...[-1, 1].flatMap(x => [-1, 1].map((z): Shape => [rod(0.22, 3.2, 5, x * 3.6, 1.6, z * 2.2), 0x6b4a2e])), ...gable(8, 1.7, 5, 3.2, 0x9a7a3c, 0x6b4a2e), [box(4, 0.25, 1.4, -0.6, 1.2, 0), 0x8a6a48], [box(0.2, 1.1, 1.2, -2.4, 0.6, 0), 0x6b4a2e], [box(0.2, 1.1, 1.2, 1.2, 0.6, 0), 0x6b4a2e], ...[0, 1, 2, 3].map((i): Shape => [box(4.4, 0.16, 0.7, 5.6, 0.15 + i * 0.2, -0.6 + (i % 2) * 0.3), 0xd0a466]), [rod(0.55, 3.4, 7, 0, 0, 0).rotateZ(Math.PI / 2).translate(0, 0.55, 3.6), 0x7a5433]], 16)
  private readonly weirs = this.painted([[box(44, 3.4, 4, 0, 0.2, 0), 0xa9a296], [box(45, 0.5, 4.6, 0, 2.1, 0), 0xc4bfb2], ...[-18, -9, 0, 9, 18].map((x): Shape => [box(2.2, 5, 5.4, x, 0.6, 0), 0x8b857c]), ...[-13.5, -4.5, 4.5, 13.5].map((x): Shape => [box(3, 1.6, 4.3, x, 0.9, 0), 0x3f7fa8]), ...[-20, -12, -4, 4, 12, 20].map((x): Shape => [box(0.2, 1.2, 0.2, x, 2.9, 2), 0x6b4a2e]), [box(44, 0.15, 0.15, 0, 3.4, 2), 0x6b4a2e]], 8)
  private readonly quays = this.painted([[box(6.4, 2.2, 1.6, 0, 0, 0), 0xa9a296], [box(6.6, 0.35, 2, 0, 1.2, 0), 0xc4bfb2]], 260)
  private readonly sewers = this.painted([[box(4.3, 0.35, 0.6, 0, 0.1, -1), 0x8b857c], [box(4.3, 0.35, 0.6, 0, 0.1, 1), 0x8b857c], [box(4.3, 0.12, 1.5, 0, 0.08, 0), 0x2f5f78]], 500)
  private readonly fountains = this.painted([[rod(4.2, 0.9, 12, 0, 0.45, 0), 0xb9b2a5], [rod(3.6, 0.95, 12, 0, 0.48, 0), 0x3f7fa8], [rod(0.7, 3.2, 8, 0, 1.6, 0), 0xd9cfba], [rod(1.7, 0.4, 10, 0, 3.2, 0), 0xd9cfba], [new THREE.SphereGeometry(0.6, 8, 6).translate(0, 4, 0), 0xe0b23a]], 8)
  private readonly flags = this.painted([[rod(0.16, 9, 6, 0, 4.5, 0), 0x6b4a2e], [box(2.8, 1.8, 0.1, 1.5, 8, 0), 0xc8413a], [box(2.8, 0.4, 0.14, 1.5, 8, 0), 0xf0c23a]], 32)
  private readonly lampposts = this.painted([[rod(0.14, 4.2, 5, 0, 2.1, 0), 0x2f3338], [box(0.9, 0.18, 0.9, 0, 4.95, 0), 0x2f3338]], 1200)
  private readonly lamp = new THREE.MeshStandardNodeMaterial({ color: 0xd8cfa8, roughness: 0.4, flatShading: true })
  private readonly lamps = this.mesh(box(0.6, 0.65, 0.6, 0, 4.55, 0), 1200, this.lamp, false)
  private readonly slabs = this.mesh(box(4.2, 0.18, 4.6), 7000, new THREE.MeshStandardNodeMaterial({ color: 0x8f8b84, roughness: 0.95 }), false)
  private readonly dummy = new THREE.Object3D()
  private readonly root = new THREE.Matrix4()
  private readonly matrix = new THREE.Matrix4()
  private readonly counts = new Map<THREE.InstancedMesh, number>()
  private readonly landlocked = new Set<THREE.InstancedMesh>()
  private readonly draped = new Set<THREE.InstancedMesh>()
  private readonly basis = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  private depth: (x: number, z: number) => number = () => 0
  private drawn = ''
  private drawnAt = 0
  private readonly tint = new THREE.Color()
  
  constructor(private readonly plot: number, view: ViewUniforms) {
    this.thatch.colorNode = mix(attribute('color', 'vec3'), vec3(0.92, 0.94, 0.98), view.winter.mul(smoothstep(0.2, 0.7, abs(normalWorld.y))))
    for (const style of HOUSE_STYLES) {
      this.shells.set(style, this.painted(PLANS[style].shell, MAX_HOUSES))
      this.roofs.set(style, this.mesh(paint(PLANS[style].roof), MAX_HOUSES, this.thatch, false))
    }
    this.crops.setColorAt(0, this.tint)
    for (const mesh of [this.wells, this.stalls, this.towers, this.woodpiles, this.fences, this.stacks, this.sacks, this.torches, this.lights, this.heaps, this.graves, this.forges, this.kilns, this.granaries, this.stumps, this.felled, this.beds, this.springs, this.cellars, this.grottoes, this.outcrops, this.pits, this.pans, this.thickets, this.cairns, this.leantos, this.bonfires, this.schools, this.halls, this.bathhouses, this.arches, this.slabs, this.fountains, this.flags, this.lampposts, this.lamps, this.barracks, this.drills, this.workshops, this.sewers]) {
      this.landlocked.add(mesh)
    }
    for (const mesh of [this.soil, this.crops, this.beds, this.slabs, this.sewers]) {
      this.draped.add(mesh)
    }
    this.soil.setColorAt(0, this.tint)
    this.rubble.setColorAt(0, this.tint)
    this.glass.emissive.set(0xffb45a)
    this.glow.add(...this.pool)
    this.lamp.emissive.set(0xffc46a)
  }
  
  update(life: Life, map: HeightMap, season: number, daylight: number, depth: (x: number, z: number) => number, sight: Sight): void {
    this.glass.emissiveIntensity = daylight < 0.6 ? (0.6 - daylight) * 9 : 0
    this.shine(sight, daylight)
    this.lamp.emissiveIntensity = daylight < 0.6 ? (0.6 - daylight) * 12 : 0
    const towns = life.people.settlements()
    const levels = towns.map(town => (!sight.sees(town, TOWN_REACH) ? 0 : sight.away(town, heightAt(map, town.x, town.z)) < DETAIL_RANGE ? 2 : 1))
    const view = `${Math.round(sight.x / 60)},${Math.round(sight.z / 60)},${Math.round(sight.radius / 60)}`
    const stamp = `${villageStamp(towns, { season, daylight, stumps: life.stumps().length, relics: life.people.relics().length }, levels, view)}|${towns.map(town => Math.round(heightAt(map, town.x, town.z))).join(',')}`
    if (stamp === this.drawn && performance.now() - this.drawnAt < STALE) {
      return
    }
    this.drawn = stamp
    this.drawnAt = performance.now()
    this.depth = depth
    this.counts.clear()
    this.glows = []
    life.stumps().filter(stump => sight.sees(stump, 40)).forEach(stump => {
      const turn = seedOf(stump.x, stump.z) * 6
      this.put(this.stumps, map, stump.x, stump.z, 0, turn)
      if (stump.age < 300) {
        this.put(this.felled, map, stump.x + Math.cos(turn) * 2.6, stump.z + Math.sin(turn) * 2.6, 0, turn)
      }
    })
    life.people.relics().filter(relic => sight.sees(relic, 40)).forEach(relic => {
      const style = houseStyle(relic, 0)
      const heading = relic.heading - Math.PI / 2
      this.put(this.shells.get(style)!, map, relic.x, relic.z, -0.3 - relic.age / 1500, heading, 1, Math.max(0.35, 1 - relic.age / 2600))
      if (relic.age > OVERGROWN) {
        this.put(this.thickets, map, relic.x + 2.5, relic.z - 2, -0.3, heading, Math.min(1.6, relic.age / 900))
      }
    })
    const crop = [0x6f9a3a, 0x9fb23c, 0xd9a83a, 0x8a7a5a][season]
    const beds = { ore: this.outcrops, clay: this.pits, salt: this.pans }
    for (const deposit of life.people.deposits()) {
      if (deposit.stock > 0 && sight.sees(deposit, 40)) {
        this.put(beds[deposit.kind], map, deposit.x, deposit.z, -0.1, seedOf(deposit.x, deposit.z) * 6, 0.7 + (deposit.stock / deposit.reserve) * 0.8)
      }
    }
    towns.forEach((town, index) => {
      const near = levels[index] === 2
      if (levels[index] === 0) {
        return
      }
      this.houses(town, map, near)
      if (near) {
        town.houses.forEach(house => this.glows.push({ x: house.x, y: heightAt(map, house.x, house.z) + 2.4, z: house.z, weight: 0.55 }))
        this.remains(town, map)
        this.square(town, map, daylight)
        this.plots(town, map)
      }
      this.civic(town, map)
      town.places?.forEach(place => {
        const mesh = place.kind === 'cave' ? this.grottoes : place.kind === 'ore' ? this.outcrops : this.cairns
        this.put(mesh, map, place.x, place.z, -0.3, seedOf(place.x, place.z) * 6)
      })
      town.shelters?.forEach(site => this.put(this.leantos, map, site.x, site.z, 0, seedOf(site.x, site.z) * 6))
      town.fields.forEach((field, i) => {
        const turn = (i % 3) * 0.3
        const patch = this.put(this.soil, map, field.x, field.z, 0.35, turn)
        if (patch >= 0) {
          this.soil.setColorAt(patch, this.tint.set(field.fallow ? 0x6f7a3c : 0xb09072).lerp(RICH, field.fallow ? 0 : (field.soil ?? 1)))
        }
        const ripe = field.crop ?? 0
        if (ripe > 0.02 && !field.fallow) {
          const at = this.put(this.crops, map, field.x, field.z, 0.05, turn, 1, 0.2 + ripe * 0.95)
          if (at >= 0) {
            this.crops.setColorAt(at, this.tint.set(crop).offsetHSL(0, 0, ((i % 5) - 2) * 0.025))
          }
        }
        if (near && i % 3 === 0) {
          this.fence(map, field.x, field.z, turn)
        }
        if (near && season >= 2 && i % 2 === 0) {
          this.put(this.stacks, map, field.x + Math.cos(turn) * 7.5, field.z + Math.sin(turn) * 7.5, 0, turn)
        }
      })
    })
    for (const mesh of this.group.children as THREE.InstancedMesh[]) {
      mesh.count = this.counts.get(mesh) ?? 0
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
    if (this.rubble.instanceColor) {
      this.rubble.instanceColor.needsUpdate = true
    }
    if (this.soil.instanceColor) {
      this.soil.instanceColor.needsUpdate = true
    }
    if (this.crops.instanceColor) {
      this.crops.instanceColor.needsUpdate = true
    }
  }
  
  private houses(town: Settlement, map: HeightMap, near: boolean): void {
    town.ruins?.forEach(ruin => {
      const at = this.put(this.rubble, map, ruin.x, ruin.z, -0.2, seedOf(ruin.x, ruin.z) * 6, 1, Math.max(0.3, 1 - ruin.age / 70))
      if (at >= 0) {
        this.rubble.setColorAt(at, this.tint.set(ruin.stone ? 0x9b948a : 0x6b4a2e))
      }
    })
    const carpentry = knows(town, 'woodwork')
    town.houses.forEach((house, i) => {
      const style = houseStyle(house, town.rank, carpentry, town.terrain, isDowntown(town, house))
      const plan = PLANS[style]
      const heading = house.heading - Math.PI / 2
      const lift = house.stilted ? 1.6 : -0.3
      if (house.stilted) {
        this.put(this.stilts, map, house.x, house.z, -0.6, heading)
      }
      if (house.built < 1) {
        this.put(this.woodpiles, map, house.x + Math.cos(heading) * 4.5, house.z + Math.sin(heading) * 4.5, 0, heading)
      }
      const stage = stageOf(house.built)
      if (stage === 'frame') {
        this.put(this.frames, map, house.x, house.z, -0.3, heading)
        return
      }
      const rise = stage === 'done' ? 1 : 0.35 + house.built * 0.7
      if (this.put(this.shells.get(style)!, map, house.x, house.z, lift, heading, 1, rise) < 0 || stage === 'walls') {
        return
      }
      if ((house.damage ?? 0) < 0.5) {
        this.put(this.roofs.get(style)!, map, house.x, house.z, lift, heading)
      }
      if ((house.fire ?? 0) > 0) {
        for (let k = 0; k < 3; k++) {
          const flicker = 1.4 + Math.sin(performance.now() * 0.015 + k * 2) * 0.4
          this.put(this.blazes, map, house.x + (k - 1) * 2, house.z + ((k % 2) - 0.5) * 2, plan.height, k, (house.fire ?? 0) * flicker + 0.4, 1.6)
        }
      }
      if (!near) {
        return
      }
      this.root.copy(this.dummy.matrix)
      for (const [x, y, z] of plan.windows) {
        this.opening(x, y, z)
      }
      if (i % 3 === 1) {
        const side = plan.width / 2 + 1.4
        this.put(this.woodpiles, map, house.x + Math.cos(heading) * side, house.z + Math.sin(heading) * side, 0, heading + Math.PI / 2)
      }
    })
  }
  
  private remains(town: Settlement, map: HeightMap): void {
    const axis = town.axis ?? 0
    const cos = Math.cos(axis)
    const sin = Math.sin(axis)
    const yard = graveyardOf(town)
    for (let i = 0; i < Math.min(40, town.graves ?? 0); i++) {
      const u = (i % 8) * 2.6
      const v = Math.floor(i / 8) * 3.4
      this.put(this.graves, map, yard.x + u * cos - v * sin, yard.z + u * sin + v * cos, 0, axis)
    }
    town.houses.forEach((house, i) => {
      if (i % 3 === 0 && house.built >= 1) {
        const back = house.heading + Math.PI
        this.put(this.heaps, map, house.x + Math.cos(back) * 5.5, house.z + Math.sin(back) * 5.5, -0.1, i)
      }
    })
  }
  
  private shine(sight: Sight, daylight: number): void {
    const dark = Math.min(1, Math.max(0, (0.6 - daylight) * 4))
    const half = this.plot / 2
    const near = this.glows
      .map(glow => ({ glow, distance: Math.hypot(glow.x - sight.eye.x, glow.z - sight.eye.z) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, LIGHT_POOL)
    this.pool.forEach((light, i) => {
      const pick = near[i]
      if (!pick || dark === 0) {
        light.intensity = 0
        return
      }
      light.position.set(pick.glow.x - half, pick.glow.y, pick.glow.z - half)
      light.intensity = dark * 7 * pick.glow.weight * (0.9 + Math.sin(performance.now() * 0.011 + i * 2.1) * 0.1)
    })
  }
  
  private square(town: Settlement, map: HeightMap, daylight: number): void {
    const around = (angle: number, reach: number) => ({ x: town.x + Math.cos(angle) * reach, z: town.z + Math.sin(angle) * reach })
    const turn = (town.axis ?? seedOf(town.x, town.z) * Math.PI * 2) + Math.PI / 4
    this.works(town, map, turn)
    const well = wellOf(town)
    const barn = around(turn + Math.PI / 2, 13)
    for (let i = 0; i < Math.min(14, Math.floor(town.food / 40)); i++) {
      this.put(this.sacks, map, barn.x + (i % 5) * 1.1 - 2.2, barn.z + Math.floor(i / 5) * 1.1, 0, i)
    }
    const yard = yardOf(town)
    for (let i = 0; i < Math.min(12, Math.floor(town.wood / 3)); i++) {
      this.put(this.woodpiles, map, yard.x + (i % 4) * 2.2 - 3.3, yard.z + Math.floor(i / 4) * 2, 0, turn)
    }
    if (Math.max(town.feast ?? 0, town.cheer ?? 0) > town.age) {
      this.put(this.bonfires, map, well.x + 6, well.z, 0, turn)
      this.glows.push({ x: well.x + 6, y: heightAt(map, well.x + 6, well.z) + 2.2, z: well.z, weight: 1 })
    }
    if (knows(town, 'well')) {
      this.put(this.wells, map, well.x, well.z, 0, turn)
    } else if (knows(town, 'spring')) {
      this.put(this.springs, map, well.x, well.z, 0, turn)
    }
    if (town.rank >= 1) {
      for (let i = 0; i < (town.hall || knows(town, 'market') ? 12 : 2 + town.rank); i++) {
        const bearing = turn + Math.PI / 2 + (i % 2) * Math.PI + (i > 1 ? 0.45 : -0.2)
        const spot = around(bearing, 12 + Math.floor(i / 6) * 4)
        this.put(this.stalls, map, spot.x, spot.z, 0, bearing + Math.PI / 2)
      }
    }
    if (town.rank >= 2) {
      const spot = around(turn + Math.PI, 13)
      this.put(this.towers, map, spot.x, spot.z, -0.3, turn)
    }
    for (let i = 0; i < 4; i++) {
      const spot = around(turn + (i * Math.PI) / 2, 16)
      this.put(this.torches, map, spot.x, spot.z, 0, 0)
      this.glows.push({ x: spot.x, y: heightAt(map, spot.x, spot.z) + 2.6, z: spot.z, weight: 1 })
      if (daylight < 0.55) {
        this.put(this.lights, map, spot.x, spot.z, 2.6, 0, 1, 0.9 + Math.sin(performance.now() * 0.02 + i) * 0.2)
      }
    }
  }
  
  private works(town: Settlement, map: HeightMap, turn: number): void {
    const axis = town.axis ?? 0
    const pen = penOf(town)
    const herds = knows(town, 'herding') || knows(town, 'cattle') || knows(town, 'horses') || knows(town, 'fowl')
    for (let side = 0; herds && side < 4; side++) {
      const angle = axis + (side * Math.PI) / 2
      for (const along of [-8, -4, 0, 4, 8]) {
        if (side !== 0 || along !== 0) {
          this.put(this.fences, map, pen.x + Math.cos(angle) * 10 - Math.sin(angle) * along, pen.z + Math.sin(angle) * 10 + Math.cos(angle) * along, 0, angle + Math.PI / 2)
        }
      }
    }
    if (herds) {
      this.put(this.stacks, map, pen.x + Math.cos(axis) * 6, pen.z + Math.sin(axis) * 6, 0, axis)
    }
    if (knows(town, 'metal')) {
      const forge = forgeOf(town)
      this.put(this.forges, map, forge.x, forge.z, -0.2, axis)
      this.put(this.lights, map, forge.x + Math.cos(axis) * 1.2, forge.z + Math.sin(axis) * 1.2, 1.2, 0)
    }
    if (knows(town, 'pottery')) {
      const kiln = kilnOf(town)
      this.put(this.kilns, map, kiln.x, kiln.z, -0.2, axis)
    }
    if (town.rank >= 1 && knows(town, 'preserving')) {
      const barn = { x: town.x + Math.cos(turn + Math.PI / 2) * 16, z: town.z + Math.sin(turn + Math.PI / 2) * 16 }
      this.put(this.granaries, map, barn.x, barn.z, -0.2, turn + Math.PI / 2)
    }
    if (town.houses.length > 18) {
      for (const house of town.houses.filter((_, i) => i % 14 === 9)) {
        this.put(this.wells, map, house.x + Math.cos(house.heading) * 4.5, house.z + Math.sin(house.heading) * 4.5, 0, house.heading)
      }
    }
  }
  
  private civic(town: Settlement, map: HeightMap): void {
    const axis = town.axis ?? 0
    const cos = Math.cos(axis)
    const sin = Math.sin(axis)
    const spot = (u: number, v: number) => ({ x: town.x + u * cos - v * sin, z: town.z + u * sin + v * cos })
    const buildings: [boolean, THREE.InstancedMesh, number, number][] = [[knows(town, 'school'), this.schools, 17, 0], [town.hall === true, this.halls, -19, 0], [knows(town, 'baths'), this.bathhouses, 0, -18]]
    for (const [built, mesh, u, v] of buildings) {
      if (built) {
        const at = spot(u, v)
        this.put(mesh, map, at.x, at.z, -0.2, axis)
      }
    }
    if (town.wheel && knows(town, 'watermill')) {
      this.put(this.waterwheels, map, town.wheel.x, town.wheel.z, -0.8, Math.atan2(town.z - town.wheel.z, town.x - town.wheel.x))
    }
    if (town.channel && town.channel.length > 1) {
      this.aqueduct(town.channel, map)
    }
    this.waterworks(town, map)
    if (garrison(town)) {
      const house = barracksOf(town)
      const yard = drillOf(town)
      this.put(this.barracks, map, house.x, house.z, -0.3, axis)
      this.put(this.drills, map, yard.x, yard.z, -0.2, axis)
    }
    if (workshop(town)) {
      const shed = workshopOf(town)
      this.put(this.workshops, map, shed.x, shed.z, -0.2, axis)
    }
    if (town.hall) {
      this.downtown(town, map, spot)
    }
    if (town.hall || knows(town, 'paving')) {
      for (const [from, to] of streetsOf(town)) {
        const length = Math.hypot(to.x - from.x, to.z - from.z)
        const heading = Math.atan2(to.z - from.z, to.x - from.x)
        for (let along = 2; along < length; along += 4.2) {
          const x = from.x + ((to.x - from.x) * along) / length
          const z = from.z + ((to.z - from.z) * along) / length
          if (town.houses.some(house => Math.abs(house.x - x) < 11 && Math.abs(house.z - z) < 11)) {
            this.put(this.slabs, map, x, z, 0.02, heading)
          }
        }
      }
    }
  }
  
  private waterworks(town: Settlement, map: HeightMap): void {
    const weir = town.weir
    if (weir) {
      const across = { x: Math.cos(weir.heading), z: Math.sin(weir.heading) }
      const flow = { x: -across.z, z: across.x }
      this.put(this.weirs, map, weir.x, weir.z, this.depth(weir.x, weir.z) - 0.8, weir.heading)
      for (const side of [1, -1]) {
        for (let along = -42; along <= 42; along += 6) {
          const reach = Array.from({ length: 20 }, (_, i) => i * 2).find(far => this.depth(weir.x + flow.x * along + across.x * far * side, weir.z + flow.z * along + across.z * far * side) < 0.1)
          if (reach !== undefined) {
            this.put(this.quays, map, weir.x + flow.x * along + across.x * reach * side, weir.z + flow.z * along + across.z * reach * side, -0.3, Math.atan2(flow.z, flow.x))
          }
        }
      }
    }
    if (town.sewer) {
      const from = wellOf(town)
      const length = Math.hypot(town.sewer.x - from.x, town.sewer.z - from.z)
      const heading = Math.atan2(town.sewer.z - from.z, town.sewer.x - from.x)
      for (let along = 6; along < length; along += 4.2) {
        const x = from.x + ((town.sewer.x - from.x) * along) / length
        const z = from.z + ((town.sewer.z - from.z) * along) / length
        if (!town.houses.some(house => Math.hypot(house.x - x, house.z - z) < 5)) {
          this.put(this.sewers, map, x, z, 0.03, heading)
        }
      }
    }
  }
  
  private downtown(town: Settlement, map: HeightMap, spot: (u: number, v: number) => { x: number; z: number }): void {
    const axis = town.axis ?? 0
    for (let u = -PLAZA; u <= PLAZA; u += 4.2) {
      for (let v = -PLAZA; v <= PLAZA; v += 4.6) {
        if (Math.hypot(u, v) <= PLAZA) {
          const at = spot(u, v)
          this.put(this.slabs, map, at.x, at.z, 0.05, axis)
        }
      }
    }
    this.put(this.fountains, map, town.x, town.z, -0.1, axis)
    for (const [u, v] of [[-15, -15], [-15, 15], [15, -15], [15, 15]]) {
      const at = spot(u, v)
      this.put(this.flags, map, at.x, at.z, -0.2, axis)
    }
    const free = (x: number, z: number) => !town.houses.some(house => Math.hypot(house.x - x, house.z - z) < 5)
    const near = (x: number, z: number) => town.houses.some(house => Math.abs(house.x - x) < 14 && Math.abs(house.z - z) < 14)
    const avenues = (town.quarters ?? []).map(quarter => [town, quarter] as const)
    for (const [from, to] of avenues) {
      const length = Math.hypot(to.x - from.x, to.z - from.z)
      const heading = Math.atan2(to.z - from.z, to.x - from.x)
      for (let along = PLAZA; along < length; along += 4.2) {
        const x = from.x + ((to.x - from.x) * along) / length
        const z = from.z + ((to.z - from.z) * along) / length
        if (free(x, z)) {
          this.put(this.slabs, map, x, z, 0.04, heading)
        }
      }
    }
    for (const [from, to, avenue] of [...streetsOf(town).map(([from, to]) => [from, to, false] as const), ...avenues.map(([from, to]) => [from, to, true] as const)]) {
      const length = Math.hypot(to.x - from.x, to.z - from.z)
      for (let along = LAMP_STEP; along < length; along += LAMP_STEP) {
        const x = from.x + ((to.x - from.x) * along) / length - ((to.z - from.z) * 3.4) / length
        const z = from.z + ((to.z - from.z) * along) / length + ((to.x - from.x) * 3.4) / length
        if (free(x, z) && (avenue || near(x, z))) {
          this.put(this.lampposts, map, x, z, -0.1, axis)
          this.put(this.lamps, map, x, z, -0.1, axis)
        }
      }
    }
  }
  
  private aqueduct(channel: readonly { x: number; z: number }[], map: HeightMap): void {
    const stops = walked(channel, 8)
    const source = channel[0]
    const end = channel[channel.length - 1]
    const from = heightAt(map, source.x, source.z) + SPAN
    const to = heightAt(map, end.x, end.z) + SPAN
    stops.forEach((stop, i) => {
      const next = stops[i + 1] ?? end
      const span = Math.hypot(next.x - stop.x, next.z - stop.z)
      const level = from + ((to - from) * i) / Math.max(1, stops.length - 1)
      const rise = (level - heightAt(map, stop.x, stop.z)) / SPAN
      this.put(this.arches, map, (stop.x + next.x) / 2, (stop.z + next.z) / 2, -0.4, Math.atan2(next.z - stop.z, next.x - stop.x), 1, Math.min(3, Math.max(SUNKEN, rise)), span / ARCH)
    })
  }
  
  private plots(town: Settlement, map: HeightMap): void {
    const axis = town.axis ?? 0
    town.gardens?.forEach(garden => {
      this.put(this.beds, map, garden.x, garden.z, 0, axis)
    })
    if (knows(town, 'cellar')) {
      town.houses.forEach((house, i) => {
        if (i % 6 === 2 && house.built >= 1) {
          const side = house.heading + Math.PI / 2
          this.put(this.cellars, map, house.x + Math.cos(side) * 6.5, house.z + Math.sin(side) * 6.5, -0.2, side)
        }
      })
    }
  }
  
  private fence(map: HeightMap, x: number, z: number, turn: number): void {
    for (let side = 0; side < 3; side++) {
      const angle = turn + (side * Math.PI) / 2
      for (const along of [-4, 0, 4]) {
        this.put(this.fences, map, x + Math.cos(angle) * 6.2 - Math.sin(angle) * along, z + Math.sin(angle) * 6.2 + Math.cos(angle) * along, 0, angle + Math.PI / 2)
      }
    }
  }
  
  private opening(x: number, y: number, z: number): void {
    const i = this.counts.get(this.windows) ?? 0
    if (i >= this.windows.instanceMatrix.count) {
      return
    }
    this.counts.set(this.windows, i + 1)
    this.windows.setMatrixAt(i, this.matrix.makeTranslation(x, y, z).premultiply(this.root))
  }
  
  private put(mesh: THREE.InstancedMesh, map: HeightMap, x: number, z: number, lift: number, heading: number, scale = 1, rise = 1, stretch = 1): number {
    const i = this.counts.get(mesh) ?? 0
    if (i >= mesh.instanceMatrix.count || (this.landlocked.has(mesh) && this.depth(x, z) > 0.1)) {
      return -1
    }
    this.counts.set(mesh, i + 1)
    this.dummy.position.set(x - this.plot / 2, heightAt(map, x, z) + lift, z - this.plot / 2)
    this.dummy.rotation.set(0, -heading, 0)
    if (this.draped.has(mesh)) {
      this.drape(map, x, z, heading)
    }
    this.dummy.scale.set(scale * stretch, scale * rise, scale)
    this.dummy.updateMatrix()
    mesh.setMatrixAt(i, this.dummy.matrix)
    return i
  }
  
  private drape(map: HeightMap, x: number, z: number, heading: number): void {
    const [forward, up, side] = this.basis
    const cos = Math.cos(heading)
    const sin = Math.sin(heading)
    const climb = (dx: number, dz: number) => (heightAt(map, x + dx * DRAPE, z + dz * DRAPE) - heightAt(map, x - dx * DRAPE, z - dz * DRAPE)) / (DRAPE * 2)
    forward.set(cos, climb(cos, sin), sin).normalize()
    side.set(-sin, climb(-sin, cos), cos).normalize()
    up.crossVectors(side, forward).normalize()
    side.crossVectors(forward, up)
    this.dummy.quaternion.setFromRotationMatrix(this.matrix.makeBasis(forward, up, side))
  }
  
  private painted(shapes: Shape[], count: number): THREE.InstancedMesh {
    return this.mesh(paint(shapes), count, this.material, false)
  }
  
  private mesh(geometry: THREE.BufferGeometry, count: number, material: THREE.Material, flat: boolean): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.count = 0
    mesh.castShadow = !flat
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.group.add(mesh)
    return mesh
  }
}
