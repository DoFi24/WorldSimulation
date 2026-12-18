export interface Credit {
  title: string
  note: string
}

export const CREDITS: Credit[] = [
  { title: 'Деревья и кусты', note: 'Kenney Nature Kit 2.1, лицензия CC0 (kenney.nl)' },
  { title: 'Высоты городов', note: 'SRTM 30 м, NASA/USGS, общественное достояние, через OpenTopoData' },
  { title: 'Реки и каналы городов', note: '© участники OpenStreetMap, лицензия ODbL (openstreetmap.org/copyright)' },
  { title: 'Графика', note: 'three.js, лицензия MIT' },
  { title: 'Сборка и тесты', note: 'Vite и Vitest, лицензия MIT; TypeScript, лицензия Apache 2.0' },
  { title: 'Текстуры земли и небо', note: 'трава, почва, камень, гравий, снег, песок и панорама неба: источник и лицензия уточняются' },
]
