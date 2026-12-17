import * as THREE from 'three/webgpu'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const POOL = 6
const HOVER = 34
const SIZE = 0.2
const WIDTH = 512
const HEIGHT = 96

function draw(text: string): THREE.SpriteNodeMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')!
  context.font = '700 52px system-ui, sans-serif'
  const width = Math.min(WIDTH - 8, context.measureText(text).width + 56)
  context.fillStyle = 'rgba(18, 22, 30, 0.85)'
  context.strokeStyle = '#ffd24a'
  context.lineWidth = 5
  context.beginPath()
  context.roundRect((WIDTH - width) / 2, 6, width, HEIGHT - 12, 18)
  context.fill()
  context.stroke()
  context.fillStyle = '#ffd24a'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, WIDTH / 2, HEIGHT / 2 + 2, width - 32)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false, depthTest: false })
}

export class Signs {
  readonly group = new THREE.Group()
  private readonly materials = new Map<string, THREE.SpriteNodeMaterial>()
  private readonly sprites: THREE.Sprite[] = []

  constructor(private readonly plot: number) {
    for (let i = 0; i < POOL; i++) {
      const sprite = new THREE.Sprite()
      sprite.visible = false
      sprite.renderOrder = 10
      this.sprites.push(sprite)
      this.group.add(sprite)
    }
  }

  update(camera: THREE.Camera, life: Life, map: HeightMap): void {
    const cities = life.people.settlements().filter(town => town.hall)
    this.sprites.forEach((sprite, i) => {
      const city = cities[i]
      sprite.visible = city !== undefined
      if (!city) {
        return
      }
      const text = `${city.port ? 'морской город' : 'город'} ${city.name}`
      const material = this.materials.get(text) ?? draw(text)
      this.materials.set(text, material)
      sprite.material = material
      sprite.position.set(city.x - this.plot / 2, heightAt(map, city.x, city.z) + HOVER, city.z - this.plot / 2)
      const distance = sprite.position.distanceTo(camera.position)
      sprite.scale.set(distance * SIZE, (distance * SIZE * HEIGHT) / WIDTH, 1)
    })
  }
}
