import type { Sight } from './sight'
import * as THREE from 'three/webgpu'
import type { ActiveEvent } from '../../domain/events/EventSystem'
import { heightAt, type HeightMap } from '../../domain/world/HeightMap'
import { SUMMARY_FLOATS, type LandSummary } from '../../application/ports/SimulationEngine'
import { Particles } from './particles'

export interface Atmosphere {
  events: readonly ActiveEvent[]
  map: HeightMap
  summary: LandSummary | null
  windX: number
  windZ: number
  chimneys: { x: number; z: number; dark: boolean }[]
  sight: Sight
}

export class Effects {
  readonly group = new THREE.Group()
  flash = 0
  private readonly smoke = new Particles(4200, false)
  private readonly glow = new Particles(1800, true)
  private readonly meteor = new THREE.Mesh(new THREE.IcosahedronGeometry(7, 1), new THREE.MeshBasicNodeMaterial({ color: 0xffb066 }))
  private readonly bolt = new THREE.Group()
  private boltAge = 1
  private readonly boltMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xdfe8ff })
  private readonly boltShape = new THREE.CylinderGeometry(0.9, 0.9, 1, 4)
  private readonly struck = new WeakSet<ActiveEvent>()
  
  constructor(private readonly plot: number) {
    this.meteor.visible = false
    this.bolt.visible = false
    this.group.add(this.smoke.mesh, this.glow.mesh, this.meteor, this.bolt)
  }
  
  clear(): void {
    this.smoke.clear()
    this.glow.clear()
    this.meteor.visible = false
    this.bolt.visible = false
  }
  
  update(seconds: number, atmosphere: Atmosphere): void {
    this.meteor.visible = false
    for (const event of atmosphere.events) {
      this.animate(event, atmosphere)
    }
    this.ambient(atmosphere)
    this.smokeFrom(atmosphere, seconds)
    this.boltAge += seconds
    this.bolt.visible = this.boltAge < 0.18
    this.flash = Math.max(0, this.flash - seconds * 5)
    this.smoke.update(seconds)
    this.glow.update(seconds)
  }
  
  private animate(event: ActiveEvent, atmosphere: Atmosphere): void {
    const half = this.plot / 2
    const x = event.x - half
    const z = event.z - half
    const ground = heightAt(atmosphere.map, event.x, event.z)
    const spread = (size: number) => (Math.random() - 0.5) * size
    const puff = (system: Particles, options: Partial<Parameters<Particles['emit']>[0]>) => {
      system.emit({ x, y: ground, z, vx: 0, vy: 0, vz: 0, size: 6, grow: 0, life: 1, gravity: 0, color: 0xffffff, alpha: 0.6, ...options })
    }
    if (event.id === 'eruption' && event.age < event.duration * 0.8) {
      puff(this.smoke, { x: x + spread(14), z: z + spread(14), vx: atmosphere.windX * 14 + spread(8), vy: 28 + Math.random() * 22, vz: atmosphere.windZ * 14 + spread(8), size: 14, grow: 9, life: 7, color: Math.random() < 0.5 ? 0x2b2624 : 0x4a4441, alpha: 0.75 })
      for (let i = 0; i < 4; i++) {
        puff(this.glow, { y: ground + 4, vx: spread(60), vy: 40 + Math.random() * 60, vz: spread(60), size: 3 + Math.random() * 4, life: 2.8, gravity: 45, color: 0xff6a14, alpha: 1 })
      }
    }
    if (event.id === 'meteor') {
      if (event.age < 1.4) {
        const left = 1 - event.age / 1.4
        this.meteor.visible = true
        this.meteor.position.set(x + left * 420, ground + left * 520, z - left * 260)
        for (let i = 0; i < 6; i++) {
          puff(this.glow, { x: this.meteor.position.x + spread(8), y: this.meteor.position.y + spread(8), z: this.meteor.position.z + spread(8), size: 12, grow: -6, life: 0.7, color: 0xff8a2a, alpha: 0.9 })
        }
      } else if (!this.struck.has(event)) {
        this.struck.add(event)
        this.flash = 1
        for (let i = 0; i < 260; i++) {
          const angle = Math.random() * Math.PI * 2
          const force = 20 + Math.random() * 90
          puff(i % 3 === 0 ? this.glow : this.smoke, { vx: Math.cos(angle) * force, vy: Math.random() * 90, vz: Math.sin(angle) * force, size: 8 + Math.random() * 12, grow: 10, life: 2 + Math.random() * 3, gravity: 18, color: i % 3 === 0 ? 0xffa040 : 0x6b5847, alpha: 0.85 })
        }
      }
    }
    if (event.id === 'tornado') {
      const travel = event.age * 14
      const wobble = Math.sin(event.age * 1.7) * 30
      const px = event.x + Math.cos(event.angle) * travel - Math.sin(event.angle) * wobble
      const pz = event.z + Math.sin(event.angle) * travel + Math.cos(event.angle) * wobble
      const base = heightAt(atmosphere.map, px, pz)
      for (let i = 0; i < 22; i++) {
        const level = Math.random()
        const angle = Math.random() * Math.PI * 2
        const radius = 4 + level * level * 48 * (0.6 + event.power * 0.6)
        puff(this.smoke, { x: px - half + Math.cos(angle) * radius, y: base + level * 170, z: pz - half + Math.sin(angle) * radius, vx: -Math.sin(angle) * radius * 2.6, vy: 12, vz: Math.cos(angle) * radius * 2.6, size: 8 + level * 20, life: 0.9, color: level < 0.2 ? 0x8a7256 : 0x8d9096, alpha: 0.5 })
      }
    }
    if (event.id === 'lightning' && !this.struck.has(event)) {
      this.struck.add(event)
      this.strike(x, ground, z)
    }
    if (event.id === 'geyser' && Math.sin(event.age * 2.2) > 0) {
      for (let i = 0; i < 5; i++) {
        puff(this.smoke, { vx: spread(10), vy: 45 + Math.random() * 30, vz: spread(10), size: 5, grow: 5, life: 2.4, gravity: 36, color: 0xdceefa, alpha: 0.8 })
      }
    }
    if (event.id === 'landslide' || event.id === 'sinkhole' || event.id === 'quake') {
      const size = event.id === 'quake' ? 320 : 70
      const px = event.x + spread(size)
      const pz = event.z + spread(size)
      puff(this.smoke, { x: px - half, y: heightAt(atmosphere.map, px, pz) + 2, z: pz - half, vy: 7, size: 12, grow: 9, life: 3, color: 0x9a846a, alpha: 0.5 })
    }
  }
  
  private ambient(atmosphere: Atmosphere): void {
    const half = this.plot / 2
    const summary = atmosphere.summary
    if (summary) {
      const meters = this.plot / summary.size
      const { sight } = atmosphere
      const first = (centre: number) => Math.max(0, Math.floor((centre - sight.radius) / meters))
      const last = (centre: number) => Math.min(summary.size - 1, Math.ceil((centre + sight.radius) / meters))
      const [x0, x1, z0, z1] = [first(sight.x), last(sight.x), first(sight.z), last(sight.z)]
      const share = ((x1 - x0 + 1) * (z1 - z0 + 1)) / (summary.size * summary.size)
      for (let i = 0; i < Math.max(60, Math.round(700 * share)); i++) {
        const cx = x0 + Math.floor(Math.random() * (x1 - x0 + 1))
        const cz = z0 + Math.floor(Math.random() * (z1 - z0 + 1))
        const at = (cz * summary.size + cx) * SUMMARY_FLOATS
        const [height, water, lava, fire] = summary.data.subarray(at, at + 4)
        const x = (cx + Math.random()) * meters - half
        const z = (cz + Math.random()) * meters - half
        const wind = { vx: atmosphere.windX * 10, vz: atmosphere.windZ * 10 }
        if (fire > 0.15) {
          this.glow.emit({ x, y: height + 2, z, ...wind, vy: 9, size: 6, grow: -2, life: 1.1, gravity: 0, color: 0xff6a10, alpha: 0.9 })
          this.smoke.emit({ x, y: height + 7, z, ...wind, vy: 13, size: 8, grow: 6, life: 5, gravity: 0, color: 0x3a3532, alpha: 0.45 })
        }
        if (lava > 0.2 && water > 0.05) {
          this.smoke.emit({ x, y: height + 1, z, ...wind, vy: 16, size: 9, grow: 7, life: 3.5, gravity: 0, color: 0xe8eef2, alpha: 0.6 })
        } else if (lava > 0.4 && Math.random() < 0.08) {
          this.glow.emit({ x, y: height + 1, z, ...wind, vy: 7, size: 2.5, grow: 0, life: 2, gravity: 0, color: 0xff8a20, alpha: 0.8 })
        }
      }
    }
  }
  
  private smokeFrom(atmosphere: Atmosphere, seconds: number): void {
    for (const chimney of atmosphere.chimneys) {
      if (Math.random() > seconds * (chimney.dark ? 1.6 : 0.5)) {
        continue
      }
      this.smoke.emit({
        x: chimney.x - this.plot / 2,
        y: heightAt(atmosphere.map, chimney.x, chimney.z) + (chimney.dark ? 16 : 6),
        z: chimney.z - this.plot / 2,
        vx: atmosphere.windX * 9,
        vy: 6,
        vz: atmosphere.windZ * 9,
        size: chimney.dark ? 3.5 : 2.5,
        grow: chimney.dark ? 2.2 : 1.5,
        life: chimney.dark ? 4 : 3,
        gravity: 0,
        color: chimney.dark ? 0x7a7674 : 0xd8d8dc,
        alpha: chimney.dark ? 0.35 : 0.4,
      })
    }
  }
  
  private strike(x: number, ground: number, z: number): void {
    this.bolt.clear()
    let from = new THREE.Vector3(x, ground, z)
    for (let i = 1; i <= 12; i++) {
      const to = new THREE.Vector3(x + (Math.random() - 0.5) * 34, ground + i * 28, z + (Math.random() - 0.5) * 34)
      const part = new THREE.Mesh(this.boltShape, this.boltMaterial)
      part.scale.y = from.distanceTo(to)
      part.position.copy(from).lerp(to, 0.5)
      part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
      this.bolt.add(part)
      from = to
    }
    this.boltAge = 0
    this.flash = 1
  }
}
