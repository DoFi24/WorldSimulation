import { describe, expect, it } from 'vitest'
import { Trails } from '../src/domain/people/Trails'
import { voicesNear } from '../src/infrastructure/audio/voices'

const scene = { animals: [{ kind: 'sheep' as const, x: 500, z: 500, state: 'graze' }, { kind: 'wolf' as const, x: 900, z: 900, state: 'wander' }], people: [{ x: 505, z: 500, state: 'work' }] }

describe('voicesNear', () => {
  it('plays what is around the point the camera looks at', () => {
    const heard = voicesNear({ x: 500, z: 500 }, 80, false, scene)
    expect(heard.sheep).toBeGreaterThan(0)
    expect(heard.work).toBeGreaterThan(0)
    expect(heard.wolf).toBe(0)
  })
  it('fades out when the camera is high above', () => {
    expect(voicesNear({ x: 500, z: 500 }, 900, false, scene).sheep).toBe(0)
  })
  it('lets wolves howl only at night and from further away', () => {
    expect(voicesNear({ x: 700, z: 700 }, 100, false, scene).wolf).toBe(0)
    expect(voicesNear({ x: 700, z: 700 }, 100, true, scene).wolf).toBeGreaterThan(0)
  })
})

describe('Trails', () => {
  const walk = (trails: Trails, times: number) => {
    for (let i = 0; i < times; i++) {
      trails.tread(100, 100, 2)
    }
  }
  it('appears only where people walk a lot', () => {
    const trails = new Trails()
    walk(trails, 2)
    expect(trails.paths()).toHaveLength(0)
    walk(trails, 25)
    expect(trails.paths()).toHaveLength(1)
    expect(trails.paths()[0].strength).toBeGreaterThan(0)
  })
  it('grows over again when left alone', () => {
    const trails = new Trails()
    walk(trails, 30)
    for (let i = 0; i < 100; i++) {
      trails.fade(10)
    }
    expect(trails.paths()).toHaveLength(0)
  })
})
