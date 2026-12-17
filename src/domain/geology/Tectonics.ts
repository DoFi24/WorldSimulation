import type { EventId } from '../events/EventSystem'
import { StampMode, stampOf, type Stamp } from '../sim/Stamp'
import type { PlotPoint } from '../world/HeightMap'
import type { Random } from '../world/noise'

export interface Cause {
  id: EventId
  point: PlotPoint
  power: number
  reason: string
}

export interface GeologyFrame {
  stamps: Stamp[]
  events: Cause[]
}

interface Fault {
  from: PlotPoint
  to: PlotPoint
  stress: number
  limit: number
}

interface Volcano extends PlotPoint {
  pressure: number
  limit: number
}

const APART = 40

export class Tectonics {
  private faults: Fault[] = []
  private volcanoes: Volcano[] = []
  private sinceLift = 0
  
  constructor(
    private readonly random: Random,
    private readonly plotMeters: number,
  ) {}
  
  reset(vents: PlotPoint[]): void {
    const edge = () => this.plotMeters * (0.1 + this.random() * 0.8)
    this.faults = [0, 1].map(index => ({
      from: index === 0 ? { x: edge(), z: 0 } : { x: 0, z: edge() },
      to: index === 0 ? { x: edge(), z: this.plotMeters } : { x: this.plotMeters, z: edge() },
      stress: this.random() * 0.4,
      limit: 0.8 + this.random() * 0.5,
    }))
    this.volcanoes = []
    vents.forEach(vent => this.addVent(vent))
    this.sinceLift = 0
  }
  
  vents(): PlotPoint[] {
    return this.volcanoes.map(({ x, z }) => ({ x, z }))
  }
  
  addVent({ x, z }: PlotPoint): void {
    if (this.volcanoes.every(volcano => Math.hypot(volcano.x - x, volcano.z - z) >= APART)) {
      this.volcanoes.push({ x, z, pressure: this.random() * 0.4, limit: 0.85 + this.random() * 0.4 })
    }
  }
  
  removeVents(point: PlotPoint, radius: number): void {
    this.volcanoes = this.volcanoes.filter(volcano => Math.hypot(volcano.x - point.x, volcano.z - point.z) > radius)
  }
  
  nearestVent(point: PlotPoint): PlotPoint | null {
    const gap = (vent: PlotPoint) => Math.hypot(vent.x - point.x, vent.z - point.z)
    return this.vents().sort((a, b) => gap(a) - gap(b))[0] ?? null
  }
  
  advance(seconds: number, geologySpeed: number, disasterFrequency: number): GeologyFrame {
    const frame: GeologyFrame = { stamps: [], events: [] }
    this.lift(seconds, geologySpeed, frame)
    this.strain(seconds * disasterFrequency, frame)
    return frame
  }
  
  private lift(seconds: number, geologySpeed: number, frame: GeologyFrame): void {
    this.sinceLift += seconds * geologySpeed
    if (this.sinceLift < 1) {
      return
    }
    const amount = Math.min(this.sinceLift, 6)
    this.sinceLift = 0
    for (const fault of this.faults) {
      const point = this.along(fault, this.random())
      const side = this.normal(fault)
      frame.stamps.push(stampOf(StampMode.uplift, point.x + side.x * 70, point.z + side.z * 70, 90 + this.random() * 70, 0.0016 * amount))
      frame.stamps.push(stampOf(StampMode.sinkhole, point.x - side.x * 90, point.z - side.z * 90, 110, 0.0005 * amount))
    }
  }
  
  private strain(seconds: number, frame: GeologyFrame): void {
    for (const fault of this.faults) {
      fault.stress += seconds * 0.0016
      if (fault.stress < fault.limit) {
        continue
      }
      frame.events.push({ id: 'quake', point: this.along(fault, 0.15 + this.random() * 0.7), power: Math.min(1, fault.stress * 0.8), reason: 'Напряжение в разломе разрядилось' })
      fault.stress = 0
      fault.limit = 0.6 + this.random() * 0.7
    }
    for (const volcano of this.volcanoes) {
      volcano.pressure += seconds * 0.0045
      if (volcano.pressure < volcano.limit) {
        continue
      }
      frame.events.push({ id: 'eruption', point: { x: volcano.x, z: volcano.z }, power: Math.min(1, volcano.pressure * 0.8), reason: 'Давление магмы прорвало жерло' })
      volcano.pressure = 0
      volcano.limit = 0.7 + this.random() * 0.7
    }
  }
  
  private along(fault: Fault, t: number): PlotPoint {
    return { x: fault.from.x + (fault.to.x - fault.from.x) * t, z: fault.from.z + (fault.to.z - fault.from.z) * t }
  }
  
  private normal(fault: Fault): PlotPoint {
    const dx = fault.to.x - fault.from.x
    const dz = fault.to.z - fault.from.z
    const length = Math.hypot(dx, dz) || 1
    return { x: -dz / length, z: dx / length }
  }
}
