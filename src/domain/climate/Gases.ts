export interface GasSources {
  burning: number
  molten: number
  green: number
  eruptions: number
  industry?: number
}

export interface GasEffects {
  temperature: number
  light: number
  acidity: number
  fertilization: number
}

const BASE_CARBON = 420

export class Gases {
  private co2 = BASE_CARBON
  private aerosol = 0
  
  state(): { co2: number; aerosol: number } {
    return { co2: this.co2, aerosol: this.aerosol }
  }
  
  restore(state: { co2: number; aerosol: number }): void {
    this.co2 = state.co2
    this.aerosol = state.aerosol
  }
  
  reset(): void {
    this.restore({ co2: BASE_CARBON, aerosol: 0 })
  }
  
  advance(seconds: number, sources: GasSources): void {
    const released = sources.burning * 15 + sources.molten * 8 + sources.eruptions * 1.5 + (sources.industry ?? 0) * 0.35
    const absorbed = (this.co2 - BASE_CARBON) * 0.006 * (0.3 + sources.green)
    this.co2 = Math.max(300, this.co2 + (released - absorbed) * seconds)
    const dust = sources.eruptions * 0.03 + sources.burning * 0.05 + sources.molten * 0.03
    this.aerosol = Math.min(1, Math.max(0, this.aerosol + (dust - this.aerosol * 0.025) * seconds))
  }
  
  effects(): GasEffects {
    return {
      temperature: 6 * Math.log2(this.co2 / BASE_CARBON) - 4 * this.aerosol,
      light: 1 - this.aerosol * 0.55,
      acidity: Math.max(0, this.aerosol - 0.25),
      fertilization: 1 + (this.co2 - BASE_CARBON) / 1500,
    }
  }
}
