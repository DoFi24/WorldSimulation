import type { Checkpoint, LandSummary, SimulationEngine } from '../../application/ports/SimulationEngine'
import { StampMode, type Stamp } from '../../domain/sim/Stamp'
import type { StepParams } from '../../domain/sim/StepParams'
import { CELL_FLOATS } from '../../domain/world/CellLayout'
import type { GridSpec } from '../../domain/world/GridSpec'
import air from './air.wgsl?raw'
import checkpointShader from './checkpoint.wgsl?raw'
import common from './common.wgsl?raw'
import land from './land.wgsl?raw'
import life from './life.wgsl?raw'
import stampShader from './stamps.wgsl?raw'
import summaryShader from './summary.wgsl?raw'
import water from './water.wgsl?raw'

const MAX_STAMPS = 64
const SUMMARY_SIZE = 256
const WATER_DT = 0.05
const PARAM_BYTES = 208
const PACKED_BYTES = 56
const AIR_SIZE = 128
const LEAST_WATER_SCALE = 0.2
const MOST_WATER_SCALE = 10
const BURN_STEP = 1
const MOST_BURNS = 24
const BURN_OFFSET = 100
const PASSES = ['applyStamps', 'prepareWater', 'waterFlux', 'waterMove', 'resolveWater', 'erode', 'slide', 'lavaFlow', 'atmosphere', 'seedClouds', 'climate', 'grow', 'burn'] as const

type PassName = (typeof PASSES)[number]

class GpuCheckpoint implements Checkpoint {
  constructor(
    readonly buffer: GPUBuffer,
    readonly air: GPUBuffer,
  ) {}
  
  release(): void {
    this.buffer.destroy()
    this.air.destroy()
  }
}

export class GpuSimulation implements SimulationEngine {
  maxSubsteps = 12
  private readonly buffers: GPUBuffer[]
  private readonly hydroBuffers: GPUBuffer[]
  private readonly airBuffers: GPUBuffer[]
  private air = 0
  private clock = 0
  private readonly bindGroups: GPUBindGroup[]
  private readonly pipelines = {} as Record<PassName, GPUComputePipeline>
  private readonly paramBuffer: GPUBuffer
  private readonly stampBuffer: GPUBuffer
  private readonly summaryBuffer: GPUBuffer
  private readonly summaryPipeline: GPUComputePipeline
  private readonly packPipeline: GPUComputePipeline
  private readonly unpackPipeline: GPUComputePipeline
  private readonly bytes: number
  private readonly count: number
  private current = 0
  private hydro = 0
  private frame = 0
  private climateSeconds = 0
  private growSeconds = 0
  private calendarSeconds = 0
  private waterScale = 1
  private burning = false
  
  constructor(
    private readonly device: GPUDevice,
    private readonly renderBuffer: GPUBuffer,
    private readonly airRenderBuffer: GPUBuffer,
    private readonly grid: GridSpec,
  ) {
    this.count = grid.size * grid.size
    this.bytes = this.count * CELL_FLOATS * 4
    const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
    const create = (size: number) => device.createBuffer({ size, usage: storage })
    this.buffers = [create(this.bytes), create(this.bytes)]
    this.hydroBuffers = [create(this.count * 16), create(this.count * 16)]
    this.airBuffers = [create(AIR_SIZE * AIR_SIZE * 16), create(AIR_SIZE * AIR_SIZE * 16)]
    const pipes = create(this.count * 16)
    this.paramBuffer = device.createBuffer({ size: PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    this.stampBuffer = device.createBuffer({ size: MAX_STAMPS * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    this.summaryBuffer = create(SUMMARY_SIZE * SUMMARY_SIZE * 64)
    const types: GPUBufferBindingType[] = ['uniform', 'uniform', 'read-only-storage', 'storage', 'storage', 'read-only-storage', 'storage', 'read-only-storage', 'storage']
    const layout = device.createBindGroupLayout({
      entries: types.map((type, binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type } })),
    })
    const module = device.createShaderModule({ code: [common, stampShader, water, land, air, life].join('\n') })
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] })
    for (const name of PASSES) {
      this.pipelines[name] = device.createComputePipeline({ layout: pipelineLayout, compute: { module, entryPoint: name } })
    }
    this.bindGroups = [0, 1, 2, 3, 4, 5, 6, 7].map(index => {
      const source = index >> 2
      const water = (index >> 1) & 1
      const sky = index & 1
      const buffers = [this.paramBuffer, this.stampBuffer, this.buffers[source], this.buffers[1 - source], pipes, this.hydroBuffers[water], this.hydroBuffers[1 - water], this.airBuffers[sky], this.airBuffers[1 - sky]]
      return device.createBindGroup({ layout, entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) })
    })
    const simple = (code: string, entryPoint: string) =>
      device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint } })
    this.summaryPipeline = simple(summaryShader, 'summarize')
    this.packPipeline = simple(checkpointShader, 'pack')
    this.unpackPipeline = simple(checkpointShader, 'unpack')
  }
  
  load(cells: Float32Array): void {
    for (const buffer of [...this.buffers, this.renderBuffer]) {
      this.device.queue.writeBuffer(buffer, 0, cells.buffer, cells.byteOffset, cells.byteLength)
    }
    const sky = new Float32Array(AIR_SIZE * AIR_SIZE * 4)
    for (let i = 0; i < sky.length; i += 4) {
      sky.set([0.03, 0, 12, 0], i)
    }
    for (const buffer of [...this.airBuffers, this.airRenderBuffer]) {
      this.device.queue.writeBuffer(buffer, 0, sky)
    }
    this.climateSeconds = 0
    this.growSeconds = 0
    this.calendarSeconds = 0
    this.waterScale = 1
    this.burning = false
  }
  
  step(params: StepParams, stamps: Stamp[]): void {
    const count = Math.min(stamps.length, MAX_STAMPS)
    const running = params.seconds > 0
    const substeps = running ? Math.min(this.maxSubsteps, Math.max(1, Math.round(params.seconds / 0.0056))) : 0
    this.frame++
    this.clock += params.seconds
    this.climateSeconds += params.seconds
    this.growSeconds += params.seconds
    this.calendarSeconds += params.calendar
    const phase = this.frame % 6
    const climate = phase === 0 && this.climateSeconds > 0
    const grow = phase === 3 && this.growSeconds > 0
    const slowSeconds = climate ? this.climateSeconds : grow ? this.growSeconds : 0
    if (climate) {
      const paced = this.climateSeconds * params.lifeSpeed
      this.waterScale = paced > 0 ? Math.min(MOST_WATER_SCALE, Math.max(LEAST_WATER_SCALE, this.calendarSeconds / paced)) : 1
      this.calendarSeconds = 0
    }
    const fast = params.seconds > 0.03
    this.writeParams(params, count, slowSeconds, substeps)
    this.writeStamps(stamps, count)
    if (running && (this.burning || count > 0)) {
      this.burn(Math.max(params.seconds * params.lifeSpeed, params.calendar))
    }
    const encoder = this.device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    if (count > 0) {
      this.run(pass, 'applyStamps', 'cells')
      if (stamps.some(stamp => stamp.mode === StampMode.cloud || stamp.mode === StampMode.vapor)) {
        this.run(pass, 'seedClouds', 'air')
      }
    }
    if (substeps > 0) {
      this.run(pass, 'prepareWater', 'water')
      for (let i = 0; i < substeps; i++) {
        this.run(pass, 'waterFlux', 'none')
        this.run(pass, 'waterMove', 'water')
      }
      this.run(pass, 'resolveWater', 'cells')
    }
    if (running && this.frame % 2 === 0) {
      this.run(pass, 'erode', 'cells')
    }
    if (running && (fast || this.frame % 2 === 1)) {
      this.run(pass, 'slide', 'cells')
    }
    if (running && (params.molten || this.frame % 8 === 1)) {
      this.run(pass, 'lavaFlow', 'cells')
    }
    if (climate) {
      this.run(pass, 'atmosphere', 'air')
      this.air = 1 - this.air
      this.run(pass, 'climate', 'cells')
      this.air = 1 - this.air
      this.climateSeconds = 0
    }
    if (grow) {
      this.run(pass, 'grow', 'cells')
      this.growSeconds = 0
    }
    pass.end()
    encoder.copyBufferToBuffer(this.buffers[this.current], 0, this.renderBuffer, 0, this.bytes)
    encoder.copyBufferToBuffer(this.airBuffers[this.air], 0, this.airRenderBuffer, 0, AIR_SIZE * AIR_SIZE * 16)
    this.device.queue.submit([encoder.finish()])
  }
  
  private burn(total: number): void {
    const rounds = Math.min(MOST_BURNS, Math.max(1, Math.ceil(total / BURN_STEP)))
    for (let round = 0; round < rounds; round++) {
      this.device.queue.writeBuffer(this.paramBuffer, BURN_OFFSET, new Float32Array([total / rounds, round]))
      const encoder = this.device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      this.run(pass, 'burn', 'cells')
      pass.end()
      this.device.queue.submit([encoder.finish()])
    }
  }
  
  checkpoint(): Checkpoint {
    const buffer = this.device.createBuffer({ size: this.count * PACKED_BYTES, usage: GPUBufferUsage.STORAGE })
    const encoder = this.device.createCommandEncoder()
    this.convert(encoder, this.packPipeline, buffer)
    const sky = this.device.createBuffer({ size: AIR_SIZE * AIR_SIZE * 16, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST })
    encoder.copyBufferToBuffer(this.airBuffers[this.air], 0, sky, 0, sky.size)
    this.device.queue.submit([encoder.finish()])
    return new GpuCheckpoint(buffer, sky)
  }
  
  restore(checkpoint: Checkpoint): void {
    const encoder = this.device.createCommandEncoder()
    const saved = checkpoint as GpuCheckpoint
    this.convert(encoder, this.unpackPipeline, saved.buffer)
    for (const buffer of [...this.airBuffers, this.airRenderBuffer]) {
      encoder.copyBufferToBuffer(saved.air, 0, buffer, 0, saved.air.size)
    }
    encoder.copyBufferToBuffer(this.buffers[this.current], 0, this.buffers[1 - this.current], 0, this.bytes)
    encoder.copyBufferToBuffer(this.buffers[this.current], 0, this.renderBuffer, 0, this.bytes)
    this.device.queue.submit([encoder.finish()])
  }
  
  async summary(): Promise<LandSummary> {
    const encoder = this.device.createCommandEncoder()
    this.dispatch(encoder, this.summaryPipeline, [this.buffers[this.current], this.summaryBuffer, this.airBuffers[this.air]], SUMMARY_SIZE / 8, SUMMARY_SIZE / 8)
    const data = await this.read(encoder, this.summaryBuffer, SUMMARY_SIZE * SUMMARY_SIZE * 64)
    this.burning = data.some((value, i) => i % 16 === 3 && value > 0)
    return { size: SUMMARY_SIZE, data }
  }
  
  private convert(encoder: GPUCommandEncoder, pipeline: GPUComputePipeline, packed: GPUBuffer): void {
    this.dispatch(encoder, pipeline, [this.buffers[this.current], packed], 64, Math.ceil(this.count / 4096))
  }
  
  private dispatch(encoder: GPUCommandEncoder, pipeline: GPUComputePipeline, buffers: GPUBuffer[], x: number, y: number): void {
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, this.device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) }))
    pass.dispatchWorkgroups(x, y)
    pass.end()
  }
  
  private async read(encoder: GPUCommandEncoder, source: GPUBuffer, bytes: number): Promise<Float32Array> {
    const staging = this.device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
    encoder.copyBufferToBuffer(source, 0, staging, 0, bytes)
    this.device.queue.submit([encoder.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const data = new Float32Array(staging.getMappedRange().slice(0))
    staging.destroy()
    return data
  }
  
  private run(pass: GPUComputePassEncoder, name: PassName, writes: 'cells' | 'water' | 'air' | 'none'): void {
    const groups = Math.ceil((name === 'atmosphere' || name === 'seedClouds' ? AIR_SIZE : this.grid.size) / 8)
    pass.setPipeline(this.pipelines[name])
    pass.setBindGroup(0, this.bindGroups[this.current * 4 + this.hydro * 2 + this.air])
    pass.dispatchWorkgroups(groups, groups)
    if (writes === 'cells') {
      this.current = 1 - this.current
    }
    if (writes === 'air') {
      this.air = 1 - this.air
    }
    if (writes === 'water') {
      this.hydro = 1 - this.hydro
    }
  }
  
  private writeParams(params: StepParams, stampCount: number, slowSeconds: number, substeps: number): void {
    const data = new ArrayBuffer(PARAM_BYTES)
    new Uint32Array(data, 0, 4).set([this.grid.size, stampCount, this.frame, 0])
    new Float32Array(data, 16).set([
      WATER_DT,
      this.grid.cellMeters,
      slowSeconds * params.lifeSpeed,
      this.waterScale,
      params.seaLevel,
      params.windX,
      params.windZ,
      params.baseTemperature,
      params.geologySpeed,
      params.seconds,
      params.shaking,
      substeps * WATER_DT * 2,
      params.evaporation,
      params.humidity,
      params.cloudWater,
      params.acidity,
      params.fertilization,
      params.light,
      AIR_SIZE,
      this.clock,
      params.daylight,
      0,
      0,
      0,
      ...params.sky,
    ])
    this.device.queue.writeBuffer(this.paramBuffer, 0, data)
  }
  
  private writeStamps(stamps: Stamp[], count: number): void {
    const data = new Float32Array(MAX_STAMPS * 8)
    for (let i = 0; i < count; i++) {
      const stamp = stamps[i]
      data.set([stamp.x, stamp.z, stamp.radius, stamp.amount, stamp.mode, stamp.startHeight, stamp.dirX, stamp.dirZ], i * 8)
    }
    this.device.queue.writeBuffer(this.stampBuffer, 0, data)
  }
}
