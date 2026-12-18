import { describe, expect, it } from 'vitest'
import type { Resident } from '../src/domain/people/Folk'
import { gift, inherit, practise, seasoned } from '../src/domain/people/skill'

const person = (over: Partial<Resident> = {}): Resident => ({ id: 1, town: 1, name: 'А', age: 30, job: 'smith', state: 'work', house: 0, hx: 0, hz: 0, tx: null, tz: null, carrying: null, quarry: null, timer: 0, ill: 0, x: 0, z: 0, heading: 0, course: 0, speed: 0, pace: 0, stride: 0, ...over })

describe('mastery', () => {
  it('practice raises skill and skill raises the yield', () => {
    const smith = person()
    const before = gift(smith)
    for (let k = 0; k < 40; k++) {
      practise(smith, [])
    }
    expect(smith.skill).toBeGreaterThan(0.4)
    expect(gift(smith)).toBeGreaterThan(before)
    expect(smith.skill).toBeLessThanOrEqual(1)
  })

  it('an apprentice beside a master learns faster than one alone', () => {
    const alone = person()
    const taught = person({ id: 2 })
    const master = person({ id: 3, skill: 0.9, x: 5 })
    for (let k = 0; k < 10; k++) {
      practise(alone, [])
      practise(taught, [master])
    }
    expect(taught.skill!).toBeGreaterThan(alone.skill! * 1.5)
  })

  it('a child often takes up the parent trade and keeps part of the skill', () => {
    const parent = person({ id: 5, job: 'potter', skill: 0.8 })
    expect(inherit([parent], [], 0.1, 'farmer')).toEqual({ job: 'potter', skill: 0.8 * 0.3 })
    expect(inherit([parent], [], 0.7, 'farmer').job).toBe('farmer')
  })

  it('older settlers start more skilled than the young', () => {
    expect(seasoned(55, 0.8)).toBeGreaterThan(seasoned(20, 0.8))
    expect(seasoned(16, 1)).toBe(0)
  })
})
