import type { WorldSession } from '../application/WorldSession'
import { titleOf } from '../domain/civilization/stature'
import { KINDS, SPECIES, type AnimalKind } from '../domain/life/species'
import type { Subject } from '../domain/life/Life'
import type { PlotPoint } from '../domain/world/HeightMap'
import { button, element } from './dom'

export class Residents {
  readonly root = element('div', { className: 'roster' })
  private readonly seen = new Map<AnimalKind, number>()
  private drawn = ''
  
  constructor(
    private readonly session: WorldSession,
    private readonly onVisit: (point: PlotPoint, subject: Subject) => void,
  ) {}
  
  refresh(): void {
    if (this.root.hidden) {
      return
    }
    const towns = this.session.life.people.settlements()
    const counts = KINDS.map(kind => [kind, this.session.life.ecosystem.count(kind)] as const).filter(([, count]) => count > 0)
    const state = JSON.stringify([towns.map(town => [town.name, Math.round(town.people), town.houses.length, town.hall]), counts])
    if (state === this.drawn) {
      return
    }
    this.drawn = state
    this.root.replaceChildren(
      element('h3', {}, 'Поселения'),
      ...(towns.length === 0 ? [element('p', { className: 'muted' }, 'Пока никто не поселился')] : towns.map(town => button(`${titleOf(town)} ${town.name}: ${Math.round(town.people)} чел., домов ${town.houses.length}`, () => this.onVisit(town, { type: 'town', id: town.id }), 'row'))),
      element('h3', {}, 'Звери'),
      ...counts.map(([kind, count]) => button(`${SPECIES[kind].name}: ${count}`, () => this.visit(kind), 'row')),
    )
  }
  
  private visit(kind: AnimalKind): void {
    const group = this.session.life.animals().filter(animal => animal.kind === kind)
    if (group.length === 0) {
      return
    }
    const turn = (this.seen.get(kind) ?? -1) + 1
    this.seen.set(kind, turn)
    const animal = group[turn % group.length]
    this.onVisit(animal, { type: 'animal', id: animal.id })
  }
}
