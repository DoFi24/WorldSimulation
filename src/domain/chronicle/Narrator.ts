import type { Topic } from './Chronicle'

export interface Reading {
  burning: number
  water: number
  aerosol: number
  co2: number
  rain: number
  green: number
}

export class Narrator {
  private fire = false
  private ash = false
  private carbon = false
  private flood = false
  private bare = false
  private usualWater: number | null = null
  private usualGreen: number | null = null
  
  reset(): void {
    this.fire = this.ash = this.carbon = this.flood = this.bare = false
    this.usualWater = null
    this.usualGreen = null
  }
  
  observe(reading: Reading): { text: string; topic: Topic }[] {
    const notes: { text: string; topic: Topic }[] = []
    const switched = (state: boolean, on: boolean, off: boolean, topic: Topic, begins: string, ends: string): boolean => {
      if (!state && on) {
        notes.push({ text: begins, topic })
        return true
      }
      if (state && off) {
        notes.push({ text: ends, topic: 'recovery' })
        return false
      }
      return state
    }
    this.fire = switched(this.fire, reading.burning > 0.002, reading.burning < 0.0001, 'fire', 'Огонь расходится по растительности', reading.rain > 0.0005 ? 'Дождь потушил пожар' : 'Пожар погас: топливо кончилось или его залило')
    this.ash = switched(this.ash, reading.aerosol > 0.3, reading.aerosol < 0.08, 'ash', 'Пепел и дым закрыли небо: холодает', 'Небо очистилось, тепло возвращается')
    this.carbon = switched(this.carbon, reading.co2 > 490, reading.co2 < 445, 'carbon', 'Углекислого газа стало больше: климат теплеет', 'Растения вернули углекислый газ к норме')
    this.usualWater ??= reading.water
    this.usualGreen ??= reading.green
    const base = Math.max(this.usualWater, 60000)
    this.flood = switched(this.flood, reading.water > base * 2.2, reading.water < base * 1.4, 'water', 'Паводок: вода вышла из берегов', 'Вода вернулась в русла')
    this.bare = switched(this.bare, reading.green < this.usualGreen * 0.5, reading.green > this.usualGreen * 0.8, 'bare', 'Земля оголилась: усиливается размыв почвы', 'Растительность восстановилась и держит почву')
    this.usualWater += (reading.water - this.usualWater) * 0.01
    this.usualGreen += (reading.green - this.usualGreen) * 0.002
    return notes
  }
}
