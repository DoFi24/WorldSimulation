import { StampMode, type Stamp, type StampModeId } from '../sim/Stamp'

export type ToolGroup = 'sculpt' | 'matter' | 'nature' | 'objects'

export interface Tool {
  id: string
  title: string
  group: ToolGroup
  mode: StampModeId
  rate: number
  once?: boolean
}

export const TOOL_GROUPS: { id: ToolGroup; title: string }[] = [
  { id: 'sculpt', title: 'Лепка' },
  { id: 'matter', title: 'Вещества' },
  { id: 'nature', title: 'Природа' },
  { id: 'objects', title: 'Объекты' },
]

export const TOOLS: Tool[] = [
  { id: 'raise', title: 'Поднять', group: 'sculpt', mode: StampMode.raise, rate: 22 },
  { id: 'lower', title: 'Опустить', group: 'sculpt', mode: StampMode.lower, rate: 22 },
  { id: 'smooth', title: 'Сгладить', group: 'sculpt', mode: StampMode.smooth, rate: 8 },
  { id: 'level', title: 'Выровнять', group: 'sculpt', mode: StampMode.level, rate: 5 },
  { id: 'channel', title: 'Русло', group: 'sculpt', mode: StampMode.channel, rate: 26 },
  { id: 'water', title: 'Вода', group: 'matter', mode: StampMode.water, rate: 12 },
  { id: 'drain', title: 'Осушить', group: 'matter', mode: StampMode.drain, rate: 20 },
  { id: 'lava', title: 'Лава', group: 'matter', mode: StampMode.lava, rate: 9 },
  { id: 'sand', title: 'Песок', group: 'matter', mode: StampMode.sand, rate: 12 },
  { id: 'clay', title: 'Глина', group: 'matter', mode: StampMode.clay, rate: 12 },
  { id: 'soil', title: 'Почва', group: 'matter', mode: StampMode.soil, rate: 12 },
  { id: 'gravel', title: 'Гравий', group: 'matter', mode: StampMode.gravel, rate: 12 },
  { id: 'ash', title: 'Пепел', group: 'matter', mode: StampMode.ash, rate: 10 },
  { id: 'snow', title: 'Снег', group: 'matter', mode: StampMode.snow, rate: 6 },
  { id: 'rock', title: 'Скала', group: 'matter', mode: StampMode.rock, rate: 18 },
  { id: 'grass', title: 'Трава', group: 'nature', mode: StampMode.grass, rate: 3 },
  { id: 'forest', title: 'Лес', group: 'nature', mode: StampMode.forest, rate: 3 },
  { id: 'ignite', title: 'Поджечь', group: 'nature', mode: StampMode.ignite, rate: 4 },
  { id: 'cloud', title: 'Туча', group: 'nature', mode: StampMode.cloud, rate: 2.5 },
  { id: 'freeze', title: 'Мороз', group: 'nature', mode: StampMode.freeze, rate: 40 },
  { id: 'heat', title: 'Жар', group: 'nature', mode: StampMode.heat, rate: 60 },
  { id: 'spring', title: 'Родник', group: 'objects', mode: StampMode.spring, rate: 1, once: true },
  { id: 'vent', title: 'Жерло', group: 'objects', mode: StampMode.vent, rate: 1, once: true },
  { id: 'plug', title: 'Убрать источник', group: 'objects', mode: StampMode.plug, rate: 1 },
]

export interface ToolContact {
  x: number
  z: number
  radius: number
  strength: number
  startHeight: number
  seconds: number
  dirX: number
  dirZ: number
}

export function toolStamp(tool: Tool, contact: ToolContact): Stamp {
  const { x, z, radius, strength, startHeight, seconds, dirX, dirZ } = contact
  const amount = tool.once ? tool.rate * strength : tool.rate * strength * seconds
  return { mode: tool.mode, x, z, radius: tool.once ? Math.min(radius, 8) : radius, amount, startHeight, dirX, dirZ }
}
