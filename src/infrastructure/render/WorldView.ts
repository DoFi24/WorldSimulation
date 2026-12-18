import { sightOf, type Sight } from './sight'
import * as THREE from 'three/webgpu'
import { SUMMARY_FLOATS, type LandSummary } from '../../application/ports/SimulationEngine'
import type { ActiveEvent } from '../../domain/events/EventSystem'
import type { WeatherState } from '../../domain/events/Weather'
import type { Life } from '../../domain/life/Life'
import { DEFAULT_GRID, type GridSpec } from '../../domain/world/GridSpec'
import type { HeightMap, PlotPoint, Vec3 } from '../../domain/world/HeightMap'
import { Structures } from './structures'
import { AirData, createClouds } from './air'
import { Badges } from './badges'
import { createCamera } from './camera'
import { Crowd } from './crowd'
import { createCelestial } from './celestial'
import { Settlements } from './settlements'
import { Signs } from './signs'
import { Harbor } from './harbor'
import { CameraDirector } from './director'
import { Effects } from './effects'
import { createEnvironment } from './environment'
import { Herds } from './herds'
import { createPrecipitation } from './precipitation'
import { CellData, createPaintMap, createViewUniforms } from './shared'
import { createRealmMaps, RealmPainter } from './realm'
import { Panorama } from './panorama'
import { Story } from './story'
import { castFrom, metersPerPixel, shadowStride, shadowTier, type ShadowTier } from './budget'
import type { ChronicleEntry } from '../../domain/chronicle/Chronicle'
import { createTerrain } from './terrain'
import type { TiledSurface } from './tiledSurface'
import { Links } from './links'
import { Navigation } from './navigation'
import { loadTextures } from './textures'
import { createGrass } from './grass'
import { createLeaves } from './leaves'
import { createTrees } from './trees'
import { loadTreeShapes } from './treeModels'
import { Village } from './village'
import { createWalls } from './walls'
import { createWater } from './water'

const SMOKE_RANGE = 700
const REDRAW = 0.12
const SKIM_REDRAW = 0.6

export interface SceneFrame {
  chronicle?: boolean
  seconds: number
  shaking: number
  weather: WeatherState
  events: readonly ActiveEvent[]
  life: Life
  map: HeightMap
  summary: LandSummary | null
  wind: number
  season: number
  story: readonly ChronicleEntry[]
  year: number
  day: { phase: number; light: number }
  rain: number
  mist: number
}

export class WorldView {
  private sinceBuilt = 1
  private readonly raycaster = new THREE.Raycaster()
  private pixels = 3_000_000
  private director!: CameraDirector
  private navigation!: Navigation
  onMove: () => void = () => {}
  
  private surfaces: TiledSurface[] = []
  private links!: Links
  private signs!: Signs
  private realm!: RealmPainter
  private panorama!: Panorama
  private story!: Story
  private casters: THREE.Object3D[] = []
  private shadowTier: ShadowTier = 'detailed'
  private shadowEvery = 4
  private shadowFrames = 0
  private harbor!: Harbor
  
  private constructor(
    readonly device: GPUDevice,
    readonly cellBuffer: GPUBuffer,
    readonly airBuffer: GPUBuffer,
    private readonly renderer: THREE.WebGPURenderer,
    private readonly scene: THREE.Scene,
    private readonly rig: ReturnType<typeof createCamera>,
    private readonly cells: CellData,
    private readonly uniforms: ReturnType<typeof createViewUniforms>,
    private readonly environment: Awaited<ReturnType<typeof createEnvironment>>,
    private readonly precipitation: ReturnType<typeof createPrecipitation>,
    private readonly effects: Effects,
    private readonly structures: Structures,
    private readonly herds: Herds,
    private readonly crowd: Crowd,
    private readonly badges: Badges,
    private readonly village: Village,
    private readonly sliced: THREE.Group,
    private readonly trees: ReturnType<typeof createTrees>,
    private readonly celestial: ReturnType<typeof createCelestial>,
    private readonly settlements: Settlements,
    private readonly grass: ReturnType<typeof createGrass>,
    private readonly leaves: ReturnType<typeof createLeaves>,
  ) {}
  
  static async create(canvas: HTMLCanvasElement, grid: GridSpec): Promise<WorldView> {
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
    await renderer.init()
    const backend = renderer.backend as any
    if (!backend.isWebGPUBackend) {
      throw new Error('WebGPU unavailable')
    }
    renderer.shadowMap.enabled = true
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.9
    const scene = new THREE.Scene()
    const cells = new CellData(grid)
    const scale = cells.plot / (DEFAULT_GRID.size * DEFAULT_GRID.cellMeters)
    const rig = createCamera(canvas, scale)
    backend.createStorageAttribute(cells.attribute)
    const air = new AirData(cells.plot)
    backend.createStorageAttribute(air.attribute)
    const airBuffer: GPUBuffer = backend.get(air.attribute).buffer
    const uniforms = createViewUniforms()
    const [maps, environment, treeShapes] = await Promise.all([loadTextures(), createEnvironment(scene, scale), loadTreeShapes()])
    const walls = createWalls(cells, maps, uniforms)
    const precipitation = createPrecipitation(cells.plot, air)
    const effects = new Effects(cells.plot)
    const paint = createPaintMap()
    const realmMaps = createRealmMaps()
    const structures = new Structures(cells.plot, paint)
    const herds = new Herds(cells.plot)
    const crowd = new Crowd(cells.plot)
    const badges = new Badges(cells.plot)
    const village = new Village(cells.plot, uniforms)
    const settlements = new Settlements(cells.plot)
    const links = new Links(cells.plot)
    const celestial = createCelestial()
    const signs = new Signs(cells.plot)
    const harbor = new Harbor(cells.plot)
    const panorama = new Panorama(cells.plot)
    const story = new Story(cells.plot)
    scene.add(story.group, panorama.group, settlements.group, celestial.group, links.group, signs.group, harbor.group)
    const cellBuffer: GPUBuffer = backend.get(cells.attribute).buffer
    const trees = createTrees(cells, uniforms, backend, cellBuffer, treeShapes ?? undefined)
    const grass = createGrass(cells, uniforms, paint)
    const leaves = createLeaves(cells, uniforms)
    const surfaces = [createTerrain(cells, air, maps, uniforms, paint, realmMaps), createWater(cells, uniforms)]
    scene.add(...surfaces.map(surface => surface.group), trees.group, grass.group, leaves.group, walls.group, walls.sliced, createClouds(air, cells.plot, uniforms), precipitation.mesh, effects.group, structures.group, herds.group, crowd.group, badges.group, village.group, village.glow)
    const view = new WorldView(backend.device, cellBuffer, airBuffer, renderer, scene, rig, cells, uniforms, environment, precipitation, effects, structures, herds, crowd, badges, village, walls.sliced, trees, celestial, settlements, grass, leaves)
    view.surfaces = surfaces
    view.casters = [trees.group, crowd.group, herds.group, structures.group, village.group, harbor.group, settlements.group]
    view.realm = new RealmPainter(cells.plot, realmMaps)
    view.panorama = panorama
    view.story = story
    view.links = links
    view.signs = signs
    view.harbor = harbor
    view.director = new CameraDirector(rig)
    view.navigation = new Navigation(rig, canvas, cells.plot / 2, () => {
      view.director.cancel()
      view.onMove()
    })
    view.resize()
    await view.warmUp()
    window.addEventListener('resize', () => view.resize())
    return view
  }
  
  start(onFrame: (seconds: number) => void): void {
    let previous = performance.now()
    this.renderer.setAnimationLoop((now: number) => {
      const seconds = Math.min(0.1, Math.max(0, (now - previous) / 1000))
      previous = now
      onFrame(seconds)
    })
  }
  
  resize(): void {
    const area = Math.max(1, window.innerWidth * window.innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6, Math.sqrt(this.pixels / area)))
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
    this.rig.camera.aspect = window.innerWidth / window.innerHeight
    this.rig.camera.updateProjectionMatrix()
  }
  
  setQuality(pixels: number, shadowEvery: number): void {
    this.shadowEvery = shadowEvery
    this.environment.setShadowEvery(shadowEvery * shadowStride(this.shadowTier))
    if (pixels !== this.pixels) {
      this.pixels = pixels
      this.resize()
    }
  }
  
  private budgetShadows(): void {
    const camera = this.rig.camera
    const pixel = metersPerPixel(camera.position.distanceTo(this.rig.controls.target), camera.fov, window.innerHeight)
    const next = shadowTier(pixel, this.shadowTier)
    const changed = next !== this.shadowTier
    this.shadowTier = next
    if (changed || this.shadowFrames++ % 90 === 0) {
      castFrom(this.casters, next === 'detailed')
    }
    if (changed) {
      this.environment.setShadowEvery(this.shadowEvery * shadowStride(next))
    }
  }
  
  private async warmUp(): Promise<void> {
    const hidden: THREE.Object3D[] = []
    this.scene.traverse(object => {
      if (!object.visible) {
        hidden.push(object)
        object.visible = true
      }
    })
    await this.renderer.compileAsync(this.scene, this.rig.camera)
    hidden.forEach(object => (object.visible = false))
  }
  
  render(realSeconds: number, frame: SceneFrame): void {
    this.uniforms.time.value += realSeconds
    const sight = this.sight()
    const { phase, light: daylight } = frame.day
    const lit = Math.max(0, (daylight - 0.38) / 0.62)
    this.uniforms.daylight.value = lit
    this.uniforms.mist.value = frame.mist
    const { weather } = frame
    const windX = Math.cos(weather.windAngle) * weather.wind * frame.wind
    const windZ = Math.sin(weather.windAngle) * weather.wind * frame.wind
    this.effects.update(frame.seconds, { events: frame.events, map: frame.map, summary: frame.seconds > 0 ? frame.summary : null, windX, windZ, chimneys: frame.seconds > 0 ? this.chimneys(frame.life, daylight, frame.season, sight) : [], sight })
    this.environment.update({ daylight: lit, sunAngle: phase * Math.PI + 2.3, cloud: weather.cloud * 0.9, fog: Math.max(weather.fog, frame.mist * 0.85), flash: this.effects.flash })
    this.precipitation.update(frame.seconds, { windX, windZ })
    this.sinceBuilt += realSeconds
    if (this.sinceBuilt >= (frame.chronicle ? SKIM_REDRAW : REDRAW)) {
      this.sinceBuilt = 0
      this.structures.update(frame.life, frame.map, (x, z) => this.depth(frame.summary, x, z), sight)
      this.village.update(frame.life, frame.map, frame.season, daylight, (x, z) => this.depth(frame.summary, x, z), sight)
    }
    this.crowd.update(frame.seconds, frame.life.folk.residents(), frame.map, frame.season, sight)
    this.herds.update(frame.seconds, frame.life.animals(), frame.map, (x, z) => this.depth(frame.summary, x, z), sight)
    this.settlements.update(frame.seconds, frame.life, frame.map, daylight, sight)
    this.harbor.update(frame.seconds, frame.life, frame.map, (x, z) => this.depth(frame.summary, x, z), sight)
    this.links.update(realSeconds, frame.life, frame.map)
    this.realm.update(realSeconds, frame.life)
    this.panorama.update(realSeconds, frame.life, frame.map, this.uniforms.overview.value, this.rig.camera, { x: windX, z: windZ })
    this.shiftTo(this.uniforms.overview, Math.min(1, Math.max(0, (this.rig.camera.position.distanceTo(this.rig.controls.target) / this.cells.plot - 0.12) / 0.4)), realSeconds)
    this.celestial.update(daylight, frame.rain > 0.0003 && daylight > 0.8 && weather.cloud < 0.9 ? 1 : 0, realSeconds)
    this.shift(this.uniforms.autumn, frame.season === 2 ? 1 : 0, realSeconds)
    this.shift(this.uniforms.spring, frame.season === 0 ? 1 : 0, realSeconds)
    this.shift(this.uniforms.winter, frame.season === 3 ? 1 : 0, realSeconds)
    this.director.update(realSeconds)
    this.navigation.update(realSeconds)
    if (!this.director.riding()) {
      this.rig.controls.update()
    }
    this.badges.update(this.rig.camera, frame.life, frame.map)
    this.signs.update(this.rig.camera, frame.life, frame.map)
    this.story.update(this.rig.camera, frame.story, frame.year, frame.map, this.uniforms.overview.value)
    this.crowd.group.visible = !frame.chronicle
    this.herds.group.visible = !frame.chronicle
    this.badges.group.visible = !frame.chronicle
const camera = this.rig.camera
    const kept = camera.position.clone()
    if (frame.shaking > 0 && frame.seconds > 0) {
      const strength = frame.shaking * camera.position.distanceTo(this.rig.controls.target) * 0.006
      camera.position.x += (Math.random() - 0.5) * strength
      camera.position.y += (Math.random() - 0.5) * strength
    }
    this.trees.update(camera, this.rig.controls.target, frame.life.people.settlements().map(town => ({ x: town.x, z: town.z, radius: Math.min(240, 30 + town.houses.length * 1.6) })))
    this.grass.update(camera.position, this.rig.controls.target)
    this.leaves.update(camera.position, this.rig.controls.target, this.uniforms.autumn.value)
    this.surfaces.forEach(surface => surface.refine(camera.position))
    this.budgetShadows()
    this.renderer.render(this.scene, camera)
    camera.position.copy(kept)
  }
  
  private depth(summary: LandSummary | null, x: number, z: number): number {
    if (!summary) {
      return 0
    }
    const scale = summary.size / this.cells.plot
    const at = Math.min(summary.size - 1, Math.floor(z * scale)) * summary.size + Math.min(summary.size - 1, Math.floor(x * scale))
    return summary.data[at * SUMMARY_FLOATS + 1]
  }
  
  private shiftTo(uniform: { value: number }, target: number, seconds: number): void {
    uniform.value += (target - uniform.value) * Math.min(1, seconds * 3)
  }
  
  setLayer(index: number): void {
    this.uniforms.layer.value = index
    this.realm.setLayer(index)
  }
  
  private shift(uniform: { value: number }, target: number, seconds: number): void {
    uniform.value += (target - uniform.value) * Math.min(1, seconds * 0.5)
  }
  
  private sight(): Sight {
    const half = this.cells.plot / 2
    const camera = this.rig.camera
    const ahead = camera.getWorldDirection(new THREE.Vector3())
    return sightOf({ x: camera.position.x + half, y: camera.position.y, z: camera.position.z + half }, { x: ahead.x, y: ahead.y, z: ahead.z }, this.rig.controls.target.y, camera.fov, camera.aspect)
  }
  
  private chimneys(life: Life, daylight: number, season: number, sight: Sight): { x: number; z: number; dark: boolean }[] {
    const heating = daylight < 0.7 || season === 3
    const houses = life.houses().filter((house, i) => house.built >= 1 && (heating ? i % 2 === 0 : i % 11 === 0) && sight.sees(house, 20) && sight.away(house, 0) < SMOKE_RANGE).map(house => ({ x: house.x, z: house.z, dark: false }))
    const works = life.people.settlements().filter(town => town.tech >= 3).map(town => ({ x: town.x + 18, z: town.z - 14, dark: true }))
    return [...houses, ...works]
  }
  
  ride(rider: (() => { point: PlotPoint; height: number; heading: number; eye: number } | null) | null): void {
    const half = this.cells.plot / 2
    this.director.ride(
      rider &&
        (() => {
          const found = rider()
          if (!found) {
            return null
          }
          const { point, height, heading, eye } = found
          const dx = Math.cos(heading)
          const dz = Math.sin(heading)
          const at = new THREE.Vector3(point.x - half - dx * eye * 1.6, height + eye * 1.7, point.z - half - dz * eye * 1.6)
          return { eye: at, ahead: new THREE.Vector3(point.x - half + dx * 14, height + eye, point.z - half + dz * 14) }
        }),
    )
  }
  
  setLabels(enabled: boolean): void {
    this.badges.setEnabled(enabled)
  }
  
  altitude(): number {
    return this.rig.camera.position.distanceTo(this.rig.controls.target)
  }
  
  viewpoint(): PlotPoint {
    const half = this.cells.plot / 2
    return { x: this.rig.controls.target.x + half, z: this.rig.controls.target.z + half }
  }
  
  pan(right: number, down: number): void {
    this.navigation.drag(right, down)
  }
  
  follow(target: (() => { point: PlotPoint; height: number } | null) | null): void {
    const half = this.cells.plot / 2
    this.director.follow(
      target &&
        (() => {
          const found = target()
          return found ? new THREE.Vector3(found.point.x - half, found.height, found.point.z - half) : null
        }),
    )
  }
  
  pick(clientX: number, clientY: number): { origin: Vec3; direction: Vec3 } {
    const pointer = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1)
    this.raycaster.setFromCamera(pointer, this.rig.camera)
    const { origin, direction } = this.raycaster.ray
    const half = this.cells.plot / 2
    return { origin: { x: origin.x + half, y: origin.y, z: origin.z + half }, direction: { x: direction.x, y: direction.y, z: direction.z } }
  }
  
  showCursor(point: PlotPoint | null, radius: number, color: number): void {
    const half = this.cells.plot / 2
    this.uniforms.cursor.value.set(point ? point.x - half : 0, point ? point.z - half : 0, point ? radius : 0)
    this.uniforms.cursorColor.value.set(color)
  }
  
  setTreeThinning(enabled: boolean): void {
    this.trees.setThinning(enabled)
  }
  
  setLinks(visible: boolean): void {
    this.links.setEnabled(visible)
  }
  
  setClouds(visible: boolean): void {
    this.uniforms.cloudOpacity.value = visible ? 1 : 0
  }
  
  setOverlay(mode: number): void {
    this.uniforms.overlay.value = mode
  }
  
  setSlice(fraction: number): void {
    const active = fraction < 0.999
    const row = Math.round(Math.max(0.02, fraction) * (this.cells.size - 1))
    const z = (row + 0.5) * this.cells.cellMeters - this.cells.plot / 2
    this.uniforms.slice.value = active ? z : 100000
    this.uniforms.sliceRow.value = row
    this.sliced.visible = active
    this.sliced.position.z = z
  }
  
  clearEffects(): void {
    this.effects.clear()
  }
  
  photo(): Promise<Blob | null> {
    this.renderer.render(this.scene, this.rig.camera)
    return new Promise(resolve => this.renderer.domElement.toBlob(resolve, 'image/png'))
  }
  
  setCinema(enabled: boolean): void {
    this.director.setCinema(enabled)
  }
  
  focus(point: PlotPoint, height: number, distance?: number): void {
    const half = this.cells.plot / 2
    this.director.focus(point.x - half, height, point.z - half, distance)
  }
  
  resetCamera(): void {
    this.rig.camera.position.set(520, 620, 900).multiplyScalar(this.cells.plot / (DEFAULT_GRID.size * DEFAULT_GRID.cellMeters))
    this.rig.controls.target.set(0, 30, 0)
  }
}
