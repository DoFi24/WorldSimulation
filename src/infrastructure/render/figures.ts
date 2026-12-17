import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { AnimalKind } from '../../domain/life/Life'
import type { Style } from './pose'

type Shape = [THREE.BufferGeometry, number]

export interface Figure {
  style: Style
  body: Shape[]
  head?: { pivot: [number, number, number]; shapes: Shape[] }
  legs?: { hips: [number, number, number][]; shapes: Shape[] }
  wings?: { pivot: [number, number, number]; shapes: Shape[] }
  tail?: { pivot: [number, number, number]; shapes: Shape[] }
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
const blob = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0) => new THREE.IcosahedronGeometry(1, 1).scale(rx, ry, rz).translate(x, y, z)
const spike = (radius: number, height: number, x: number, y: number, z: number, lean = 0) => new THREE.ConeGeometry(radius, height, 5).rotateZ(lean).translate(x, y, z)
const pair = (make: (side: number) => Shape): Shape[] => [make(1), make(-1)]
const hips = (front: number, back: number, height: number, width: number): [number, number, number][] => [
  [front, height, width],
  [front, height, -width],
  [back, height, width],
  [back, height, -width],
]
const leg = (thickness: number, length: number, color: number): Shape[] => [[box(thickness, length, thickness, 0, -length / 2, 0), color]]

interface Quadruped {
  coat: number
  length: number
  height: number
  stance: number
  girth: number
  muzzle: number
  ear: number
  tail?: number
  horns?: number
}

function quadruped({ coat, length, height, stance, girth, muzzle, ear, tail, horns }: Quadruped): Figure {
  const front = length * 0.62
  const skull = girth * 0.8
  return {
    style: 'walk',
    body: [[blob(length, height, girth, 0, stance + height * 0.5), coat]],
    head: {
      pivot: [length * 0.82, stance + height * 0.8, 0],
      shapes: [
        [blob(skull, skull * 0.85, skull * 0.8, skull * 0.55, skull * 0.3), coat],
        [box(skull * 0.8, skull * 0.55, skull * 0.55, skull * 1.45, skull * 0.1, 0), muzzle],
        ...pair(side => [spike(skull * 0.28, skull * 0.8, skull * 0.3, skull * 1.15, skull * 0.45 * side), ear]),
        ...(horns === undefined ? [] : pair(side => [spike(skull * 0.16, skull, skull * 0.6, skull * 1.05, skull * 0.8 * side, -0.6), horns])),
      ],
    },
    legs: { hips: hips(front, -front, stance, girth * 0.6), shapes: leg(girth * 0.45, stance, muzzle) },
    tail: tail === undefined ? undefined : { pivot: [-length * 0.9, stance + height * 0.7, 0], shapes: [[blob(length * 0.5, girth * 0.3, girth * 0.3, -length * 0.4, 0), tail]] },
  }
}

interface Flyer {
  coat: number
  span: number
  size: number
  head: number
  beak: number
}

function flyer({ coat, span, size, head, beak }: Flyer): Figure {
  return {
    style: 'fly',
    body: [
      [blob(0.85 * size, 0.3 * size, 0.28 * size), coat],
      [blob(0.26 * size, 0.24 * size, 0.22 * size, 0.85 * size, 0.12 * size), head],
      [box(0.35 * size, 0.12 * size, 0.1 * size, 1.2 * size, 0.08 * size), beak],
      [box(0.7 * size, 0.07, 0.6 * size, -1 * size, 0.05), coat],
    ],
    wings: { pivot: [0.1 * size, 0.12 * size, 0.2 * size], shapes: [[box(0.8 * size, 0.09, span, 0, 0, span / 2), coat], [box(0.45 * size, 0.07, span * 0.4, -0.15 * size, 0, span * 1.18), 0x1f2226]] },
  }
}

export const FIGURES: Record<AnimalKind, Figure> = {
  bear: quadruped({ coat: 0x5b3b25, length: 1.9, height: 1.05, stance: 1.2, girth: 1, muzzle: 0x3a2617, ear: 0x46301e }),
  fox: quadruped({ coat: 0xd2691e, length: 1.05, height: 0.42, stance: 0.75, girth: 0.4, muzzle: 0x2e1d12, ear: 0x2e1d12, tail: 0xf0dcc4 }),
  boar: quadruped({ coat: 0x4a4038, length: 1.4, height: 0.75, stance: 0.8, girth: 0.72, muzzle: 0x2b241f, ear: 0x2b241f, horns: 0xe8dfc8 }),
  chicken: quadruped({ coat: 0xf2efe6, length: 0.55, height: 0.45, stance: 0.4, girth: 0.34, muzzle: 0xe0a020, ear: 0xc8312a }),
  sheep: quadruped({ coat: 0xeae6dc, length: 1.15, height: 0.8, stance: 0.8, girth: 0.72, muzzle: 0x3b342e, ear: 0x3b342e }),
  cow: quadruped({ coat: 0x8b4a2f, length: 1.75, height: 0.95, stance: 1.35, girth: 0.82, muzzle: 0xe8d8c8, ear: 0x5a2f1d, tail: 0x3a2417, horns: 0xf0e8d0 }),
  mouflon: quadruped({ coat: 0x9a7350, length: 1.2, height: 0.75, stance: 0.95, girth: 0.6, muzzle: 0xe8dccb, ear: 0x6b4a2e, horns: 0xc8b896 }),
  aurochs: quadruped({ coat: 0x2f231c, length: 2.05, height: 1.05, stance: 1.55, girth: 0.9, muzzle: 0xbfae99, ear: 0x241a14, tail: 0x1c140f, horns: 0xe8dcc0 }),
  horse: quadruped({ coat: 0xa8834f, length: 1.75, height: 0.8, stance: 1.55, girth: 0.6, muzzle: 0x3a2a1c, ear: 0x4a3520, tail: 0x2f2116 }),
  steed: quadruped({ coat: 0x6e3f22, length: 1.8, height: 0.82, stance: 1.6, girth: 0.62, muzzle: 0x2a1a10, ear: 0x3a2414, tail: 0x1d1209 }),
  dog: quadruped({ coat: 0xb0875a, length: 0.95, height: 0.42, stance: 0.75, girth: 0.38, muzzle: 0x4a3524, ear: 0x6b4a2e, tail: 0xb0875a }),
  crow: flyer({ coat: 0x17181c, span: 1.4, size: 0.9, head: 0x17181c, beak: 0x40434a }),
  hawk: flyer({ coat: 0x7a5230, span: 2.3, size: 1.1, head: 0xc9ad8a, beak: 0xe0a828 }),
  eagle: flyer({ coat: 0x3d2a1c, span: 3.6, size: 1.6, head: 0xf1ece0, beak: 0xe8b020 }),
  bee: {
    style: 'fly',
    body: [
      [blob(0.22, 0.2, 0.2, 0, 0), 0xf2c21a],
      [blob(0.18, 0.16, 0.16, 1.1, 0.5, 0.6), 0xf2c21a],
      [blob(0.18, 0.16, 0.16, -0.9, 0.3, -0.7), 0x3a2e10],
      [blob(0.18, 0.16, 0.16, 0.2, -0.3, 1.2), 0xf2c21a],
      [blob(0.18, 0.16, 0.16, -0.3, 0.9, -0.2), 0x3a2e10],
      [blob(0.18, 0.16, 0.16, 0.6, 0.2, -1.1), 0xf2c21a],
    ],
  },
  frog: {
    style: 'hop',
    body: [[blob(0.6, 0.38, 0.48, 0, 0.45), 0x4f9a35], [blob(0.4, 0.2, 0.34, 0.15, 0.3), 0xc9d97a], ...pair(side => [blob(0.14, 0.16, 0.14, 0.42, 0.82, 0.24 * side), 0x1d2a12])],
    legs: { hips: hips(0.35, -0.35, 0.3, 0.42), shapes: leg(0.16, 0.3, 0x3f7d2a) },
  },
  rabbit: {
    style: 'hop',
    body: [[blob(0.85, 0.6, 0.55, 0, 0.85), 0xcdbfae], [blob(0.25, 0.25, 0.25, -0.85, 1), 0xf4efe8]],
    head: {
      pivot: [0.6, 1.05, 0],
      shapes: [[blob(0.45, 0.4, 0.36, 0.3, 0.25), 0xd6c9b9], ...pair(side => [spike(0.14, 0.95, 0.15, 0.95, 0.17 * side, 0.2), 0xc2b09c]), ...pair(side => [box(0.08, 0.1, 0.08, 0.62, 0.34, 0.24 * side), 0x1c1714])],
    },
    legs: { hips: hips(0.45, -0.45, 0.55, 0.28), shapes: leg(0.2, 0.55, 0xb9a893) },
  },
  deer: {
    style: 'walk',
    body: [[blob(1.7, 0.8, 0.68, 0, 2.05), 0xa9743f], [blob(0.3, 0.35, 0.3, -1.65, 2.3), 0xeee3d0]],
    head: {
      pivot: [1.25, 2.4, 0],
      shapes: [
        [box(0.55, 1.3, 0.45, 0.25, 0.5, 0).rotateZ(-0.25), 0xa9743f],
        [blob(0.62, 0.4, 0.36, 0.9, 1.1), 0xb58250],
        [box(0.2, 0.2, 0.3, 1.5, 1.05, 0), 0x2a1c12],
        ...pair(side => [spike(0.09, 1.3, 0.65, 1.95, 0.3 * side, 0.45), 0xe6d8bb]),
        ...pair(side => [spike(0.07, 0.7, 0.95, 1.85, 0.34 * side, -0.5), 0xe6d8bb]),
      ],
    },
    legs: { hips: hips(1.1, -1.1, 1.7, 0.4), shapes: leg(0.3, 1.7, 0x8a5c31) },
  },
  wolf: {
    style: 'walk',
    body: [[blob(1.45, 0.6, 0.52, 0, 1.55), 0x5d6068], [blob(0.75, 0.66, 0.56, 0.7, 1.65), 0x6e727b]],
    head: {
      pivot: [1.3, 1.85, 0],
      shapes: [
        [blob(0.55, 0.45, 0.42, 0.35, 0.3), 0x6e727b],
        [box(0.65, 0.3, 0.3, 0.9, 0.18, 0), 0x8b8f98],
        [box(0.16, 0.18, 0.18, 1.28, 0.22, 0), 0x17181a],
        ...pair(side => [spike(0.15, 0.55, 0.25, 0.85, 0.24 * side), 0x42454c]),
      ],
    },
    legs: { hips: hips(0.85, -0.85, 1.2, 0.34), shapes: leg(0.27, 1.2, 0x4d5058) },
    tail: { pivot: [-1.3, 1.7, 0], shapes: [[blob(0.85, 0.22, 0.2, -0.65, -0.1), 0x4d5058]] },
  },
  bird: {
    style: 'fly',
    body: [[blob(0.85, 0.3, 0.28), 0x34393f], [blob(0.26, 0.24, 0.22, 0.85, 0.12), 0x34393f], [box(0.35, 0.1, 0.1, 1.2, 0.08), 0xd8a232], [box(0.7, 0.07, 0.55, -1, 0.05), 0x262a2f]],
    wings: { pivot: [0.1, 0.12, 0.2], shapes: [[box(0.8, 0.09, 1.9, 0, 0, 0.95), 0x43494f], [box(0.45, 0.07, 0.8, -0.15, 0, 2.25), 0x23272c]] },
  },
  beaver: {
    style: 'walk',
    body: [[blob(1.15, 0.72, 0.68, 0, 0.8), 0x5a3a22]],
    head: {
      pivot: [0.85, 1, 0],
      shapes: [[blob(0.5, 0.45, 0.45, 0.35, 0.15), 0x664429], [box(0.1, 0.22, 0.25, 0.84, -0.05, 0), 0xf0b040], ...pair(side => [blob(0.14, 0.16, 0.1, 0.2, 0.58, 0.3 * side), 0x3c2716])],
    },
    legs: { hips: hips(0.6, -0.6, 0.45, 0.45), shapes: leg(0.28, 0.45, 0x3c2716) },
    tail: { pivot: [-1.05, 0.55, 0], shapes: [[box(1.4, 0.18, 0.75, -0.7, -0.15, 0), 0x33251a]] },
  },
  fish: {
    style: 'swim',
    body: [[blob(0.95, 0.34, 0.24), 0xc9dbe6], [spike(0.18, 0.5, -0.1, 0.45, 0, 0.5), 0x7d98a8]],
    tail: { pivot: [-0.85, 0, 0], shapes: [[spike(0.4, 0.7, -0.38, 0, 0, -Math.PI / 2).scale(1, 1, 0.2), 0x7d98a8]] },
  },
}

export function paint(shapes: Shape[]): THREE.BufferGeometry {
  const painted = shapes.map(([geometry, hex]) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const color = new THREE.Color(hex)
    const colors = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) {
      colors.set([color.r, color.g, color.b], i)
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    flat.deleteAttribute('uv')
    return flat
  })
  return mergeGeometries(painted)
}
