import { rampart } from './stature'
import type { Land, Point } from '../life/Land'
import type { Highway, Settlement } from './Civilization'
import { penOf } from './layout'
import { aqueductPath, foreign, unfit, walked, wallPlan } from './works'

export interface Issue {
  kind: string
  town: string
  point: Point
}

const SHEER = 0.7

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function inspect(towns: readonly Settlement[], land: Land, roads: readonly Highway[] = []): Issue[] {
  const issues: Issue[] = []
  const report = (kind: string, town: Settlement, point: Point) => issues.push({ kind, town: town.name, point: { x: point.x, z: point.z } })
  const houses = towns.flatMap(town => town.houses.map(house => ({ town, house })))
  houses.forEach(({ town, house }, i) => {
    if (land.sample(house.x, house.z).water > 0.3 && !house.stilted) {
      report('дом в воде', town, house)
    }
    if (houses.slice(i + 1).some(other => gap(other.house, house) < 7)) {
      report('дом на доме', town, house)
    }
  })
  for (const town of towns) {
    for (const field of town.fields) {
      if (houses.some(({ house }) => gap(house, field) < 9)) {
        report('поле под домом', town, field)
      }
    }
    for (const garden of town.gardens ?? []) {
      if (houses.some(({ house }) => gap(house, garden) < 5)) {
        report('огород под домом', town, garden)
      }
    }
    for (const boat of town.boats) {
      if (land.sample(boat.x, boat.z).water <= 0.1) {
        report('лодка на суше', town, boat)
      }
    }
    for (const canal of town.canals) {
      const dug = walked([canal.from, canal.to], 4).find(point => houses.some(({ house }) => gap(house, point) < 4))
      if (dug) {
        report('канава сквозь дом', town, dug)
      }
    }
    const pen = penOf(town)
    if (houses.some(({ house }) => gap(house, pen) < 10)) {
      report('загон среди домов', town, pen)
    }
    for (const piece of town.wall ?? (rampart(town) !== 'none' ? wallPlan(town, towns, land) : [])) {
      if (unfit(piece, land)) {
        report('стена в яме или воде', town, piece)
      }
      if (houses.some(({ house }) => gap(house, piece) < 5)) {
        report('стена сквозь дом', town, piece)
      }
      if (foreign(piece, town, towns)) {
        report('стена на чужой земле', town, piece)
      }
    }
    const water = town.channel ?? (town.aqueduct && aqueductPath(town, towns, town.aqueduct, land))
    if (water && walked(water, 4).some(point => houses.some(({ house }) => gap(house, point) < 4))) {
      report('водопровод сквозь дом', town, town.aqueduct!)
    }
  }
  for (const road of roads) {
    const stops = walked(road.path, 8)
    const steep = stops.slice(1).find((point, i) => {
      const here = land.sample(point.x, point.z)
      const before = land.sample(stops[i].x, stops[i].z)
      return here.water <= 0.15 && before.water <= 0.15 && Math.abs(here.height - before.height) / Math.max(1, gap(point, stops[i])) > SHEER
    })
    const town = towns.find(candidate => gap(candidate, road.to) < 1)
    if (steep && town) {
      report('дорога по обрыву', town, steep)
    }
  }
  return issues
}
