import { MINE_CUT } from '../domain/civilization/Civilization'
import { tornadoSite, TORNADO_REST, type Cell } from '../domain/climate/Storms'
import { SPELLS } from '../domain/climate/Spell'
import { describeMass, describeWind, massAt, packSky, pressureAt, Synoptic, windAt as skyWind, type SynopticFrame } from '../domain/climate/Synoptic'
import { fogChance, fogLevel } from '../domain/climate/MorningFog'
import { Yearbook, type YearLine } from '../domain/history/Yearbook'
import { Chronicle, type ChronicleEntry, type Topic } from '../domain/chronicle/Chronicle'
import { Narrator } from '../domain/chronicle/Narrator'
import { ClimateEpochs } from '../domain/climate/ClimateEpochs'
import { Director, type SkySample } from '../domain/events/Director'
import { Tectonics, type Cause } from '../domain/geology/Tectonics'
import { Gases, type GasSources } from '../domain/climate/Gases'
import { EventSystem, EVENTS, type EventId } from '../domain/events/EventSystem'
import { Weather, WEATHER, type WeatherKind } from '../domain/events/Weather'
import { SnapshotRing } from '../domain/history/SnapshotRing'
import { Life, type AnimalKind, type Land, type LandSample, type LifeState } from '../domain/life/Life'
import { StampMode, stampOf, type Stamp } from '../domain/sim/Stamp'
import { advanceCalendar, calendarInfo, DAY_SECONDS, dayInfo, OCTOBER_FIRST, tide, winterMoisture, YEAR_SECONDS, type CalendarInfo, type DayInfo } from '../domain/time/Calendar'
import { toolStamp, type Tool } from '../domain/tools/tools'
import { CELL_FLOATS, Field } from '../domain/world/CellLayout'
import type { GridSpec } from '../domain/world/GridSpec'
import { heightAt, type HeightMap, type PlotPoint } from '../domain/world/HeightMap'
import { RngHub } from '../domain/random/RngHub'
import { LIFE_YEAR } from '../domain/people/Folk'
import type { LifeReport } from '../domain/life/Life'
import { flowOf, PACES } from '../domain/time/pace'
import { pulseOf } from '../domain/storyteller/pulse'
import { Storyteller, type StoryState, type Temperament } from '../domain/storyteller/Storyteller'
import { worldOf } from '../domain/storyteller/worldOf'
import { presetById, type ClimateSettings } from '../domain/world/presets'
import { SUMMARY_FLOATS, type Checkpoint, type LandSummary, type SimulationEngine } from './ports/SimulationEngine'
import type { WorldGenerator } from './ports/WorldGenerator'

export interface BrushSetting {
  tool: Tool
  radius: number
  strength: number
}

export type LifeAction = 'release' | 'remove' | 'feed' | 'settle'

export interface WorldSettings extends ClimateSettings {
  geologySpeed: number
  disasterFrequency: number
  epochs: number
}

export interface Stats {
  water: number
  groundwater: number
  vapor: number
  rain: number
  co2: number
  aerosol: number
  green: number
  lava: number
  temperature: number
  animals: number
  wolves: number
  people: number
  houses: number
}

export interface WorldMemory {
  elapsed: number
  dayClock: number
  random?: Record<string, number>
  story?: StoryState
  vents?: { x: number; z: number }[]
  gases: { co2: number; aerosol: number }
  epochs: ReturnType<ClimateEpochs['snapshot']>
  life: LifeState
  chronicle: ChronicleEntry[]
  years?: YearLine[]
}

export interface HistoryPoint {
  label: string
  checkpoint: Checkpoint
  memory: WorldMemory
}

const HISTORY_SECONDS = 20
const CHRONICLE_FLOW = 3
const CHRONICLE_STEPS = 6
const CHRONICLE_BUDGET = 14
const ROOMY_SIZE = 768
const UNDO_DEPTH = 6
const PAST_DEPTH = 12
const BUSY_SKIES = 3
const MORNING = 20
const MOST_YEARS = 120
const IMPORTANT: Topic[] = ['founded', 'migration', 'abandoned']
const HUMDRUM = /праздник урожая|пробуют новое|Проводы зимы|осенний забой|засолили и завялили|Праздник воды|Выгон стад|первого снопа|Лесной праздник|Ярмарка/
const MOMENTOUS = /набег|большой город|великий город|поветрие|Мор в|Раскол/
const LIFE_STEP = 1
const STORM_GRID = 12
const USUAL_PERIL = 0.06
const LIFE_STEPS = 2

export class WorldSession {
  readonly chronicle = new Chronicle()
  readonly yearbook = new Yearbook()
  private bookedYear = 0
  readonly weather: Weather
  readonly events: EventSystem
  readonly life: Life
  readonly gases = new Gases()
  readonly epochs: ClimateEpochs
  private readonly tectonics: Tectonics
  private readonly director: Director
  private readonly narrator = new Narrator()
  private sinceDirector = 0
  private dayClock = 20
  private dayCounted = 0
  private misty = false
  private readonly fogRoll: () => number
  private synoptic: Synoptic
  private sensedAt = 0
  private stormClock = 0
  private dayCycle = true
  private lastWeather = 'clear'
  private sources: GasSources = { burning: 0, molten: 0, green: 0.5, eruptions: 0 }
  private readonly plotMeters: number
  private currentPreset = 'valley'
  private currentSeed = 1
  private time = { elapsed: OCTOBER_FIRST }
  private speed = flowOf('hour')
  private away = 0
  private journey: { until: number; former: number; started: number; people: number; towns: number; skills: number } | null = null
  private vigil = false
  private alert: { text: string; point?: PlotPoint } | null = null
  private world: WorldSettings = { ...presetById('valley').climate, geologySpeed: 1, disasterFrequency: 0.06, epochs: 1 }
  private stroke: { point: PlotPoint; startHeight: number; dirX: number; dirZ: number; used: boolean } | null = null
  private readonly undoStack: SnapshotRing<Checkpoint>
  private readonly past: SnapshotRing<HistoryPoint>
  private pending: Stamp[] = []
  private map: HeightMap
  private land: LandSummary | null = null
  private statistics: Stats[] = []
  private sinceCapture = 0
  private readonly chance: RngHub
  private owed = 0
  private readonly storyteller: Storyteller
  private molten = false
  private generation = 0
  private requests = 0
  
  constructor(
    private readonly engine: SimulationEngine,
    private readonly generator: WorldGenerator,
    private readonly grid: GridSpec,
    randomSeed = 1,
  ) {
    this.chance = new RngHub(randomSeed)
    this.plotMeters = grid.size * grid.cellMeters
    this.weather = new Weather()
    this.synoptic = Synoptic.from(this.chance.fork('synoptic'))
    this.events = new EventSystem(this.chance.fork('events'), this.plotMeters)
    this.life = new Life(this.chance.fork('town'), { wildlife: this.chance.fork('wildlife'), town: this.chance.fork('town'), folk: this.chance.fork('folk') })
    this.epochs = new ClimateEpochs(this.chance.fork('epochs'))
    this.fogRoll = this.chance.fork('fog')
    this.tectonics = new Tectonics(this.chance.fork('tectonics'), this.plotMeters)
    this.director = new Director(this.chance.fork('sky'), this.plotMeters)
    this.life.expanse(this.plotMeters)
    const spare = Math.min(1, (ROOMY_SIZE / grid.size) ** 2)
    this.undoStack = new SnapshotRing<Checkpoint>(Math.round(UNDO_DEPTH * spare), checkpoint => checkpoint.release())
    this.past = new SnapshotRing<HistoryPoint>(Math.round(PAST_DEPTH * spare), point => point.checkpoint.release())
    this.storyteller = new Storyteller(this.chance.fork('storyteller'))
    const size = Math.min(256, grid.size)
    this.map = { size, cellMeters: this.plotMeters / size, heights: new Float32Array(size * size) }
  }
  
  async create(presetId: string, seed: number): Promise<void> {
    const preset = presetById(presetId)
    const request = ++this.requests
    const cells = await this.generator.generate(preset.id, seed)
    if (request !== this.requests) {
      return
    }
    this.currentPreset = preset.id
    this.currentSeed = seed
    this.world = { ...this.world, ...preset.climate }
    this.time = { elapsed: OCTOBER_FIRST }
    this.chance.reseed(seed)
    this.synoptic = Synoptic.from(this.chance.fork('synoptic'))
    this.reset(cells)
    this.storyteller.awaken()
    this.tectonics.reset(preset.springs.filter(spring => spring.strength < 0).map(spring => ({ x: spring.u * this.plotMeters, z: spring.v * this.plotMeters })))
    this.note(`Появился новый мир: ${preset.title}`, 'world')
  }
  
  presetId = (): string => this.currentPreset
  seed = (): number => this.currentSeed
  calendar = (): CalendarInfo => calendarInfo(this.time)
  settings = (): WorldSettings => this.world
  currentSpeed = (): number => this.speed
  elapsed = (): number => this.time.elapsed
  inChronicle = (): boolean => this.pace()?.step != null
  visualSeason = (): number => (this.inChronicle() && this.pace()?.id === 'year' ? 1 : calendarInfo(this.time).seasonIndex)
  day = (): DayInfo => (this.dayCycle && !this.inChronicle() ? dayInfo(this.dayClock) : { phase: 0.25, light: 1 })
  private pace = () => PACES.find(pace => Math.abs(flowOf(pace.id) - this.speed) < 0.000001)
  mist = (): number => (this.inChronicle() || !this.dayCycle ? 0 : fogLevel(dayInfo(this.dayClock).phase, this.misty))
  private nextDay(): void {
    const day = Math.floor(this.dayClock / DAY_SECONDS)
    if (day === this.dayCounted) {
      return
    }
    this.dayCounted = day
    const weather = this.weather.state()
    this.misty = this.fogRoll() < fogChance(calendarInfo(this.time).seasonIndex, { cloud: weather.cloud, wind: weather.wind * this.world.wind, humidity: weather.humidity })
  }
  private hurried = (): boolean => this.speed >= flowOf('month') - 0.000001
  shownEvents = () => this.events.active().filter(event => event.id !== 'quake' || !this.hurried())
  private motion = (): number => (this.speed <= 0 ? 0 : this.inChronicle() ? CHRONICLE_FLOW : Math.max(1, this.speed))
  setDayCycle = (enabled: boolean): boolean => (this.dayCycle = enabled)
  heightMap = (): HeightMap => this.map
  stats = (): readonly Stats[] => this.statistics
  summary = (): LandSummary | null => this.land
  history = (): readonly HistoryPoint[] => this.past.items()
  sampleAt = (point: PlotPoint): LandSample | null => (this.land ? this.sample(this.land, point.x, point.z) : null)
  
  setSpeed(speed: number): void {
    const left = this.inChronicle()
    this.speed = speed
    if (left && !this.inChronicle() && this.away > 0) {
      this.life.folk.elapse(Math.min(MOST_YEARS, Math.round(this.away / LIFE_YEAR)))
      this.away = 0
    }
  }
  
  skip(years: number): void {
    const former = this.journey?.former ?? this.speed
    this.journey = { until: this.time.elapsed + years * YEAR_SECONDS, former, started: this.time.elapsed, ...this.tally() }
    this.setSpeed(flowOf('year'))
  }
  
  skipping = (): boolean => this.journey !== null
  journeyYears = (): { from: number; to: number } | null => (this.journey ? { from: this.journey.started / YEAR_SECONDS + 1, to: this.journey.until / YEAR_SECONDS + 1 } : null)
  setVigil = (enabled: boolean): boolean => (this.vigil = enabled)
  
  takeAlert(): { text: string; point?: PlotPoint } | null {
    const alert = this.alert
    this.alert = null
    return alert
  }
  
  private seasonal(info: CalendarInfo): CalendarInfo {
    return this.speed >= flowOf('year') - 0.000001 ? { ...info, temperatureShift: 0 } : info
  }
  
  private tally(): { people: number; towns: number; skills: number } {
    const towns = this.life.people.settlements()
    return { people: this.life.people.population(), towns: towns.length, skills: new Set(towns.flatMap(town => town.knowledge?.known ?? [])).size }
  }
  
  private arrive(): void {
    const journey = this.journey
    if (!journey) {
      return
    }
    this.journey = null
    this.setSpeed(journey.former)
    this.dayClock = (Math.floor(this.dayClock / DAY_SECONDS) + 1) * DAY_SECONDS + MORNING
    const now = this.tally()
    const years = Math.round((this.time.elapsed - journey.started) / YEAR_SECONDS)
    this.note(`Прошло ${years} лет: жителей ${journey.people} → ${now.people}, деревень ${journey.towns} → ${now.towns}, умений ${journey.skills} → ${now.skills}`, 'world')
  }
  
  temperament = (): Temperament => this.storyteller.temperament()
  tension = (): number => this.storyteller.tension()
  
  setTemperament(temperament: Temperament): void {
    this.storyteller.choose(temperament)
  }
  
  private narrateFate(seconds: number): void {
    const towns = this.life.people.settlements()
    const calendar = calendarInfo(this.time)
    const pulse = pulseOf(towns, calendar.year, calendar.seasonIndex, this.life.ecosystem.count('wolf'))
    const world = worldOf(this.life, {
      disaster: (id, point, power) => {
        if (this.events.active().length < BUSY_SKIES) {
          this.events.trigger(id, point, power)
        }
      },
      weather: (kind, lasting) => this.weather.spell(kind, lasting),
    })
    const fate = this.storyteller.advance(seconds, pulse, world, this.world.disasterFrequency / USUAL_PERIL)
    if (fate) {
      this.note(fate.headline, fate.topic, fate.point, fate.because, fate.saga)
    }
  }
  
  updateSettings(patch: Partial<WorldSettings>): void {
    this.world = { ...this.world, ...patch }
  }
  
  forceWeather(kind: WeatherKind | null): void {
    this.weather.force(kind)
    if (kind !== null) {
      this.note(`Погода: ${WEATHER[kind].title}`, kind === 'storm' || kind === 'drought' ? kind : 'world')
    }
  }
  
  inhabit(action: LifeAction, kind: AnimalKind, point: PlotPoint, radius: number): string | null {
    switch (action) {
      case 'release':
        this.life.ecosystem.release(kind, point)
        return null
      case 'remove': {
        const gone = this.life.ecosystem.remove(point, radius) > 0
        return this.life.dismiss(point, radius) || gone ? null : 'Здесь никого нет'
      }
      case 'feed':
        this.life.ecosystem.scatter(point)
        return null
      case 'settle': {
        const name = this.life.welcome(point)
        return name ? `Новый житель поселения «${name}»` : 'Поселений пока нет'
      }
    }
  }
  
  trigger(id: EventId, point: PlotPoint, power: number): boolean {
    const site = id === 'eruption' ? this.tectonics.nearestVent(point) : point
    if (!site) {
      return false
    }
    this.events.trigger(id, site, power)
    this.announce(id, site)
    return true
  }
  
  beginStroke(point: PlotPoint): void {
    this.stroke = { point, startHeight: heightAt(this.map, point.x, point.z), dirX: 1, dirZ: 0, used: false }
    this.undoStack.push(this.engine.checkpoint())
  }
  
  moveStroke(point: PlotPoint): void {
    if (!this.stroke) {
      return
    }
    const dx = point.x - this.stroke.point.x
    const dz = point.z - this.stroke.point.z
    const length = Math.hypot(dx, dz)
    if (length > 0.5) {
      this.stroke.dirX = dx / length
      this.stroke.dirZ = dz / length
    }
    this.stroke.point = point
  }
  
  endStroke(): void {
    this.stroke = null
  }
  
  undo(): boolean {
    const checkpoint = this.undoStack.pop()
    if (!checkpoint) {
      return false
    }
    this.engine.restore(checkpoint)
    checkpoint.release()
    return true
  }
  
  tick(realSeconds: number, brush: BrushSetting): { shaking: number; seconds: number } {
    const real = Math.min(realSeconds, 0.05)
    const seconds = real * this.motion()
    const began = this.time.elapsed
    const stamps: Stamp[] = this.pending.splice(0, 40)
    let shaking = 0
    if (seconds > 0) {
      this.dayClock += seconds
      this.nextDay()
      const { light, phase } = this.day()
      this.life.setNight(light < 0.55)
      this.life.setMoment(light < 0.55 ? undefined : phase < 0.12 ? 'morning' : phase > 0.4 && phase < 0.52 ? 'evening' : undefined)
      const step = this.pace()?.step
      if (step) {
        this.leap(real * this.speed, step, stamps)
      } else {
        const calendar = real * this.speed
        this.time = advanceCalendar(this.time, calendar)
        this.life.ecosystem.setSeason(calendarInfo(this.time).seasonIndex)
        this.weather.advance(seconds)
        this.moveLife(seconds)
        this.watchWeather()
        this.narrateFate(calendar)
        this.drive(calendar, stamps)
      }
      this.events.face(this.life.people.coast() ?? 'south')
      const frame = this.events.advance(seconds)
      if (!this.inChronicle()) {
        stamps.push(...frame.stamps)
      }
      frame.impacts.forEach(impact => this.life.impact(impact))
      shaking = frame.shaking
    }
    const stroke = this.stroke
    if (stroke && seconds > 0) {
      this.life.startle(stroke.point, brush.radius)
    }
    if (stroke && !(brush.tool.once && stroke.used)) {
      stroke.used = true
      if (brush.tool.mode === StampMode.vent) {
        this.tectonics.addVent(stroke.point)
      } else if (brush.tool.mode === StampMode.plug) {
        this.tectonics.removeVents(stroke.point, brush.radius)
      }
      stamps.unshift(
        toolStamp(brush.tool, {
          x: stroke.point.x,
          z: stroke.point.z,
          radius: brush.radius,
          strength: brush.strength,
          startHeight: stroke.startHeight,
          seconds: real,
          dirX: stroke.dirX,
          dirZ: stroke.dirZ,
        }),
      )
    }
    const weather = this.weather.state()
    const calendar = this.seasonal(calendarInfo(this.time))
    if (seconds > 0) {
      this.gases.advance(real * this.speed, { ...this.sources, eruptions: this.events.active().filter(event => event.id === 'eruption').length, industry: this.life.people.industry() })
    }
    const air = this.gases.effects()
    const epoch = this.epochs.shift()
    const spell = SPELLS[this.life.people.spell()]
    const moisture = (0.6 + Math.min(this.world.rainfall, 2) * 0.4) * epoch.humidity * spell.humidity
    const sky = this.skyFrame()
    const held = this.weather.overridden()
    this.engine.step(
      {
        seconds,
        calendar: Math.max(0, this.time.elapsed - began),
        evaporation: weather.evaporation,
        humidity: held ? weather.humidity * moisture : moisture * winterMoisture(calendar),
        cloudWater: held ? weather.cloudWater * Math.min(this.world.rainfall, 2) : 0,
        acidity: air.acidity,
        fertilization: air.fertilization,
        light: air.light,
        seaLevel: this.world.seaLevel > 0 ? Math.max(1, this.world.seaLevel + epoch.sea + tide(this.time.elapsed)) : 0,
        windX: held ? Math.cos(weather.windAngle) * weather.wind * this.world.wind : sky.wind.x,
        windZ: held ? Math.sin(weather.windAngle) * weather.wind * this.world.wind : sky.wind.z,
        baseTemperature: this.world.baseTemperature + calendar.temperatureShift + air.temperature + epoch.temperature + spell.temperature,
        geologySpeed: this.world.geologySpeed * (this.inChronicle() ? 5 : 1),
        lifeSpeed: this.inChronicle() ? 4 : 1,
        shaking,
        daylight: this.day().light,
        sky: packSky(sky, held),
        molten: this.molten || stamps.some(stamp => stamp.mode === StampMode.lava || stamp.mode === StampMode.vent),
      },
      stamps,
    )
    return { shaking: this.hurried() ? 0 : shaking, seconds }
  }
  
  private leap(calendar: number, step: number, stamps: Stamp[]): void {
    this.owed += calendar
    const started = performance.now()
    for (let done = 0; done < CHRONICLE_STEPS && this.owed >= step && performance.now() - started < CHRONICLE_BUDGET; done++) {
      this.owed -= step
      this.time = advanceCalendar(this.time, step)
      this.away += step
      this.weather.advance(step)
      this.drive(step, stamps)
      this.narrateFate(step)
      if (this.land) {
        this.absorb(this.life.chronicle(step, this.ground(this.land)))
      }
      if (this.journey && this.time.elapsed >= this.journey.until) {
        this.arrive()
        this.owed = 0
        return
      }
      if (!this.inChronicle()) {
        this.owed = 0
        return
      }
    }
    this.owed = Math.min(this.owed, step * CHRONICLE_STEPS)
  }
  
  private ground(land: LandSummary): Land {
    const { windAngle, wind } = this.weather.state()
    const strength = wind * this.world.wind
    return { plotMeters: this.plotMeters, rain: this.weather.state().rain, season: calendarInfo(this.time).seasonIndex, sample: (x, z) => this.sample(land, x, z), wind: { x: Math.cos(windAngle) * strength, z: Math.sin(windAngle) * strength } }
  }
  
  private moveLife(seconds: number): void {
    const land = this.land
    if (land) {
      this.life.move(seconds, this.ground(land))
    }
  }
  
  async observe(elapsedSeconds: number): Promise<void> {
    const generation = this.generation
    const land = await this.engine.summary()
    if (generation !== this.generation) {
      return
    }
    this.land = land
    this.updateHeights(land)
    const activity = elapsedSeconds * this.motion()
    if (activity <= 0) {
      return
    }
    if (!this.inChronicle()) {
      this.owed = Math.min(this.owed + activity, LIFE_STEP * LIFE_STEPS)
      while (this.owed >= LIFE_STEP) {
        this.owed -= LIFE_STEP
        this.live(land)
      }
    }
    this.record(land)
    this.sense(land)
    if (!this.inChronicle()) {
      this.narrate()
    }
    this.sinceCapture += elapsedSeconds
    if (this.sinceCapture >= HISTORY_SECONDS) {
      this.capture()
    }
  }
  
  private live(land: LandSummary): void {
    this.absorb(this.life.advance(LIFE_STEP, this.ground(land), (LIFE_STEP * this.speed) / this.motion()))
  }
  
  private absorb(report: LifeReport): void {
    report.news.filter(item => !this.inChronicle() || !HUMDRUM.test(item.text)).forEach(item => this.note(item.text, item.topic, item.point))
    const touch = (points: { x: number; z: number }[], mode: Stamp['mode'], radius: number, amount: number) => {
      points.slice(0, 6).forEach(point => this.pending.push(stampOf(mode, point.x, point.z, radius, amount)))
    }
    touch(report.dams, StampMode.soil, 6, 0.9)
    touch(report.doused, StampMode.water, 12, 0.25)
    touch(report.grazed, StampMode.graze, 6, 0.25)
    touch(report.fertilized, StampMode.grass, 5, 0.5)
    touch(report.seeded, StampMode.grass, 8, 0.3)
    touch(report.felled, StampMode.fell, 12, 1)
    touch(report.ploughed, StampMode.fell, 10, 1)
    touch(report.ploughed, StampMode.graze, 9, 1)
    report.levees.forEach(levee => this.pending.push({ ...stampOf(StampMode.level, levee.x, levee.z, 5, 6), startHeight: levee.crest }))
    touch(report.mined, StampMode.lower, 10, MINE_CUT)
    touch(report.slides ?? [], StampMode.gravel, 22, 1.6)
    touch(report.pollution, StampMode.pollute, 14, 0.35)
    for (const canal of report.canals) {
      const length = Math.hypot(canal.to.x - canal.from.x, canal.to.z - canal.from.z)
      for (let at = 0; at <= length; at += 4) {
        const t = at / Math.max(1, length)
        const stamp = stampOf(StampMode.channel, canal.from.x + (canal.to.x - canal.from.x) * t, canal.from.z + (canal.to.z - canal.from.z) * t, 3.5, 4)
        this.pending.push({ ...stamp, startHeight: canal.level - canal.fall * at + 4 })
      }
    }
  }
  
  capture(): void {
    this.sinceCapture = 0
    const info = calendarInfo(this.time)
    this.past.push({ label: `Год ${info.year}, ${info.season.toLowerCase()}`, checkpoint: this.engine.checkpoint(), memory: this.remember() })
  }
  
  rewind(index: number): void {
    const point = this.past.rewind(index)
    if (!point) {
      return
    }
    this.generation++
    this.engine.restore(point.checkpoint)
    this.recall(point.memory)
    this.events.clear()
    this.pending = []
    this.stroke = null
    this.note('Время отмотано назад', 'world')
  }
  
  private remember(): WorldMemory {
    return {
      elapsed: this.time.elapsed,
      dayClock: this.dayClock,
      random: this.chance.snapshot(),
      story: this.storyteller.snapshot(),
      vents: this.tectonics.vents(),
      gases: this.gases.state(),
      epochs: this.epochs.snapshot(),
      life: this.life.snapshot(),
      chronicle: this.chronicle.entries().map(entry => ({ ...entry })),
      years: this.yearbook.snapshot(),
    }
  }
  
  private recall(memory: WorldMemory): void {
    this.time = { elapsed: memory.elapsed }
    this.dayClock = memory.dayClock
    this.chance.restoreAll(memory.random ?? {})
    if (memory.story) {
      this.storyteller.restore(memory.story)
    }
    this.gases.restore(memory.gases)
    this.epochs.restore(memory.epochs)
    this.life.restore(memory.life)
    if (memory.vents) {
      this.tectonics.reset(memory.vents)
    }
    this.chronicle.restore(memory.chronicle)
    this.yearbook.restore(memory.years ?? [])
    this.bookedYear = this.yearbook.years().at(-1)?.year ?? 0
    this.narrator.reset()
  }
  
  private reset(cells: Float32Array): void {
    this.generation++
    this.engine.load(cells)
    this.events.clear()
    this.life.clear()
    this.gases.reset()
    this.epochs.reset()
    this.storyteller.clear()
    this.away = 0
    this.journey = null
    this.alert = null
    this.owed = 0
    this.narrator.reset()
    this.chronicle.clear()
    this.yearbook.clear()
    this.bookedYear = 0
    this.undoStack.clear()
    this.past.clear()
    this.pending = []
    this.statistics = []
    this.land = null
    this.stroke = null
    this.sinceCapture = HISTORY_SECONDS
    this.molten = false
    const { size, heights } = this.map
    const ratio = this.grid.size / size
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const base = (z * ratio * this.grid.size + x * ratio) * CELL_FLOATS
        heights[z * size + x] = cells[base + Field.rock] + cells[base + Field.loose] + cells[base + Field.snow] + cells[base + Field.ice] + cells[base + Field.lava] + cells[base + Field.water]
        this.molten ||= cells[base + Field.lava] > 0 || cells[base + Field.source] < 0
      }
    }
  }
  
  private updateHeights(land: LandSummary): void {
    const { size, heights } = this.map
    const ratio = land.size / size
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const i = (Math.floor(z * ratio) * land.size + Math.floor(x * ratio)) * SUMMARY_FLOATS
        heights[z * size + x] = land.data[i] + land.data[i + 1]
      }
    }
  }
  
  private sample(land: LandSummary, x: number, z: number): LandSample {
    const scale = land.size / this.plotMeters
    const cx = Math.min(land.size - 1, Math.max(0, Math.floor(x * scale)))
    const cz = Math.min(land.size - 1, Math.max(0, Math.floor(z * scale)))
    const i = (cz * land.size + cx) * SUMMARY_FLOATS
    const data = land.data
    return { height: data[i], water: data[i + 1], lava: data[i + 2], fire: data[i + 3], grass: data[i + 4], trees: data[i + 5], snow: data[i + 6], temperature: data[i + 7], salt: data[i + 10], foul: data[i + 12], ice: data[i + 13] }
  }
  
  private record(land: LandSummary): void {
    const cells = land.size * land.size
    const area = (this.plotMeters / land.size) ** 2
    const total = { water: 0, lava: 0, green: 0, temperature: 0, rain: 0, vapor: 0, groundwater: 0, fire: 0, molten: 0 }
    let calm = 0
    for (let i = 0; i < cells * SUMMARY_FLOATS; i += SUMMARY_FLOATS) {
      const [, water, lava, fire, grass, trees, , temperature, rain, vapor, , groundwater] = land.data.subarray(i, i + SUMMARY_FLOATS)
      total.water += water * area
      total.lava += lava * area
      total.green += Math.max(grass, trees)
      total.rain += rain
      total.vapor += vapor * area
      total.groundwater += groundwater * area
      total.fire += fire > 0.1 ? 1 : 0
      total.molten += lava > 0.1 ? 1 : 0
      if (lava < 0.05 && fire < 0.05) {
        total.temperature += temperature
        calm++
      }
    }
    this.molten = total.lava > 0
    this.sources = { burning: total.fire / cells, molten: total.molten / cells, green: total.green / cells, eruptions: 0 }
    const gases = this.gases.state()
    this.statistics.push({
      water: total.water,
      groundwater: total.groundwater,
      vapor: total.vapor,
      rain: total.rain / cells,
      lava: total.lava,
      green: (total.green / cells) * 100,
      temperature: total.temperature / Math.max(1, calm),
      co2: gases.co2,
      aerosol: gases.aerosol * 100,
      animals: this.life.animals().length,
      wolves: this.life.ecosystem.count('wolf'),
      people: this.life.people.population(),
      houses: this.life.houses().length,
    })
    if (this.statistics.length > 240) {
      this.statistics.shift()
    }
  }
  
  private drive(seconds: number, stamps: Stamp[]): void {
    this.bookYear()
    if (this.world.epochs > 0 && this.epochs.advance(seconds / YEAR_SECONDS)) {
      this.note(`Начинается новая эпоха: ${this.epochs.title().toLowerCase()}`, this.epochs.title().startsWith('Засуш') ? 'drought' : 'epoch')
    }
    const geology = this.tectonics.advance(seconds, this.world.geologySpeed, this.world.disasterFrequency)
    stamps.push(...geology.stamps)
    geology.events.forEach(cause => this.cause(cause))
    this.sinceDirector += seconds
    const land = this.land
    if (!land || this.sinceDirector < 0.5 || this.inChronicle()) {
      return
    }
    const causes = this.director.advance(this.sinceDirector, this.world.disasterFrequency, (x, z) => this.sky(land, x, z))
    this.stormClock += this.sinceDirector
    this.sinceDirector = 0
    causes.forEach(cause => this.cause(cause))
    this.brew(land)
  }
  
  private bookYear(): void {
    const { year } = calendarInfo(this.time)
    if (year === this.bookedYear) {
      return
    }
    this.bookedYear = year
    const towns = this.life.people.settlements()
    this.yearbook.record({ year, people: this.life.people.population(), towns: towns.length, houses: this.life.houses().length })
  }
  
  private brew(land: LandSummary): void {
    if (this.stormClock < TORNADO_REST || this.events.active().some(event => event.id === 'tornado')) {
      return
    }
    const cells: Cell[] = []
    for (let row = 0; row < STORM_GRID; row++) {
      for (let column = 0; column < STORM_GRID; column++) {
        const x = ((column + 0.5) / STORM_GRID) * this.plotMeters
        const z = ((row + 0.5) / STORM_GRID) * this.plotMeters
        const at = (Math.floor((row / STORM_GRID) * land.size + land.size / (2 * STORM_GRID)) * land.size + Math.floor((column / STORM_GRID) * land.size + land.size / (2 * STORM_GRID))) * SUMMARY_FLOATS
        cells.push({ x, z, temperature: land.data[at + 7], rain: land.data[at + 8] })
      }
    }
    const site = tornadoSite(this.skyFrame(), cells)
    if (site) {
      this.stormClock = 0
      this.cause({ id: 'tornado', point: { x: site.x, z: site.z }, power: site.power, reason: 'Гроза в жарком влажном воздухе закрутилась у низкого давления' })
    }
  }
  
  private cause(cause: Cause): void {
    this.events.trigger(cause.id, cause.point, cause.power)
    if (cause.id === 'lightning') {
      return
    }
    this.note(`${cause.reason}: ${EVENTS.find(event => event.id === cause.id)!.title.toLowerCase()}`, cause.id, cause.point)
    if (cause.id === 'quake' && cause.power > 0.65 && this.world.seaLevel > 0) {
      this.events.trigger('tsunami', cause.point, cause.power)
      this.note('Подземный толчок поднял волну: цунами', 'tsunami', cause.point)
    }
  }
  
  private sky(land: LandSummary, x: number, z: number): SkySample {
    const { water, grass, trees, temperature } = this.sample(land, x, z)
    const scale = land.size / this.plotMeters
    const i = (Math.min(land.size - 1, Math.floor(z * scale)) * land.size + Math.min(land.size - 1, Math.floor(x * scale))) * SUMMARY_FLOATS
    return { water, grass, trees, temperature, rain: land.data[i + 8] }
  }
  
  private narrate(): void {
    const stats = this.statistics.at(-1)!
    const notes = this.narrator.observe({ burning: this.sources.burning, water: stats.water, aerosol: stats.aerosol / 100, co2: stats.co2, rain: stats.rain, green: stats.green })
    notes.forEach(note => this.note(note.text, note.topic, this.hottest()))
  }
  
  private hottest(): PlotPoint | undefined {
    const land = this.land
    if (!land || this.sources.burning === 0) {
      return undefined
    }
    for (let i = 0; i < land.size * land.size; i++) {
      if (land.data[i * SUMMARY_FLOATS + 3] > 0.4) {
        const meters = this.plotMeters / land.size
        return { x: (i % land.size) * meters, z: Math.floor(i / land.size) * meters }
      }
    }
    return undefined
  }
  
  private announce(id: EventId, point: PlotPoint): void {
    if (id !== 'lightning') {
      this.note(EVENTS.find(event => event.id === id)!.title, id, { x: point.x, z: point.z })
    }
  }
  
  private skyFrame(): SynopticFrame {
    return this.synoptic.frame(this.time.elapsed, this.seasonal(calendarInfo(this.time)).temperatureShift, this.world.wind, this.plotMeters)
  }
  
  pressureAt(point: PlotPoint): number {
    const reduced = this.sampleAt(point)
    const thermal = reduced ? (reduced.temperature + 0.09 * (reduced.height - 30) - 14) * 0.25 : 0
    return pressureAt(this.skyFrame(), point.x, point.z) - thermal
  }
  
  windOf(point: PlotPoint): { x: number; z: number } {
    return skyWind(this.skyFrame(), point.x, point.z)
  }
  
  airAt(point: PlotPoint): { pressure: string; mass: string; wind: string } | null {
    if (this.weather.overridden()) {
      return null
    }
    return {
      pressure: `${Math.round(this.pressureAt(point))} гПа`,
      mass: describeMass(massAt(this.skyFrame(), point.x, point.z)),
      wind: describeWind(this.windOf(point)),
    }
  }
  
  private sense(land: LandSummary): void {
    const cells = land.size * land.size
    let rain = 0
    let cloud = 0
    let vapor = 0
    let heat = 0
    for (let i = 0; i < cells; i++) {
      const at = i * SUMMARY_FLOATS
      rain += land.data[at + 8]
      cloud += land.data[at + 14]
      vapor += land.data[at + 15]
      heat += land.data[at + 7]
    }
    const frame = this.skyFrame()
    const scale = Math.max(0.01, this.world.wind)
    const temperature = heat / cells
    const seconds = Math.max(0, this.time.elapsed - this.sensedAt)
    this.sensedAt = this.time.elapsed
    this.weather.observe({ rain: rain / cells, cloud: cloud / cells, temperature, wind: Math.hypot(frame.wind.x, frame.wind.z) / scale, windAngle: Math.atan2(frame.wind.z, frame.wind.x), humidity: Math.min(1.3, vapor / cells / (0.02 * Math.exp(0.06 * Math.min(45, Math.max(-40, temperature))))) }, seconds)
  }
  
  private watchWeather(): void {
    const kind = this.weather.state().kind
    if (kind !== this.lastWeather && !this.weather.isForced() && (kind === 'storm' || kind === 'drought')) {
      this.note(kind === 'storm' ? 'Пришла гроза' : 'Началась засуха', kind)
    }
    this.lastWeather = kind
  }
  
  private note(text: string, topic: Topic, point?: PlotPoint, because?: string, saga?: string): void {
    const { year, season } = calendarInfo(this.time)
    this.chronicle.add({ year, season, text, topic, point, because, saga })
    if (point) {
      this.life.omen(topic, point)
    }
    if (this.vigil && this.inChronicle() && (IMPORTANT.includes(topic) || MOMENTOUS.test(text))) {
      this.alert = { text, point }
      this.journey = null
      this.setSpeed(flowOf('day'))
    }
  }
}
