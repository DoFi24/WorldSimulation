import * as THREE from 'three/webgpu'
import type { ChronicleEntry, Topic } from '../../domain/chronicle/Chronicle'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const POOL = 10
const SIZE = 0.05
const ICON = 128
const PERIOD = 2.6
const NEAR = 60

type Glyph = 'house' | 'walk' | 'empty' | 'swords' | 'cross' | 'bowl' | 'zigzag' | 'peak' | 'comet' | 'funnel' | 'wave' | 'flame' | 'dam' | 'canal'

const LOOKS: Partial<Record<Topic, [Glyph, string]>> = {
  founded: ['house', '#8be08a'],
  migration: ['walk', '#e9e29a'],
  abandoned: ['empty', '#b8b8b8'],
  conflict: ['swords', '#ff7466'],
  disease: ['cross', '#9bd45a'],
  hunger: ['bowl', '#f0a24a'],
  quake: ['zigzag', '#f0a24a'],
  eruption: ['peak', '#ff7a3a'],
  meteor: ['comet', '#ff9a5a'],
  tornado: ['funnel', '#cfd8ff'],
  tsunami: ['wave', '#7fc4ff'],
  flood: ['wave', '#7fc4ff'],
  wildfire: ['flame', '#ff6a3a'],
  dam: ['dam', '#d9c8a0'],
  canal: ['canal', '#8fd3ff'],
}

function draw(context: CanvasRenderingContext2D, glyph: Glyph): void {
  context.beginPath()
  switch (glyph) {
  case 'house':
    context.moveTo(34, 68)
    context.lineTo(64, 38)
    context.lineTo(94, 68)
    context.moveTo(42, 64)
    context.lineTo(42, 94)
    context.lineTo(86, 94)
    context.lineTo(86, 64)
    break
  case 'walk':
    context.moveTo(32, 64)
    context.lineTo(94, 64)
    context.moveTo(74, 44)
    context.lineTo(94, 64)
    context.lineTo(74, 84)
    break
  case 'empty':
    context.moveTo(34, 68)
    context.lineTo(64, 38)
    context.lineTo(94, 68)
    context.moveTo(42, 64)
    context.lineTo(42, 94)
    context.lineTo(86, 94)
    context.lineTo(86, 64)
    context.moveTo(30, 98)
    context.lineTo(98, 30)
    break
  case 'swords':
    context.moveTo(36, 36)
    context.lineTo(92, 92)
    context.moveTo(92, 36)
    context.lineTo(36, 92)
    context.moveTo(30, 52)
    context.lineTo(52, 30)
    context.moveTo(76, 30)
    context.lineTo(98, 52)
    break
  case 'cross':
    context.moveTo(64, 32)
    context.lineTo(64, 96)
    context.moveTo(32, 64)
    context.lineTo(96, 64)
    break
  case 'bowl':
    context.arc(64, 56, 32, 0.05 * Math.PI, 0.95 * Math.PI)
    context.moveTo(40, 94)
    context.lineTo(88, 94)
    break
  case 'zigzag':
    context.moveTo(28, 78)
    context.lineTo(46, 48)
    context.lineTo(60, 80)
    context.lineTo(76, 46)
    context.lineTo(98, 82)
    break
  case 'peak':
    context.moveTo(28, 96)
    context.lineTo(64, 52)
    context.lineTo(100, 96)
    context.moveTo(50, 40)
    context.lineTo(46, 24)
    context.moveTo(64, 36)
    context.lineTo(64, 18)
    context.moveTo(78, 40)
    context.lineTo(82, 24)
    break
  case 'comet':
    context.arc(86, 86, 14, 0, Math.PI * 2)
    context.moveTo(76, 76)
    context.lineTo(30, 30)
    context.moveTo(80, 70)
    context.lineTo(50, 28)
    context.moveTo(70, 80)
    context.lineTo(28, 50)
    break
  case 'funnel':
    context.moveTo(30, 36)
    context.lineTo(98, 36)
    context.moveTo(38, 54)
    context.lineTo(90, 54)
    context.moveTo(46, 72)
    context.lineTo(82, 72)
    context.moveTo(56, 90)
    context.lineTo(72, 90)
    break
  case 'wave':
    for (const row of [50, 76]) {
      context.moveTo(24, row)
      context.bezierCurveTo(40, row - 22, 52, row - 22, 64, row)
      context.bezierCurveTo(76, row + 22, 88, row + 22, 104, row)
    }
    break
  case 'flame':
    context.moveTo(64, 26)
    context.bezierCurveTo(96, 54, 98, 76, 84, 92)
    context.bezierCurveTo(74, 102, 54, 102, 44, 92)
    context.bezierCurveTo(30, 78, 38, 60, 52, 52)
    context.bezierCurveTo(52, 64, 58, 68, 62, 66)
    context.bezierCurveTo(70, 56, 60, 42, 64, 26)
    break
  case 'dam':
    context.moveTo(34, 38)
    context.lineTo(34, 92)
    context.moveTo(94, 38)
    context.lineTo(94, 92)
    context.moveTo(34, 58)
    context.lineTo(94, 58)
    context.moveTo(34, 76)
    context.lineTo(94, 76)
    break
  case 'canal':
    context.moveTo(40, 28)
    context.lineTo(40, 100)
    context.moveTo(88, 28)
    context.lineTo(88, 100)
    context.moveTo(64, 40)
    context.lineTo(64, 88)
    break
  }
  context.stroke()
}

function icon(glyph: Glyph, ink: string): THREE.SpriteNodeMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = ICON
  canvas.height = ICON
  const context = canvas.getContext('2d')!
  context.fillStyle = 'rgba(14, 18, 26, 0.78)'
  context.strokeStyle = ink
  context.lineWidth = 6
  context.beginPath()
  context.arc(64, 64, 58, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.lineWidth = 8
  context.lineCap = 'round'
  context.lineJoin = 'round'
  draw(context, glyph)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false, depthTest: false })
}

interface Slot {
  sprite: THREE.Sprite
  ring: THREE.Mesh
  beam: THREE.Mesh
}

export class Story {
  readonly group = new THREE.Group()
  private readonly slots: Slot[] = []
  private readonly icons = new Map<string, THREE.SpriteNodeMaterial>()
  private readonly color = new THREE.Color()
  
  constructor(private readonly plot: number) {
    const flat = new THREE.RingGeometry(0.86, 1, 48)
    flat.rotateX(-Math.PI / 2)
    const column = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true)
    column.translate(0, 0.5, 0)
    for (let i = 0; i < POOL; i++) {
      const sprite = new THREE.Sprite()
      sprite.renderOrder = 8
      const glow = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
      const ring = new THREE.Mesh(flat, glow())
      const beam = new THREE.Mesh(column, glow())
      ring.renderOrder = 7
      beam.renderOrder = 7
      ring.frustumCulled = false
      beam.frustumCulled = false
      this.slots.push({ sprite, ring, beam })
      this.group.add(sprite, ring, beam)
      sprite.visible = false
      ring.visible = false
      beam.visible = false
    }
  }
  
  update(camera: THREE.Camera, story: readonly ChronicleEntry[], year: number, map: HeightMap, overview: number): void {
    const shown = overview > 0.1 ? story.filter(entry => entry.point && LOOKS[entry.topic as Topic] && entry.year >= year - 1).slice(-POOL).reverse() : []
    const clock = performance.now() / 1000
    const placed: { x: number; z: number }[] = []
    this.slots.forEach((slot, i) => {
      const entry = shown[i]
      const visible = entry?.point !== undefined
      slot.sprite.visible = visible
      slot.ring.visible = visible
      slot.beam.visible = visible
      if (!entry?.point) {
        return
      }
      const stacked = placed.filter(spot => Math.hypot(spot.x - entry.point!.x, spot.z - entry.point!.z) < NEAR).length
      placed.push(entry.point)
      slot.ring.visible = stacked === 0
      slot.beam.visible = stacked === 0
      const [glyph, ink] = LOOKS[entry.topic as Topic]!
      const key = `${glyph}${ink}`
      const material = this.icons.get(key) ?? icon(glyph, ink)
      this.icons.set(key, material)
      slot.sprite.material = material
      const fresh = Math.max(0.3, 1 - i * 0.08)
      slot.sprite.material.opacity = fresh
      const x = entry.point.x - this.plot / 2
      const z = entry.point.z - this.plot / 2
      const ground = heightAt(map, entry.point.x, entry.point.z)
      const distance = Math.hypot(camera.position.x - x, camera.position.y - ground, camera.position.z - z)
      const unit = distance * SIZE
      slot.sprite.position.set(x, ground + unit * (1.9 + stacked * 1.1) + 8, z)
      slot.sprite.scale.set(unit, unit, 1)
      this.color.set(ink)
      const wave = ((clock / PERIOD + i * 0.19) % 1)
      const ring = slot.ring
      ring.position.set(x, ground + distance * 0.003 + 1, z)
      ring.scale.setScalar(unit * (0.4 + wave * 2.4))
      const ringMaterial = ring.material as THREE.MeshBasicNodeMaterial
      ringMaterial.color.copy(this.color)
      ringMaterial.opacity = (1 - wave) * 0.85 * fresh
      const beam = slot.beam
      beam.position.set(x, ground, z)
      beam.scale.set(unit * 0.07, unit * 1.9 + 8, unit * 0.07)
      const beamMaterial = beam.material as THREE.MeshBasicNodeMaterial
      beamMaterial.color.copy(this.color)
      beamMaterial.opacity = (0.35 + 0.2 * Math.sin(clock * 3 + i)) * fresh
    })
  }
}
