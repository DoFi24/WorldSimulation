import { nextSight } from './domain/chronicle/weight'
import { flowOf } from './domain/time/pace'
import { QualityGovernor } from './application/QualityGovernor'
import { SUMMARY_FLOATS } from './application/ports/SimulationEngine'
import { WorldSession } from './application/WorldSession'
import { TOOLS } from './domain/tools/tools'
import { DEFAULT_GRID } from './domain/world/GridSpec'
import { gridOf } from './domain/world/WorldSize'
import { heightAt, raycast, type PlotPoint } from './domain/world/HeightMap'
import { PRESETS } from './domain/world/presets'
import { Soundscape } from './infrastructure/audio/Soundscape'
import { voicesNear } from './infrastructure/audio/voices'
import { Recorder } from './infrastructure/media/Recorder'
import { GpuSimulation } from './infrastructure/gpu/GpuSimulation'
import { WorldView } from './infrastructure/render/WorldView'
import { WorkerWorldGenerator } from './infrastructure/worker/WorkerWorldGenerator'
import { Hud } from './presentation/Hud'
import { attachPointer } from './presentation/PointerInput'

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const notice = document.querySelector<HTMLElement>('#notice')!

const randomSeed = () => Math.floor(Math.random() * 1_000_000)

const SIZE_KEY = 'world-size'

function reopen(cells: number, hash: string): void {
  localStorage.setItem(SIZE_KEY, String(cells))
  location.hash = hash
  location.reload()
}

function download(blob: Blob, name: string): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const STORY_COUNT = 40

async function start(): Promise<void> {
  if (!navigator.gpu || !(await navigator.gpu.requestAdapter())) {
    throw new Error('WebGPU unavailable')
  }
  const query = new URLSearchParams(location.hash.slice(1))
  const grid = gridOf(Number(query.get('size') ?? localStorage.getItem(SIZE_KEY) ?? DEFAULT_GRID.size))
  localStorage.setItem(SIZE_KEY, String(grid.size))
  const view = await WorldView.create(canvas, grid)
  view.device.addEventListener('uncapturederror', event => console.error('[gpu]', (event as GPUUncapturedErrorEvent).error.message))
  const engine = new GpuSimulation(view.device, view.cellBuffer, view.airBuffer, grid)
  const session = new WorldSession(engine, new WorkerWorldGenerator(grid), grid, randomSeed())
  const sound = new Soundscape()
  const recorder = new Recorder(canvas)
  let cinema = false
  let seenEntry = 0
  let seenTotal = 0
  const plot = grid.size * grid.cellMeters
  
  const create = async (presetId: string, seed: number) => {
    await session.create(presetId, seed)
    view.clearEffects()
    hud.syncWorld()
  }
  const guard = (action: () => Promise<void>) => () => {
    action().catch(error => {
      console.error(error)
      hud.say('Не получилось')
    })
  }
  
  const hud = new Hud(document.querySelector<HTMLElement>('#hud')!, session, {
    newWorld: (presetId, cells) => {
      if (cells !== grid.size) {
        reopen(cells, new URLSearchParams({ world: presetId, seed: String(randomSeed()), size: String(cells) }).toString())
        return
      }
      void create(presetId, randomSeed())
    },
    undo: () => hud.say(session.undo() ? 'Действие отменено' : 'Отменять нечего'),
    shareLink: guard(async () => {
      const { baseTemperature, rainfall, seaLevel, wind } = session.settings()
      const query = new URLSearchParams({ world: session.presetId(), seed: String(session.seed()), size: String(grid.size), t: String(baseTemperature), r: String(rainfall), s: String(seaLevel), w: String(wind) })
      const url = `${location.origin}${location.pathname}#${query}`
      await navigator.clipboard.writeText(url)
      hud.say('Ссылка на начальный мир скопирована')
    }),
    photo: guard(async () => {
      const blob = await view.photo()
      if (blob) {
        download(blob, 'world.png')
      }
    }),
    toggleSound: () => sound.toggle(),
    focus: (point, distance) => view.focus(point, heightAt(session.heightMap(), point.x, point.z), distance),
    viewpoint: () => view.viewpoint(),
    cinema: enabled => {
      cinema = enabled
      seenEntry = nextSight(session.chronicle.entries(), 0).seen
      view.setCinema(enabled)
    },
    record: async () => {
      if (!recorder.recording()) {
        recorder.start()
        return true
      }
      const blob = await recorder.stop()
      if (blob) {
        download(blob, 'world.webm')
      }
      return false
    },
    resetCamera: () => view.resetCamera(),
    overlay: mode => view.setOverlay(mode),
    layer: index => view.setLayer(index),
    slice: fraction => view.setSlice(fraction),
    dayCycle: enabled => session.setDayCycle(enabled),
    follow: following =>
      view.follow(
        following
          ? () => {
              const point = hud.inspector.position()
              return point ? { point, height: heightAt(session.heightMap(), point.x, point.z) } : null
            }
          : null,
      ),
    clouds: visible => view.setClouds(visible),
    links: visible => view.setLinks(visible),
    treeThinning: enabled => view.setTreeThinning(enabled),
    labels: visible => view.setLabels(visible),
    ride: riding =>
      view.ride(
        riding
          ? () => {
              const found = hud.inspector.view()
              return found ? { ...found, height: heightAt(session.heightMap(), found.point.x, found.point.z) } : null
            }
          : null,
      ),
    rewind: index => {
      session.rewind(index)
      view.clearEffects()
    },
  }, plot)
  
  await create(query.get('world') ?? PRESETS[0].id, Number(query.get('seed') ?? randomSeed()) || 1)
  const shared = [
    ['t', 'baseTemperature'],
    ['r', 'rainfall'],
    ['s', 'seaLevel'],
    ['w', 'wind'],
  ] as const
  for (const [key, setting] of shared) {
    const value = Number(query.get(key))
    if (query.has(key) && Number.isFinite(value)) {
      session.updateSettings({ [setting]: value })
    }
  }
  hud.syncWorld()
  history.replaceState(null, '', `${location.pathname}${location.search}`)
  view.onMove = () => hud.inspector.release()
  let grabbed: { x: number; y: number } | null = null
  let pointer: { x: number; y: number } | null = null
  const locate = (x: number, y: number): PlotPoint | null => {
    const ray = view.pick(x, y)
    return raycast(session.heightMap(), ray.origin, ray.direction)
  }
  
  attachPointer(canvas, {
    hover: (x, y) => (pointer = { x, y }),
    leave: () => (pointer = null),
    start: (x, y) => {
      sound.start()
      const point = locate(x, y)
      if (!point) {
        return
      }
      if (hud.selection.kind === 'inspect') {
        hud.inspector.show(session.life.pick(point) ?? { type: 'land', point })
        grabbed = { x, y }
        return
      }
      if (hud.selection.kind === 'event') {
        const id = hud.selection.id
        if (!session.trigger(id, point, hud.strength)) {
          hud.say('Извергаться нечему: сначала поставьте жерло')
          return
        }
        if (session.currentSpeed() === 0) {
          hud.say('Мир на паузе: событие начнётся после продолжения')
        }
        return
      }
      if (hud.selection.kind === 'life') {
        const { action, species } = hud.selection
        const answer = session.inhabit(action, species, point, action === 'remove' ? 10 : 0)
        if (answer) {
          hud.say(answer)
        }
        return
      }
      session.beginStroke(point)
    },
    move: (x, y) => {
      if (grabbed) {
        view.pan(grabbed.x - x, grabbed.y - y)
        grabbed = { x, y }
        return
      }
      const point = locate(x, y)
      if (point) {
        session.moveStroke(point)
      }
    },
    end: () => {
      grabbed = null
      session.endStroke()
    },
  })
  
  let resumeSpeed = flowOf('hour')
  window.addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      return
    }
    if (event.code === 'Space') {
      event.preventDefault()
      const paused = session.currentSpeed() === 0
      resumeSpeed = paused ? resumeSpeed : session.currentSpeed()
      session.setSpeed(paused ? resumeSpeed : 0)
      hud.syncSpeed()
    }
    if (event.code === 'KeyZ' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      session.undo()
    }
    if (event.code === 'BracketLeft') {
      hud.nudgeRadius(-4)
    }
    if (event.code === 'BracketRight') {
      hud.nudgeRadius(4)
    }
    if (event.code === 'KeyH') {
      document.body.classList.toggle('bare')
    }
  })
  
  const top = document.querySelector<HTMLElement>('.top')!
  new ResizeObserver(() => document.documentElement.style.setProperty('--top', `${top.offsetHeight + 20}px`)).observe(top)
  
  let sinceObserve = 1
  let sinceHud = 1
  let observing = false
  let frames = 60
  const known = new WeakSet<object>()
  
  const governor = new QualityGovernor()
  const applyQuality = () => {
    const quality = governor.current()
    engine.maxSubsteps = quality.maxSubsteps
    view.setQuality(quality.pixels, quality.shadowEvery)
  }
  applyQuality()
  
  view.start(realSeconds => {
    if (governor.observe(realSeconds)) {
      applyQuality()
    }
    const selection = hud.selection
    const brush = { tool: selection.kind === 'tool' ? selection.tool : TOOLS[0], radius: hud.radius, strength: hud.strength }
    const point = pointer ? locate(pointer.x, pointer.y) : null
    if (point) {
      session.moveStroke(point)
    }
    const { shaking, seconds } = session.tick(realSeconds, brush)
    const weather = session.weather.state()
    const summary = session.summary()
    const stats = session.stats().at(-1)
    const marked = hud.inspector.position()
    if (selection.kind === 'inspect') {
      view.showCursor(marked ?? point, marked ? 9 : 5, 0x6fd0ff)
    } else if (selection.kind === 'life') {
      view.showCursor(cinema ? null : point, 10, 0x8fe37a)
    } else {
      view.showCursor(cinema ? null : point, selection.kind === 'event' ? 30 : hud.radius, selection.kind === 'event' ? 0xff5a3c : 0xffffff)
    }
    view.render(realSeconds, {
      seconds,
      shaking,
      weather,
      events: session.shownEvents(),
      life: session.life,
      map: session.heightMap(),
      summary,
      wind: session.settings().wind,
      season: session.visualSeason(),
      story: session.chronicle.entries().slice(-STORY_COUNT),
      year: session.calendar().year,
      chronicle: session.inChronicle(),
      day: session.day(),
      rain: stats?.rain ?? 0,
      mist: session.mist(),
    })
    
    for (const event of session.events.active()) {
      if (known.has(event)) {
        continue
      }
      known.add(event)
      if (event.id === 'lightning') {
        sound.thunder()
      }
      if (event.id === 'meteor' || event.id === 'eruption') {
        sound.boom()
      }
    }
    const alert = session.takeAlert()
    if (alert) {
      hud.say(alert.text)
      hud.syncSpeed()
      if (alert.point) {
        view.focus(alert.point, heightAt(session.heightMap(), alert.point.x, alert.point.z))
      }
    }
    if (cinema && session.chronicle.total() !== seenTotal) {
      seenTotal = session.chronicle.total()
      const { point: place, seen } = nextSight(session.chronicle.entries(), seenEntry)
      seenEntry = seen
      if (place) {
        view.focus(place, heightAt(session.heightMap(), place.x, place.z))
      }
    }
    const running = seconds > 0
    sound.update(realSeconds, {
      rain: running ? Math.min(1, (stats?.rain ?? 0) * 500) : 0,
      wind: running ? weather.wind * session.settings().wind : 0,
      rumble: running ? shaking : 0,
      fire: running && session.events.active().some(event => event.id === 'wildfire' || event.id === 'lightning') ? 1 : 0,
      birds: running && weather.rain < 0.1 ? Math.min(1, session.life.animals().length / 80) : 0,
    })
    if (running) {
      sound.voices(realSeconds, voicesNear(view.viewpoint(), view.altitude(), session.day().light < 0.55, { animals: session.life.animals(), people: session.life.folk.residents() }))
    }
    
    frames += (1 / Math.max(realSeconds, 0.001) - frames) * 0.05
    sinceObserve += realSeconds
    sinceHud += realSeconds
    if (sinceObserve > 0.25 && !observing) {
      observing = true
      const elapsed = sinceObserve
      sinceObserve = 0
      session
        .observe(elapsed)
        .catch(error => console.error(error))
        .finally(() => (observing = false))
    }
    if (sinceHud > 0.4) {
      sinceHud = 0
      hud.refresh(frames)
      if (point && summary) {
        const scale = summary.size / plot
        const at = (Math.min(summary.size - 1, Math.floor(point.z * scale)) * summary.size + Math.min(summary.size - 1, Math.floor(point.x * scale))) * SUMMARY_FLOATS
        const data = summary.data
        hud.setProbe(
          `Высота ${heightAt(session.heightMap(), point.x, point.z).toFixed(1)} м, вода ${data[at + 1].toFixed(2)} м\n` +
            `Температура ${Math.round(data[at + 7])} °C, трава ${Math.round(data[at + 4] * 100)} %, лес ${Math.round(data[at + 5] * 100)} %\n` +
            `Осадки ${(data[at + 8] * 1000).toFixed(1)} мм/с, грунтовые воды ${data[at + 11].toFixed(1)} м, соль ${Math.round(data[at + 10] * 100)} %`,
        )
      }
    }
  })
  notice.remove()
}

start().catch(error => {
  console.error(error)
  notice.textContent = 'Этому браузеру недоступен WebGPU. Откройте игру в свежем Chrome.'
})
