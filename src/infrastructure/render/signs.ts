import * as THREE from 'three/webgpu'
import type { Life } from '../../domain/life/Life'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'

const POOL = 6
const PLACES = 6
const PLACE_REACH = 260
const PLACE_HOVER = 7
const PLACE_SIZE = 0.1
const INKS = { danger: '#ff8a78', bounty: '#a6e68a' }
const HOVER = 34
const SIZE = 0.2
const WIDTH = 512
const HEIGHT = 96

function draw(text: string, ink = '#ffd24a'): THREE.SpriteNodeMaterial {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')!
  context.font = '700 52px system-ui, sans-serif'
  const width = Math.min(WIDTH - 8, context.measureText(text).width + 56)
  context.fillStyle = 'rgba(18, 22, 30, 0.85)'
  context.strokeStyle = ink
  context.lineWidth = 5
  context.beginPath()
  context.roundRect((WIDTH - width) / 2, 6, width, HEIGHT - 12, 18)
  context.fill()
  context.stroke()
  context.fillStyle = ink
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
  private readonly spots: THREE.Sprite[] = []

  constructor(private readonly plot: number) {
    for (let i = 0; i < POOL; i++) {
      const sprite = new THREE.Sprite()
      sprite.visible = false
      sprite.renderOrder = 10
      this.sprites.push(sprite)
      this.group.add(sprite)
    }
    for (let i = 0; i < PLACES; i++) {
      const sprite = new THREE.Sprite()
      sprite.visible = false
      sprite.renderOrder = 9
      this.spots.push(sprite)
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
    const seen = life.people.settlements()
      .flatMap(town => (town.haunts ?? []).filter(haunt => haunt.told))
      .map(haunt => ({ haunt, at: new THREE.Vector3(haunt.x - this.plot / 2, heightAt(map, haunt.x, haunt.z) + PLACE_HOVER, haunt.z - this.plot / 2) }))
      .map(item => ({ ...item, gap: item.at.distanceTo(camera.position) }))
      .filter(item => item.gap < PLACE_REACH)
      .sort((a, b) => a.gap - b.gap)
    this.spots.forEach((sprite, i) => {
      const item = seen[i]
      sprite.visible = item !== undefined
      if (!item) {
        return
      }
      const key = `${item.haunt.kind}|${item.haunt.name}`
      const material = this.materials.get(key) ?? draw(item.haunt.name, INKS[item.haunt.kind])
      this.materials.set(key, material)
      sprite.material = material
      sprite.position.copy(item.at)
      sprite.scale.set(item.gap * PLACE_SIZE, (item.gap * PLACE_SIZE * HEIGHT) / WIDTH, 1)
    })
  }
}
