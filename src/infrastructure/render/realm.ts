import * as THREE from 'three/webgpu'
import { LAYERS, paintRealm, type Layer } from '../../domain/civilization/realm'
import type { Life } from '../../domain/life/Life'

export const REALM_SIZE = 384
const REFRESH = 1.5

function sheet(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array(REALM_SIZE * REALM_SIZE * 4), REALM_SIZE, REALM_SIZE, THREE.RGBAFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createRealmMaps() {
  return { tint: sheet(), marks: sheet(), extra: sheet(), scars: sheet() }
}

export type RealmMaps = ReturnType<typeof createRealmMaps>

export class RealmPainter {
  private since = REFRESH
  private layer: Layer = 'none'
  private stamp = ''
  
  constructor(private readonly plot: number, private readonly maps: RealmMaps) {}
  
  setLayer(index: number): void {
    this.layer = LAYERS[index] ?? 'none'
    this.stamp = ''
    this.since = REFRESH
  }
  
  update(seconds: number, life: Life): void {
    this.since += seconds
    if (this.since < REFRESH) {
      return
    }
    this.since = 0
    const towns = life.people.settlements()
    const stamp = `${this.layer}|${towns.map(town => `${town.id}:${Math.round(town.people)}:${town.houses.length}:${town.fields.length}:${town.raid?.target ?? ''}:${town.plague ? 1 : 0}:${town.hungry ? 1 : 0}:${Math.round((town.burnt ?? 0) * 4)}:${Math.round((town.ailing ?? 0) / 2)}:${Math.round(town.food / 40)}:${Math.round((town.traffic ?? 0) * 2)}:${town.wall?.length ?? 0}:${town.palisade ? 1 : 0}`).join(',')}|${life.roads().length}|${life.people.relics().length}`
    if (stamp === this.stamp) {
      return
    }
    this.stamp = stamp
    const { tint, marks, extra, scars } = paintRealm({ towns, roads: life.roads(), fields: life.fields(), relics: life.people.relics(), plot: this.plot, size: REALM_SIZE, layer: this.layer })
    for (const [texture, data] of [[this.maps.tint, tint], [this.maps.marks, marks], [this.maps.extra, extra], [this.maps.scars, scars]] as const) {
      (texture.image.data as Uint8Array).set(data)
      texture.needsUpdate = true
    }
  }
}
