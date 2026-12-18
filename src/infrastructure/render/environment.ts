import * as THREE from 'three/webgpu'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

export interface SkyState {
  daylight: number
  sunAngle: number
  cloud: number
  fog: number
  flash: number
}

export async function createEnvironment(scene: THREE.Scene, scale: number) {
  const sky = await new HDRLoader().loadAsync('assets/sky/day.hdr')
  sky.mapping = THREE.EquirectangularReflectionMapping
  scene.background = sky
  scene.environment = sky
  const sun = new THREE.DirectionalLight(0xfff0d8, 3)
  sun.castShadow = true
  sun.shadow.autoUpdate = false
  let shadowFrame = 0
  let shadowEvery = 4
  sun.shadow.mapSize.set(2048, 2048)
  const camera = sun.shadow.camera
  camera.left = -760 * scale
  camera.right = 760 * scale
  camera.top = 760 * scale
  camera.bottom = -760 * scale
  camera.near = 100
  camera.far = 2600 * scale
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 1.5
  const ambient = new THREE.HemisphereLight(0xbfd4ff, 0x5a4a38, 0.35)
  const fog = new THREE.Fog(0xaebdcc, 2200 * scale, 6000 * scale)
  scene.fog = fog
  const moon = new THREE.DirectionalLight(0x8fa8ff, 0)
  scene.add(sun, ambient, moon)
  const warm = new THREE.Color(0xff9a5a)
  const noon = new THREE.Color(0xfff2de)
  const haze = new THREE.Color(0xaebdcc)
  const night = new THREE.Color(0x0b1020)
  const stormy = new THREE.Color(0x59616b)
  const dayAmbient = new THREE.Color(0xbfd4ff)
  const nightAmbient = new THREE.Color(0x3b4f8c)
  const update = (state: SkyState) => {
    const { daylight, sunAngle, cloud, fog: mist, flash } = state
    const height = Math.max(0.12, daylight)
    if (shadowFrame++ % shadowEvery === 0) {
      sun.shadow.needsUpdate = true
    }
    sun.position.set(Math.cos(sunAngle) * 950, 130 + height * 520, Math.sin(sunAngle) * 650).multiplyScalar(scale)
    sun.color.copy(warm).lerp(noon, Math.min(1, daylight * 1.6))
    const dark = Math.min(1, Math.max(0, 1 - daylight * 2.2))
    sun.intensity = daylight * 4 * (1 - cloud * 0.8) + 0.3 * (1 - dark) + flash * 5
    moon.position.set(-sun.position.x, 400 * scale, -sun.position.z)
    moon.intensity = dark * 1.0 * (1 - cloud * 0.5)
    ambient.color.copy(dayAmbient).lerp(nightAmbient, dark)
    ambient.intensity = (0.3 + daylight * 0.1 + cloud * 0.2) * (1 - dark * 0.45) + flash * 2
    const brightness = 0.1 + daylight * (0.8 - cloud * 0.5) + flash
    scene.backgroundIntensity = brightness
    scene.environmentIntensity = brightness * 0.55 + 0.05
    scene.backgroundBlurriness = Math.min(0.5, cloud * 0.35 + mist * 0.4)
    fog.color.copy(haze).lerp(stormy, cloud * 0.55).lerp(night, 1 - Math.max(0.08, daylight * (1 - cloud * 0.3)))
    const thickness = Math.min(1, mist)
    fog.near = (2200 - thickness * 1600) * scale
    fog.far = (6000 - thickness * 3600) * scale
  }
  const setShadowEvery = (frames: number) => (shadowEvery = frames)
  return { update, setShadowEvery }
}
