import type { Cargo, Settlement } from './Civilization'
import { NEIGHBOURHOOD, stanceOf } from './relations'

export type LinkKind = 'friend' | 'foe' | 'war' | 'trade'

export interface Link {
  from: Settlement
  to: Settlement
  kind: LinkKind
  cargo?: Cargo
}

export function linksOf(towns: readonly Settlement[]): Link[] {
  const links: Link[] = []
  for (const [i, a] of towns.entries()) {
    for (const b of towns.slice(i + 1)) {
      if (Math.hypot(a.x - b.x, a.z - b.z) > NEIGHBOURHOOD) {
        continue
      }
      const stance = stanceOf(a, b)
      const marching = a.raid?.target === b.id || b.raid?.target === a.id
      const carrying = [a, b].find(town => town.shipment !== undefined && town.shipment.until > town.age && (town.parent === (town === a ? b : a).id))
      if (marching) {
        links.push({ from: a, to: b, kind: 'war' })
      } else if (stance !== 'neutral') {
        links.push({ from: a, to: b, kind: stance })
      }
      if (carrying && !marching) {
        links.push({ from: a, to: b, kind: 'trade', cargo: carrying.shipment!.cargo })
      }
    }
  }
  return links
}
