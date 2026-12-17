import * as THREE from 'three/webgpu'
import { label, LABELS, type Label } from '../../domain/life/labels'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const POOL = 40
const REACH = 240

function draw(text: string): THREE.SpriteNodeMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const context = canvas.getContext('2d')!
  context.font = '600 34px system-ui, sans-serif'
  const width = context.measureText(text).width + 32
  context.fillStyle = 'rgba(18, 22, 30, 0.82)'
  context.beginPath()
  context.roundRect((256 - width) / 2, 6, width, 52, 14)
  context.fill()
  context.fillStyle = '#ffffff'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, 128, 33)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false })
}

export class Badges {
  readonly group = new THREE.Group()
  private readonly materials = new Map<Label, THREE.SpriteNodeMaterial>(LABELS.map(text => [text, draw(text)]))
  private readonly sprites: THREE.Sprite[] = []
  private enabled = true
  
  constructor(private readonly plot: number) {
    for (let i = 0; i < POOL; i++) {
      const sprite = new THREE.Sprite(this.materials.get(LABELS[0])!)
      sprite.visible = false
      this.sprites.push(sprite)
      this.group.add(sprite)
    }
  }
  
  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }
  
  update(camera: THREE.Camera, life: Life, map: HeightMap): void {
    const half = this.plot / 2
    const found: { x: number; y: number; z: number; text: Label; distance: number }[] = []
    const taken = new Set<string>()
    const consider = (x: number, z: number, lift: number, text: Label | null) => {
      if (!text) {
        return
      }
      const spot = `${text}:${Math.round(x / 14)}:${Math.round(z / 14)}`
      if (taken.has(spot)) {
        return
      }
      taken.add(spot)
      const y = heightAt(map, x, z) + lift
      const distance = Math.hypot(x - half - camera.position.x, y - camera.position.y, z - half - camera.position.z)
      if (distance < REACH && distance > 8) {
        found.push({ x: x - half, y, z: z - half, text, distance })
      }
    }
    if (this.enabled) {
      for (const animal of life.animals()) {
        if (animal.kind !== 'fish' && animal.kind !== 'bee') {
          consider(animal.x, animal.z, 5.5, label(animal))
        }
      }
      for (const person of life.folk.residents()) {
        consider(person.x, person.z, 4.5, person.state === 'flee' ? 'боится' : person.ill > 0 ? 'болен' : null)
      }
      found.sort((a, b) => a.distance - b.distance)
    }
    this.sprites.forEach((sprite, i) => {
      const badge = found[i]
      sprite.visible = badge !== undefined
      if (!badge) {
        return
      }
      sprite.material = this.materials.get(badge.text)!
      sprite.position.set(badge.x, badge.y, badge.z)
      const size = Math.min(1, badge.distance / 60)
      sprite.scale.set(10 * size, 2.5 * size, 1)
    })
  }
}
