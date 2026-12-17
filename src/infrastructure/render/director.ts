import * as THREE from 'three/webgpu'
import type { createCamera } from './camera'

export interface Ride {
  eye: THREE.Vector3
  ahead: THREE.Vector3
}

interface Flight {
  target: THREE.Vector3
  distance: number
  seconds: number
}

const OVERVIEW: Flight = { target: new THREE.Vector3(0, 30, 0), distance: 1150, seconds: 0 }

export class CameraDirector {
  private flight: Flight | null = null
  private cinema = false
  private quarry: (() => THREE.Vector3 | null) | null = null
  private rider: (() => Ride | null) | null = null
  private parked: { position: THREE.Vector3; target: THREE.Vector3 } | null = null
  
  constructor(private readonly rig: ReturnType<typeof createCamera>) {
    rig.controls.addEventListener('start', () => (this.flight = null))
  }
  
  setCinema(enabled: boolean): void {
    this.cinema = enabled
    this.rig.controls.autoRotate = enabled
    this.rig.controls.autoRotateSpeed = 0.6
    this.flight = enabled ? { ...OVERVIEW } : null
  }
  
  follow(quarry: (() => THREE.Vector3 | null) | null): void {
    this.quarry = quarry
    this.flight = null
  }
  
  ride(rider: (() => Ride | null) | null): void {
    const { camera, controls } = this.rig
    if (rider) {
      this.parked ??= { position: camera.position.clone(), target: controls.target.clone() }
      this.quarry = null
      this.flight = null
    } else if (this.parked) {
      camera.position.copy(this.parked.position)
      controls.target.copy(this.parked.target)
      this.parked = null
    }
    this.rider = rider
    controls.enabled = !rider
  }
  
  riding(): boolean {
    return this.rider !== null
  }
  
  cancel(): void {
    this.flight = null
  }
  
  focus(x: number, y: number, z: number, distance = 620): void {
    this.quarry = null
    this.flight = { target: new THREE.Vector3(x, y, z), distance, seconds: 0 }
  }
  
  update(seconds: number): void {
    if (this.rider) {
      const view = this.rider()
      if (!view) {
        this.ride(null)
        return
      }
      const blend = 1 - Math.exp(-seconds * 6)
      this.rig.camera.position.lerp(view.eye, blend)
      this.rig.controls.target.lerp(view.ahead, blend)
      this.rig.camera.lookAt(this.rig.controls.target)
      return
    }
    const prey = this.quarry?.()
    if (prey) {
      const { camera, controls } = this.rig
      const offset = camera.position.clone().sub(controls.target)
      const near = Math.min(offset.length(), offset.length() + (150 - offset.length()) * (1 - Math.exp(-seconds * 2)))
      controls.target.lerp(prey, 1 - Math.exp(-seconds * 3))
      camera.position.copy(controls.target).add(offset.setLength(near))
      return
    }
    const flight = this.flight
    if (!flight) {
      return
    }
    flight.seconds += seconds
    const { camera, controls } = this.rig
    const blend = 1 - Math.exp(-seconds * 1.8)
    const view = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    view.radius += (flight.distance - view.radius) * blend
    view.phi += (0.78 - view.phi) * blend
    controls.target.lerp(flight.target, blend)
    camera.position.setFromSpherical(view).add(controls.target)
    if (flight.seconds > 9) {
      this.flight = this.cinema && flight.distance < OVERVIEW.distance ? { ...OVERVIEW } : null
    }
  }
}
