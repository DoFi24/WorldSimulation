import type { Land, Point } from '../life/Land'
import type { Grid } from '../life/Grid'
import { YEAR_SECONDS } from '../time/Calendar'
import type { House, Settlement } from './Civilization'
import type { Deposit } from './deposits'
import { penOf } from './layout'
import { rampart } from './stature'
import { aqueductPath, crowdOf, groundsOf, obstructed, trimmed, wallPlan } from './works'

export const LODE = 10
const REDRAW_REST = YEAR_SECONDS / 2
const REDRAW_STALE = YEAR_SECONDS * 2
const NEIGHBOURLY = 320
const GROWN = 8
const VERGE = 8
const HEAVY_PER_STEP = 1

export class Fortifier {
  private tidied = ''
  private housed = -1
  
  constructor(
    private readonly towns: () => Settlement[],
    private readonly lodes: () => readonly Deposit[],
  ) {}
  
  private tidy(crowd: readonly House[], homes: Grid<Point>): void {
    const layout = `${crowd.length}:${this.towns().reduce((sum, town) => sum + (town.gardens?.length ?? 0) + town.fields.length, 0)}`
    if (layout === this.tidied) {
      return
    }
    this.tidied = layout
    for (const town of this.towns()) {
      town.gardens = town.gardens?.filter(garden => !homes.any(garden, 6))
      town.fields = town.fields.filter(field => !homes.any(field, 9))
    }
  }
  
  reserved(): (point: Point) => boolean {
    const walls = crowdOf(this.towns().flatMap(town => town.wall ?? []))
    const grounds = groundsOf(this.towns())
    const lodes = crowdOf([...this.lodes()])
    return point => walls.any(point, VERGE) || lodes.any(point, LODE) || grounds(point)
  }
  
  private consecrate(): void {
    const taken = this.reserved()
    for (const town of this.towns()) {
      town.fields = town.fields.filter(field => !taken(field))
      town.gardens = town.gardens?.filter(garden => !taken(garden))
    }
  }
  
  fortify(land: Land): void {
    const crowd = this.towns().flatMap(town => town.houses)
    const homes = crowdOf(crowd)
    this.tidy(crowd, homes)
    const shifted = crowd.length !== this.housed
    this.housed = crowd.length
    let redrawn = false
    let turns = HEAVY_PER_STEP
    for (const town of this.towns()) {
      const neighbours = this.towns().filter(other => other !== town && Math.hypot(other.x - town.x, other.z - town.z) < NEIGHBOURLY).map(other => other.id)
      const kind = `${neighbours.join('.')}:${town.quarters?.length ?? 0}:${rampart(town)}:${town.aqueduct ? 1 : 0}`
      const shape = `${kind}:${Math.floor(town.houses.length / GROWN)}`
      const rested = town.age - (town.shapedAt ?? -Infinity)
      const due = !town.shape?.startsWith(`${kind}:`) || (town.shape !== shape && rested >= REDRAW_REST) || rested >= REDRAW_STALE
      const redraw = due && turns > 0
      turns -= redraw ? 1 : 0
      if (!town.penSite || redraw || (shifted && homes.any(town.penSite, 11))) {
        town.penSite = penOf({ ...town, penSite: undefined, houses: crowd })
      }
      if (redraw) {
        redrawn = true
        town.shape = shape
        town.shapedAt = town.age
        town.wall = rampart(town) !== 'none' ? wallPlan(town, this.towns(), land) : undefined
      } else if (town.wall && shifted) {
        const open = trimmed(town.wall, town, this.towns(), homes)
        town.wall = open.length === town.wall.length ? town.wall : open
      }
      const blocked = shifted && town.channel !== undefined && obstructed(town.channel, homes)
      const missing = town.aqueduct !== undefined && town.channel === undefined && (redraw || town.channelled === undefined)
      if (blocked || missing || (redraw && !town.aqueduct)) {
        town.channelled = town.age
        town.channel = town.aqueduct ? (aqueductPath(town, this.towns(), town.aqueduct, land) ?? undefined) : undefined
      }
    }
    if (redrawn) {
      this.consecrate()
    }
  }
}
