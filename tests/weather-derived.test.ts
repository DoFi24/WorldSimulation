import { describe, expect, it } from 'vitest'
import { Weather, type Observed } from '../src/domain/events/Weather'
import { YEAR_SECONDS } from '../src/domain/time/Calendar'

const sky = (over: Partial<Observed> = {}): Observed => ({ rain: 0, cloud: 0.01, temperature: 15, wind: 0.8, windAngle: 0.3, humidity: 0.6, ...over })

describe('weather that is only a description of the sky', () => {
  it('calls a clear sky clear and a clouded one cloudy', () => {
    const weather = new Weather()
    weather.observe(sky(), 1)
    expect(weather.state().kind).toBe('clear')
    weather.observe(sky({ cloud: 0.15 }), 1)
    expect(weather.state().kind).toBe('cloudy')
  })

  it('rains where rain falls, and snows where it falls in the cold', () => {
    const weather = new Weather()
    weather.observe(sky({ rain: 0.0012, cloud: 0.15 }), 1)
    expect(weather.state().kind).toBe('rain')
    weather.observe(sky({ rain: 0.0012, cloud: 0.15, temperature: -3 }), 1)
    expect(weather.state().kind).toBe('snow')
  })

  it('is a storm only when it pours in the warmth', () => {
    const weather = new Weather()
    weather.observe(sky({ rain: 0.004, cloud: 0.18, temperature: 22 }), 1)
    expect(weather.state().kind).toBe('storm')
    weather.observe(sky({ rain: 0.004, cloud: 0.18, temperature: 6 }), 1)
    expect(weather.state().kind).not.toBe('storm')
  })

  it('becomes a drought after a long dry heat, and ends with the first rain', () => {
    const weather = new Weather()
    for (let t = 0; t < YEAR_SECONDS * 0.5; t += 20) {
      weather.observe(sky({ temperature: 26 }), 20)
    }
    expect(weather.state().kind).toBe('drought')
    weather.observe(sky({ rain: 0.0015, cloud: 0.15, temperature: 24 }), 1)
    expect(weather.state().kind).not.toBe('drought')
  })

  it('lets the player force a weather for as long as he likes, and a story hold it for a time', () => {
    const weather = new Weather()
    weather.force('storm')
    weather.observe(sky(), 1)
    expect(weather.state().kind).toBe('storm')
    expect(weather.state().rain).toBeGreaterThan(0)
    expect(weather.state().rain).toBeLessThanOrEqual(1)
    weather.force(null)
    weather.spell('fog', 30)
    expect(weather.state().kind).toBe('fog')
    weather.advance(40)
    weather.observe(sky(), 1)
    expect(weather.state().kind).toBe('clear')
  })
})
