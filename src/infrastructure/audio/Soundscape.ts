import type { Voices } from './voices'

export interface SoundState {
  rain: number
  wind: number
  rumble: number
  fire: number
  birds: number
}

export class Soundscape {
  private context: AudioContext | null = null
  private layers: { rain: GainNode; wind: GainNode; rumble: GainNode; master: GainNode } | null = null
  private noise: AudioBuffer | null = null
  private muted = false
  
  start(): void {
    if (this.context) {
      void this.context.resume()
      return
    }
    const context = new AudioContext()
    const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    const master = context.createGain()
    master.gain.value = this.muted ? 0 : 0.5
    master.connect(context.destination)
    const layer = (type: BiquadFilterType, frequency: number) => {
      const source = context.createBufferSource()
      source.buffer = noise
      source.loop = true
      const filter = context.createBiquadFilter()
      filter.type = type
      filter.frequency.value = frequency
      const gain = context.createGain()
      gain.gain.value = 0
      source.connect(filter).connect(gain).connect(master)
      source.start()
      return gain
    }
    this.context = context
    this.noise = noise
    this.layers = { rain: layer('highpass', 1800), wind: layer('bandpass', 360), rumble: layer('lowpass', 70), master }
  }
  
  toggle(): boolean {
    this.muted = !this.muted
    if (this.layers) {
      this.layers.master.gain.value = this.muted ? 0 : 0.5
    }
    return this.muted
  }
  
  update(seconds: number, state: SoundState): void {
    if (!this.context || !this.layers) {
      return
    }
    const now = this.context.currentTime
    this.layers.rain.gain.setTargetAtTime(state.rain * 0.22, now, 0.4)
    this.layers.wind.gain.setTargetAtTime(Math.min(0.5, state.wind * 0.16), now, 0.6)
    this.layers.rumble.gain.setTargetAtTime(state.rumble * 2.4, now, 0.15)
    if (Math.random() < state.fire * seconds * 30) {
      this.burst(0.03, 2600, 0.12)
    }
    if (Math.random() < state.birds * seconds * 0.7) {
      this.chirp()
    }
  }
  
  voices(seconds: number, levels: Voices): void {
    const calls: Record<keyof Voices, { rate: number; play: () => void }> = {
      wolf: { rate: 0.12, play: () => this.tone('sine', [320, 640, 610, 420], 2.2, 0.07) },
      sheep: { rate: 0.5, play: () => this.tone('sawtooth', [420, 390, 430, 380], 0.6, 0.035, 14) },
      cow: { rate: 0.3, play: () => this.tone('sawtooth', [150, 130, 105], 1.3, 0.06) },
      chicken: { rate: 0.7, play: () => this.tone('square', [760, 520, 880], 0.16, 0.025) },
      frog: { rate: 1, play: () => this.tone('square', [190, 260, 170], 0.14, 0.03, 40) },
      dog: { rate: 0.4, play: () => this.tone('sawtooth', [520, 300], 0.14, 0.07) },
      talk: { rate: 2.4, play: () => this.tone('triangle', [180 + Math.random() * 220, 150 + Math.random() * 180], 0.12, 0.025) },
      work: { rate: 1.4, play: () => this.burst(0.07, 900 + Math.random() * 900, 0.2) },
    }
    for (const [name, call] of Object.entries(calls) as [keyof Voices, { rate: number; play: () => void }][]) {
      if (Math.random() < levels[name] * call.rate * seconds) {
        call.play()
      }
    }
  }
  
  private tone(type: OscillatorType, pitches: number[], length: number, volume: number, wobble = 0): void {
    if (!this.context || !this.layers) {
      return
    }
    const now = this.context.currentTime
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    const shift = 0.9 + Math.random() * 0.2
    oscillator.type = type
    oscillator.frequency.setValueAtTime(pitches[0] * shift, now)
    pitches.slice(1).forEach((pitch, i) => oscillator.frequency.linearRampToValueAtTime(pitch * shift, now + (length * (i + 1)) / (pitches.length - 1)))
    if (wobble > 0) {
      const tremolo = this.context.createOscillator()
      const depth = this.context.createGain()
      tremolo.frequency.value = wobble
      depth.gain.value = pitches[0] * 0.06
      tremolo.connect(depth).connect(oscillator.frequency)
      tremolo.start(now)
      tremolo.stop(now + length)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + Math.min(0.08, length / 3))
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    oscillator.connect(gain).connect(this.layers.master)
    oscillator.start(now)
    oscillator.stop(now + length)
  }
  
  thunder(): void {
    this.burst(2.2, 260, 0.9)
  }
  
  boom(): void {
    this.burst(3.2, 140, 1.4)
  }
  
  private burst(length: number, frequency: number, volume: number): void {
    if (!this.context || !this.layers) {
      return
    }
    const source = this.context.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    const filter = this.context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = frequency
    const gain = this.context.createGain()
    const now = this.context.currentTime
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + length)
    source.connect(filter).connect(gain).connect(this.layers.master)
    source.start()
    source.stop(now + length)
  }
  
  private chirp(): void {
    if (!this.context || !this.layers) {
      return
    }
    const now = this.context.currentTime
    const base = 2200 + Math.random() * 1800
    for (let i = 0; i < 3; i++) {
      const oscillator = this.context.createOscillator()
      const gain = this.context.createGain()
      const at = now + i * 0.11
      oscillator.frequency.setValueAtTime(base, at)
      oscillator.frequency.exponentialRampToValueAtTime(base * 1.35, at + 0.07)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.05, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.09)
      oscillator.connect(gain).connect(this.layers.master)
      oscillator.start(at)
      oscillator.stop(at + 0.1)
    }
  }
}
