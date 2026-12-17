import { describe, it } from 'vitest'
import { Life } from '../../src/domain/life/Life'
import type { Land, LandSample } from '../../src/domain/life/Land'
import { advanceCalendar, calendarInfo, dayInfo, startCalendar, YEAR_SECONDS } from '../../src/domain/time/Calendar'
import { createRandom } from '../../src/domain/world/noise'
import { EventSystem } from '../../src/domain/events/EventSystem'
import { createStream } from '../../src/domain/random/RngHub'
import { pulseOf } from '../../src/domain/storyteller/pulse'
import { Storyteller } from '../../src/domain/storyteller/Storyteller'
import { worldOf } from '../../src/domain/storyteller/worldOf'

declare const process: { env: Record<string, string | undefined> }

const PLOT = 1536
const YEARS = Number(process.env.AUDIT_YEARS ?? 30)
const SEEDS = (process.env.AUDIT_SEEDS ?? '1,2,3').split(',').map(Number)
const DIP = 0.2
const STORY = process.env.AUDIT_STORY !== '0'

function worldAt(elapsed: number): Land {
  const info = calendarInfo({ elapsed })
  const temperature = 14 + info.temperatureShift
  const winter = info.seasonIndex === 3
  const sample = (x: number, z: number): LandSample => {
    const river = Math.abs(x - 520 - Math.sin(z / 260) * 60) < 22
    const lake = Math.hypot(x - 1100, z - 800) < 90
    const hill = x > 1250
    const water = river || lake ? 1.2 : 0
    const grass = water > 0 ? 0 : hill ? 0.25 : winter ? 0.25 : 0.8
    const trees = water > 0 ? 0 : hill ? 0.5 : z > 1000 ? 0.6 : 0.25
    return { height: hill ? 40 + (x - 1250) * 0.08 : 20 + Math.sin(x / 90) * 2, water, lava: 0, fire: 0, grass, trees, snow: winter && temperature < -2 ? 0.4 : 0, temperature }
  }
  return { plotMeters: PLOT, sample, season: info.seasonIndex, rain: info.seasonIndex === 0 ? 0.3 : 0, wind: { x: 0.5, z: 0.2 } }
}

function run(seed: number) {
  const life = new Life(createRandom(seed))
  let clock = startCalendar()
  let dayClock = 20
  const topics: Record<string, number> = {}
  const deaths: Record<string, number> = {}
  const history: number[] = []
  let peak = 0
  let drop = 0
  const started = performance.now()
  const events = new EventSystem(createStream(seed + 100), PLOT)
  const teller = new Storyteller(createStream(seed + 200))
  teller.awaken()
  let drought = 0
  const world = worldOf(life, { disaster: (id, point, power) => void events.trigger(id, point, power), weather: (kind, lasting) => (drought = kind === 'drought' ? lasting : drought) })
  const fates: Record<string, number> = {}
  for (let year = 1; year <= YEARS; year++) {
    for (let step = 0; step < YEAR_SECONDS; step++) {
      const land = worldAt(clock.elapsed)
      dayClock += 1
      const { light, phase } = dayInfo(dayClock)
      life.setNight(light < 0.55)
      life.setMoment(light < 0.55 ? undefined : phase < 0.12 ? 'morning' : phase > 0.4 && phase < 0.52 ? 'evening' : undefined)
      life.ecosystem.setSeason(calendarInfo(clock).seasonIndex)
      if (STORY) {
        const calendar = calendarInfo(clock)
        const fate = teller.advance(1, pulseOf(life.people.settlements(), calendar.year, calendar.seasonIndex, life.ecosystem.count('wolf')), world, 1)
        if (fate) {
          fates[fate.event] = (fates[fate.event] ?? 0) + 1
        }
        events.advance(1).impacts.forEach(impact => life.impact(impact))
        drought = Math.max(0, drought - 1)
      }
      const report = life.advance(1, drought > 0 ? { ...land, rain: 0 } : land)
      life.move(1, land)
      report.news.forEach(item => (topics[item.topic] = (topics[item.topic] ?? 0) + 1))
      clock = advanceCalendar(clock, 1)
    }
    const population = life.people.population()
    history.push(population)
    peak = Math.max(peak, population)
    drop = Math.max(drop, peak > 0 ? 1 - population / peak : 0)
  }
  const towns = life.people.settlements()
  towns.forEach(town => Object.entries(town.deaths ?? {}).forEach(([cause, count]) => (deaths[cause] = (deaths[cause] ?? 0) + count)))
  return {
    seed,
    temper: teller.temperament(),
    fates,
    history: history.filter((_, i) => i % Math.max(1, Math.floor(YEARS / 6)) === 0 || i === YEARS - 1),
    population: history.at(-1)!,
    drop: Math.round(drop * 100),
    towns: towns.map(town => `${Math.round(town.people)}/${town.houses.length}h/${town.knowledge?.known.length ?? 0}k/${Math.round(town.food / Math.max(1, town.people))}f`),
    ties: towns.flatMap(town => Object.values(town.ties ?? {})).map(value => Math.round(value * 10) / 10),
    animals: life.animals().length,
    deaths,
    topics,
    msPerStep: Math.round(((performance.now() - started) / (YEARS * YEAR_SECONDS)) * 100) / 100,
  }
}

describe.runIf(process.env.AUDIT)('balance audit', () => {
  it('long headless run', () => {
    const results = SEEDS.map(seed => {
      const result = run(seed)
      console.log(JSON.stringify(result))
      return result
    })
    const populations = results.map(result => result.population)
    const mean = populations.reduce((sum, value) => sum + value, 0) / populations.length
    const spread = Math.sqrt(populations.reduce((sum, value) => sum + (value - mean) ** 2, 0) / populations.length) / Math.max(1, mean)
    console.log(JSON.stringify({ seeds: SEEDS.length, years: YEARS, meanPopulation: Math.round(mean), variation: Math.round(spread * 100) / 100, seedsWithDip: results.filter(result => result.drop >= DIP * 100).length }))
  }, 3_000_000)
})
