export type DeathCause = 'старость' | 'голод' | 'холод' | 'болезнь' | 'хищник' | 'насилие' | 'стихия' | 'роды' | 'несчастный случай'

export interface Death {
  id: number
  town: number
  name: string
  age: number
  cause: DeathCause
}
