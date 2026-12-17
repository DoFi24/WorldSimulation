import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function createCamera(canvas: HTMLCanvasElement, scale: number) {
  const camera = new THREE.PerspectiveCamera(45, 1, 2, 12000)
  camera.position.set(520, 620, 900).multiplyScalar(scale)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 30, 0)
  controls.enableDamping = true
  controls.zoomToCursor = true
  controls.minDistance = 40
  controls.maxDistance = 2600 * scale
  controls.maxPolarAngle = Math.PI * 0.47
  controls.screenSpacePanning = false
  controls.mouseButtons = { LEFT: null as unknown as THREE.MOUSE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
  canvas.addEventListener(
    'pointerdown',
    event => {
      controls.mouseButtons.LEFT = event.altKey ? THREE.MOUSE.ROTATE : (null as unknown as THREE.MOUSE)
    },
    { capture: true },
  )
  canvas.addEventListener('contextmenu', event => event.preventDefault())
  return { camera, controls }
}
