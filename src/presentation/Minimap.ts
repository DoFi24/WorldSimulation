import { SUMMARY_FLOATS } from '../application/ports/SimulationEngine'
import type { WorldSession } from '../application/WorldSession'
import type { PlotPoint } from '../domain/world/HeightMap'
import { element } from './dom'

const PIXELS = 128

export class Minimap {
  readonly root = element('section', { className: 'panel minimap' })
  private readonly canvas = element('canvas', { width: PIXELS, height: PIXELS, title: 'Щёлкните, чтобы перейти' })
  
  constructor(
    private readonly session: WorldSession,
    private readonly plot: number,
    onPick: (point: PlotPoint) => void,
  ) {
    this.root.append(this.canvas)
    this.canvas.addEventListener('pointerdown', event => {
      const bounds = this.canvas.getBoundingClientRect()
      onPick({ x: ((event.clientX - bounds.left) / bounds.width) * plot, z: ((event.clientY - bounds.top) / bounds.height) * plot })
    })
  }
  
  draw(focus: PlotPoint): void {
    const land = this.session.summary()
    if (!land) {
      return
    }
    const context = this.canvas.getContext('2d')!
    const image = context.createImageData(PIXELS, PIXELS)
    const ratio = land.size / PIXELS
    for (let z = 0; z < PIXELS; z++) {
      for (let x = 0; x < PIXELS; x++) {
        const i = (Math.floor(z * ratio) * land.size + Math.floor(x * ratio)) * SUMMARY_FLOATS
        const [height, water, lava, fire, grass, trees, snow] = land.data.subarray(i, i + 7)
        const shade = Math.min(1.25, 0.65 + height / 260)
        let color = [150, 125, 90]
        if (lava > 0.1 || fire > 0.2) {
          color = [240, 110, 30]
        } else if (water > 0.2) {
          color = [45, 105, 160]
        } else if (snow > 0.3) {
          color = [228, 234, 240]
        } else if (trees > 0.2) {
          color = [55, 105, 50]
        } else if (grass > 0.2) {
          color = [125, 165, 75]
        }
        const at = (z * PIXELS + x) * 4
        image.data.set([color[0] * shade, color[1] * shade, color[2] * shade, 255], at)
      }
    }
    context.putImageData(image, 0, 0)
    const scale = PIXELS / this.plot
    const dot = (point: PlotPoint, radius: number, fill: string) => {
      context.beginPath()
      context.arc(point.x * scale, point.z * scale, radius, 0, Math.PI * 2)
      context.fillStyle = fill
      context.fill()
      context.strokeStyle = '#101418'
      context.stroke()
    }
    this.session.life.people.settlements().forEach(town => dot(town, town.hall ? 6 : 3.5, town.hall ? '#ffd24a' : '#ff6a5a'))
    dot(focus, 2.5, '#ffffff')
  }
}
