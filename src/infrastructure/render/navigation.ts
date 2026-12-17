import type { createCamera } from './camera'
import { isPanScroll, panStep } from './pan'

const KEY_SPEED = 0.9
const TURN_SPEED = 1.6

const MOVES: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}
const TURNS: Record<string, number> = { KeyQ: -1, KeyE: 1 }

export class Navigation {
  private readonly held = new Set<string>()
  
  constructor(
    private readonly rig: ReturnType<typeof createCamera>,
    canvas: HTMLCanvasElement,
    private readonly half: number,
    private readonly onMove: () => void,
  ) {
    canvas.addEventListener(
      'wheel',
      event => {
        if (!rig.controls.enabled || !isPanScroll(event)) {
          return
        }
        event.preventDefault()
        event.stopImmediatePropagation()
        this.drag(event.deltaX, event.deltaY)
      },
      { capture: true, passive: false },
    )
    window.addEventListener('keydown', event => {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement
      if (!typing && !event.metaKey && !event.ctrlKey && (event.code in MOVES || event.code in TURNS)) {
        event.preventDefault()
        this.held.add(event.code)
      }
    })
    window.addEventListener('keyup', event => this.held.delete(event.code))
    window.addEventListener('blur', () => this.held.clear())
  }
  
  drag(right: number, down: number): void {
    const { camera, controls } = this.rig
    if (!controls.enabled) {
      return
    }
    const perPixel = (2 * camera.position.distanceTo(controls.target) * Math.tan((camera.fov * Math.PI) / 360)) / window.innerHeight
    const offset = { x: camera.position.x - controls.target.x, z: camera.position.z - controls.target.z }
    this.shift(panStep(offset, right * perPixel, down * perPixel))
    this.onMove()
  }
  
  update(seconds: number): void {
    const { camera, controls } = this.rig
    if (!controls.enabled) {
      return
    }
    let right = 0
    let down = 0
    let turn = 0
    for (const code of this.held) {
      right += MOVES[code]?.[0] ?? 0
      down += MOVES[code]?.[1] ?? 0
      turn += TURNS[code] ?? 0
    }
    if (turn !== 0) {
      const offset = camera.position.clone().sub(controls.target)
      offset.applyAxisAngle(camera.up, turn * TURN_SPEED * seconds)
      camera.position.copy(controls.target).add(offset)
    }
    if (right !== 0 || down !== 0) {
      const reach = camera.position.distanceTo(controls.target) * KEY_SPEED * seconds
      const offset = { x: camera.position.x - controls.target.x, z: camera.position.z - controls.target.z }
      this.shift(panStep(offset, right * reach, down * reach))
      this.onMove()
    }
    this.confine()
  }
  
  private shift(step: { x: number; z: number }): void {
    const { camera, controls } = this.rig
    controls.target.x += step.x
    controls.target.z += step.z
    camera.position.x += step.x
    camera.position.z += step.z
    this.confine()
  }
  
  private confine(): void {
    const { camera, controls } = this.rig
    const x = Math.min(this.half, Math.max(-this.half, controls.target.x))
    const z = Math.min(this.half, Math.max(-this.half, controls.target.z))
    camera.position.x += x - controls.target.x
    camera.position.z += z - controls.target.z
    controls.target.x = x
    controls.target.z = z
  }
}
