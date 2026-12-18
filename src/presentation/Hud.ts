import { reckoning } from '../domain/civilization/era'
import { DEFAULT_GRID } from '../domain/world/GridSpec'
import { WORLD_SIZES } from '../domain/world/WorldSize'
import { CREDITS } from './credits'
import { type LifeAction, type Stats, type WorldSession } from '../application/WorldSession'
import { EVENTS, type EventId } from '../domain/events/EventSystem'
import { KINDS, SPECIES, type AnimalKind } from '../domain/life/species'
import { WEATHER, type WeatherKind } from '../domain/events/Weather'
import { TOOL_GROUPS, TOOLS, type Tool } from '../domain/tools/tools'
import { PRESETS } from '../domain/world/presets'
import { markKindOf, yearScale } from '../domain/chronicle/yearScale'
import { majorEntries } from '../domain/chronicle/weight'
import { dateOf, flowOf, LISTED_PACES, type PaceId } from '../domain/time/pace'
import { TEMPER_TITLES, TEMPERAMENTS, type Temperament } from '../domain/storyteller/Storyteller'
import { button, element, slider } from './dom'
import { Inspector } from './Inspector'
import { Minimap } from './Minimap'
import { Residents } from './Residents'

export interface HudActions {
  newWorld: (presetId: string, cells: number) => void
  undo: () => void
  shareLink: () => void
  photo: () => void
  toggleSound: () => boolean
  resetCamera: () => void
  overlay: (mode: number) => void
  layer: (index: number) => void
  slice: (fraction: number) => void
  dayCycle: (enabled: boolean) => void
  clouds: (visible: boolean) => void
  links: (visible: boolean) => void
  treeThinning: (enabled: boolean) => void
  rewind: (index: number) => void
  focus: (point: { x: number; z: number }, distance?: number) => void
  viewpoint: () => { x: number; z: number }
  cinema: (enabled: boolean) => void
  record: () => Promise<boolean>
  follow: (following: boolean) => void
  ride: (riding: boolean) => void
  labels: (visible: boolean) => void
}

export type Selection = { kind: 'tool'; tool: Tool } | { kind: 'event'; id: EventId } | { kind: 'inspect' } | { kind: 'life'; action: LifeAction; species: AnimalKind }

const PACE_HINTS: Record<PaceId, string> = { hour: 'час', day: 'день', week: 'неделя', month: 'месяц', year: 'год' }

const LIFE_ACTIONS: { action: LifeAction; title: string; hint: string }[] = [
  { action: 'release', title: 'Выпустить', hint: 'Щёлкните по земле, чтобы выпустить зверя' },
  { action: 'remove', title: 'Забрать', hint: 'Щёлкните по зверю или человеку' },
  { action: 'feed', title: 'Насыпать корм', hint: 'Щёлкните по земле, чтобы насыпать корм' },
  { action: 'settle', title: 'Новый житель', hint: 'Щёлкните рядом с поселением' },
]

const CHARTS: { key: keyof Stats; title: string; color: string; unit: (v: number) => string }[] = [
  { key: 'water', title: 'Вода на поверхности', color: '#4aa8ff', unit: v => `${Math.round(v / 1000)} тыс. м³` },
  { key: 'groundwater', title: 'Грунтовые воды', color: '#2f7fb8', unit: v => `${Math.round(v / 1000)} тыс. м³` },
  { key: 'vapor', title: 'Влага в воздухе', color: '#b7c9e0', unit: v => `${Math.round(v / 1000)} тыс. м³` },
  { key: 'rain', title: 'Осадки', color: '#7fb4ff', unit: v => `${(v * 1000).toFixed(2)} мм/с` },
  { key: 'co2', title: 'CO₂', color: '#c9a0ff', unit: v => `${Math.round(v)} ppm` },
  { key: 'aerosol', title: 'Пепел и дым в воздухе', color: '#9aa0a8', unit: v => `${v.toFixed(0)} %` },
  { key: 'green', title: 'Зелень', color: '#6fd36a', unit: v => `${v.toFixed(1)} %` },
  { key: 'lava', title: 'Лава', color: '#ff7a33', unit: v => `${Math.round(v / 1000)} тыс. м³` },
  { key: 'temperature', title: 'Температура', color: '#ffd24a', unit: v => `${v.toFixed(1)} °C` },
  { key: 'animals', title: 'Животные', color: '#d9a066', unit: v => String(v) },
  { key: 'wolves', title: 'Волки', color: '#a8adb8', unit: v => String(v) },
  { key: 'people', title: 'Люди', color: '#ffb3a0', unit: v => String(v) },
  { key: 'houses', title: 'Дома', color: '#e8706a', unit: v => String(v) },
]

export class Hud {
  radius = 28
  strength = 0.5
  selection: Selection = { kind: 'tool', tool: TOOLS[0] }
  private readonly date = element('strong')
  private readonly sky = element('span')
  private readonly fps = element('span', { className: 'muted' })
  private readonly probe = element('div', { className: 'probe' })
  private readonly toast = element('div', { className: 'toast' })
  private readonly toolButtons = new Map<string, HTMLButtonElement>()
  private readonly speedButtons = new Map<number, HTMLButtonElement>()
  private readonly weatherButtons = new Map<string, HTMLButtonElement>()
  private readonly chronicle = element('ul', { className: 'chronicle' })
  private everything = false
  private readonly charts = element('div', { className: 'charts' })
  private readonly timeline = element('div', { className: 'timeline' })
  private readonly years = element('div', { className: 'panel years', hidden: true })
  private drawnYears = ''
  private readonly presetSelect = element('select')
  private readonly sizeSelect = element('select', { title: 'Размер нового мира' }, ...WORLD_SIZES.map(size => element('option', { value: String(size.cells) }, size.title)))
  private readonly radiusSlider
  private readonly worldSliders: { sync: () => void }[] = []
  private readonly strain = element('p', { className: 'muted' })
  private toastTimer = 0
  private readonly speciesSelect = element('select')
  readonly inspector: Inspector
  private readonly residents: Residents
  private readonly minimap: Minimap
  
  constructor(
    root: HTMLElement,
    private readonly session: WorldSession,
    private readonly actions: HudActions,
    plot: number,
  ) {
    this.sizeSelect.value = String(Math.round(plot / DEFAULT_GRID.cellMeters))
    this.minimap = new Minimap(session, plot, point => actions.focus(point, 320))
    this.residents = new Residents(session, (point, subject) => {
      this.select({ kind: 'inspect' })
      this.inspector.show(subject)
      actions.focus(point, subject.type === 'town' ? 170 : 60)
    })
    this.inspector = new Inspector(session, following => actions.follow(following), riding => actions.ride(riding))
    this.radiusSlider = slider('Размер', 4, 140, 1, this.radius, v => (this.radius = v), v => `${v} м`)
    const strength = slider('Сила', 0.05, 1, 0.05, this.strength, v => (this.strength = v), v => `${Math.round(v * 100)} %`)
    const bottom = element(
      'footer',
      { className: 'panel bottom' },
      element('div', { className: 'brush' }, this.radiusSlider.root, strength.root),
      element('div', { className: 'past' }, element('span', { className: 'muted' }, 'Перемотка'), this.timeline),
      this.probe,
    )
    root.append(this.topBar(), this.toolbox(), this.sidebar(), bottom, this.inspector.root, this.minimap.root, this.years, this.toast, this.era)
    this.hint(root)
    this.select(this.selection)
    this.syncSpeed()
  }
  
  select(selection: Selection): void {
    this.selection = selection
    const id = selection.kind === 'tool' ? selection.tool.id : selection.kind === 'event' ? `event:${selection.id}` : selection.kind === 'life' ? `life:${selection.action}` : 'inspect'
    this.toolButtons.forEach((node, key) => node.classList.toggle('active', key === id))
  }
  
  nudgeRadius(delta: number): void {
    this.radius = Math.min(140, Math.max(4, this.radius + delta))
    this.radiusSlider.set(this.radius)
  }
  
  syncSpeed(): void {
    this.speedButtons.forEach((node, speed) => node.classList.toggle('active', speed === this.session.currentSpeed()))
  }
  
  syncWorld(): void {
    this.presetSelect.value = this.session.presetId()
    this.worldSliders.forEach(entry => entry.sync())
    this.syncSpeed()
  }
  
  setProbe(text: string): void {
    this.probe.textContent = text
  }
  
  say(text: string): void {
    this.toast.textContent = text
    this.toast.classList.add('shown')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('shown'), 2600)
  }
  
  private readonly era = element('div', { className: 'era' })
  
  refresh(fps: number): void {
    const { year, month, day, hour } = dateOf(this.session.elapsed())
    const fast = this.session.inChronicle()
    this.era.classList.toggle('shown', fast)
    if (fast) {
      const sum = reckoning(this.session.life.people.settlements(), this.session.chronicle.entries(), year)
      this.era.replaceChildren(element('strong', {}, `Год ${year}. ${sum.title}`), element('span', {}, `деревень ${sum.towns}, людей ${sum.people}, государств ${sum.states}`), ...(sum.lately ? [element('span', { className: 'muted' }, sum.lately)] : []))
    }
    const weather = this.session.weather.state()
    const speed = this.session.currentSpeed()
    const clock = speed > 0 && speed <= flowOf('hour') ? `, ${hour} ч` : ''
    this.date.textContent = this.session.inChronicle() ? `Год ${year}, ${month}` : `Год ${year}, ${month}, день ${day}${clock}`
    this.syncSpeed()
    const stats = this.session.stats().at(-1)
    this.sky.textContent = `${WEATHER[weather.kind].title}${stats ? `, ${Math.round(stats.temperature)} °C` : ''}, ${this.session.epochs.title().toLowerCase()}`
    this.fps.textContent = `${Math.round(fps)} fps`
    this.weatherButtons.forEach((node, key) => node.classList.toggle('active', this.session.weather.isForced() ? key === weather.kind : key === 'auto'))
    this.strain.textContent = `Напряжение в мире: ${Math.round(this.session.tension() * 100)} %`
    const drawn = `${this.session.chronicle.total()}:${this.everything}`
    if (this.chronicle.dataset.total !== drawn) {
      this.chronicle.dataset.total = drawn
      const all = this.session.chronicle.entries()
      const entries = this.everything ? all : majorEntries(all)
      this.chronicle.replaceChildren(
        ...entries.map(entry => {
          const item = element('li', {}, element('time', {}, `${entry.year}, ${entry.season.toLowerCase()}`), entry.text)
          const chain = this.session.chronicle.chain(entry)
          if (entry.because) {
            item.append(element('small', {}, `потому что ${entry.because}`))
          }
          if (entry.saga) {
            item.append(element('small', {}, `продолжение истории «${entry.saga}»`))
          }
          if (chain.length > 0 && !entry.because) {
            item.append(element('small', {}, `из-за: ${chain.map(link => link.text).join(' ← ')}`))
          }
          const point = entry.point
          if (point) {
            item.classList.add('linked')
            item.title = 'Показать место'
            item.addEventListener('click', () => this.actions.focus(point))
          }
          return item
        }),
      )
    }
    this.drawCharts()
    this.drawYears(year)
    this.inspector.refresh()
    this.residents.refresh()
    this.minimap.draw(this.actions.viewpoint())
    const history = this.session.history()
    if (this.timeline.childElementCount !== history.length || this.timeline.firstElementChild?.getAttribute('title') !== history[0]?.label) {
      this.timeline.replaceChildren(
        ...history.map((point, i) => {
          const node = button('', () => this.actions.rewind(i), 'moment')
          node.title = point.label
          return node
        }),
      )
    }
  }
  
  private topBar(): HTMLElement {
    for (const preset of PRESETS) {
      this.presetSelect.append(element('option', { value: preset.id }, preset.title))
    }
    const speeds = [{ value: 0, title: 'Пауза', hint: 'Мир стоит' }, ...LISTED_PACES.map(pace => ({ value: flowOf(pace.id), title: pace.title, hint: `1 секунда — ${PACE_HINTS[pace.id]}` }))].map(speed => {
      const node = button(speed.title, () => {
        this.session.setSpeed(speed.value)
        this.syncSpeed()
      })
      node.title = speed.hint
      this.speedButtons.set(speed.value, node)
      return node
    })
    const skips = [10, 50].map(years => {
      const node = button(`+${years} лет`, () => {
        this.session.skip(years)
        this.syncSpeed()
        this.say(`Летописец пропускает ${years} лет`)
      })
      node.title = 'Промотать и вернуть прежнюю скорость'
      return node
    })
    const vigil = element('input', { type: 'checkbox', checked: false })
    vigil.addEventListener('change', () => this.session.setVigil(vigil.checked))
    const sound = button('Звук: вкл', () => {
      sound.textContent = this.actions.toggleSound() ? 'Звук: выкл' : 'Звук: вкл'
    })
    const cinema = button('Кино', () => this.actions.cinema(cinema.classList.toggle('active')))
    const record = button('Запись', () => {
      void this.actions.record().then(active => {
        record.classList.toggle('active', active)
        record.textContent = active ? 'Стоп' : 'Запись'
      })
    })
    return element(
      'header',
      { className: 'panel top' },
      element('div', { className: 'group status' }, this.date, this.sky),
      element('div', { className: 'group' }, ...speeds),
      element('div', { className: 'group' }, ...skips, element('label', { className: 'check' }, vigil, 'Стоп на важном')),
      element('div', { className: 'group' }, this.presetSelect, this.sizeSelect, button('Новый мир', () => this.actions.newWorld(this.presetSelect.value, Number(this.sizeSelect.value)), 'accent'), button('Отменить', this.actions.undo)),
      element('div', { className: 'group' }, button('Ссылка', this.actions.shareLink)),
      element('div', { className: 'group' }, cinema, record, button('Фото', this.actions.photo), button('Камера', this.actions.resetCamera), button('Скрыть панели', () => document.body.classList.add('bare')), button('Лицензии', () => this.credits()), sound, this.fps),
    )
  }
  
  private toolbox(): HTMLElement {
    const aside = element('aside', { className: 'panel left' })
    const inspect = button('Осмотр', () => {
      this.select({ kind: 'inspect' })
      this.say('Щёлкните по зверю, поселению или земле')
    }, 'wide')
    this.toolButtons.set('inspect', inspect)
    aside.append(inspect)
    for (const kind of KINDS) {
      this.speciesSelect.append(element('option', { value: kind }, SPECIES[kind].name))
    }
    const choose = (action: LifeAction) => this.select({ kind: 'life', action, species: this.speciesSelect.value as AnimalKind })
    const life = LIFE_ACTIONS.map(entry => {
      const node = button(entry.title, () => {
        choose(entry.action)
        this.say(entry.hint)
      })
      this.toolButtons.set(`life:${entry.action}`, node)
      return node
    })
    this.speciesSelect.addEventListener('change', () => {
      choose('release')
      this.speciesSelect.blur()
    })
    aside.append(element('h3', {}, 'Обитатели'), this.speciesSelect, element('div', { className: 'grid' }, ...life))
    for (const group of TOOL_GROUPS) {
      const buttons = TOOLS.filter(tool => tool.group === group.id).map(tool => {
        const node = button(tool.title, () => this.select({ kind: 'tool', tool }))
        this.toolButtons.set(tool.id, node)
        return node
      })
      aside.append(element('h3', {}, group.title), element('div', { className: 'grid' }, ...buttons))
    }
    const events = EVENTS.map(event => {
      const node = button(event.title, () => {
        this.select({ kind: 'event', id: event.id })
        this.say('Щёлкните по земле, чтобы вызвать событие')
      })
      this.toolButtons.set(`event:${event.id}`, node)
      return node
    })
    const weather = (['auto', ...Object.keys(WEATHER)] as ('auto' | WeatherKind)[]).map(kind => {
      const node = button(kind === 'auto' ? 'Сама' : WEATHER[kind].title, () => this.session.forceWeather(kind === 'auto' ? null : kind))
      this.weatherButtons.set(kind, node)
      return node
    })
    aside.append(element('h3', {}, 'Стихии'), element('div', { className: 'grid' }, ...events), element('h3', {}, 'Погода'), element('div', { className: 'grid' }, ...weather))
    aside.append(element('p', { className: 'muted' }, 'Сдвиг: прокрутка, WASD или стрелки, в «Осмотре» перетаскивание левой. Поворот: Q и E, правая или Alt + левая. Масштаб к курсору: Command + прокрутка или щипок. Левая кнопка: действие. Пробел: пауза. [ ]: размер кисти. H: панели.'))
    return aside
  }
  
  private chroniclePage(): HTMLElement {
    const filters = [false, true].map(everything =>
      button(
        everything ? 'Всё' : 'Главное',
        () => {
          this.everything = everything
          filters.forEach((node, i) => node.classList.toggle('active', (i === 1) === everything))
        },
        everything ? '' : 'active',
      ),
    )
    return element('div', {}, element('div', { className: 'grid filter' }, ...filters), this.chronicle)
  }
  
  private sidebar(): HTMLElement {
    const settings = () => this.session.settings()
    const world = (title: string, key: keyof ReturnType<typeof settings>, min: number, max: number, step: number, format: (v: number) => string) => {
      const control = slider(title, min, max, step, settings()[key], v => this.session.updateSettings({ [key]: v }), format)
      this.worldSliders.push({ sync: () => control.set(settings()[key]) })
      return control.root
    }
    const percent = (v: number) => `${Math.round(v * 100)} %`
    const overlays = ['Обычный', 'Высоты', 'Влажность', 'Тепло']
    const overlayButtons = overlays.map((title, mode) =>
      button(
        title,
        () => {
          this.actions.overlay(mode)
          overlayButtons.forEach((node, i) => node.classList.toggle('active', i === mode))
        },
        mode === 0 ? 'active' : '',
      ),
    )
    const layers = ['Без слоя', 'Население', 'Голод', 'Болезни', 'Войны', 'Торговля', 'Государства']
    const layerButtons = layers.map((title, index) =>
      button(
        title,
        () => {
          this.actions.layer(index)
          layerButtons.forEach((node, i) => node.classList.toggle('active', i === index))
        },
        index === 0 ? 'active' : '',
      ),
    )
    const day = element('input', { type: 'checkbox', checked: true })
    day.addEventListener('change', () => this.actions.dayCycle(day.checked))
    const labels = element('input', { type: 'checkbox', checked: true })
    labels.addEventListener('change', () => this.actions.labels(labels.checked))
    const links = element('input', { type: 'checkbox', checked: false })
    links.addEventListener('change', () => this.actions.links(links.checked))
    const legend = element('p', { className: 'muted' }, 'Линии: золотая — союз, зелёная — дружба, красная — вражда, алая — война, цветная выше — обоз. Лучи — залежи.')
    const clouds = element('input', { type: 'checkbox', checked: true })
    clouds.addEventListener('change', () => this.actions.clouds(clouds.checked))
    const thinning = element('input', { type: 'checkbox', checked: false })
    thinning.addEventListener('change', () => this.actions.treeThinning(thinning.checked))
    const fate = element('select', {}, ...TEMPERAMENTS.map(temper => element('option', { value: temper }, `Судьба мира: ${TEMPER_TITLES[temper]}`)))
    fate.addEventListener('change', () => this.session.setTemperament(fate.value as Temperament))
    this.worldSliders.push({ sync: () => (fate.value = this.session.temperament()) })
    const pages = [
      { title: 'Летопись', body: this.chroniclePage() },
      { title: 'Жители', body: this.residents.root },
      { title: 'Графики', body: this.charts },
      {
        title: 'Законы',
        body: element(
          'div',
          {},
          fate,
          this.strain,
          world('Температура', 'baseTemperature', -20, 40, 1, v => `${v} °C`),
          world('Дожди', 'rainfall', 0, 3, 0.1, percent),
          world('Уровень моря', 'seaLevel', 0, 70, 1, v => (v === 0 ? 'нет' : `${v} м`)),
          world('Ветер', 'wind', 0, 2, 0.05, percent),
          world('Скорость геологии', 'geologySpeed', 0, 6, 0.25, v => `${v}x`),
          world('Частота катастроф', 'disasterFrequency', 0, 2, 0.05, percent),
          world('Климатические эпохи', 'epochs', 0, 1, 1, v => (v > 0 ? 'вкл' : 'выкл')),
        ),
      },
      {
        title: 'Вид',
        body: element(
          'div',
          {},
          element('div', { className: 'grid' }, ...overlayButtons),
          element('p', { className: 'muted' }, 'Слой над картой мира:'),
          element('div', { className: 'grid' }, ...layerButtons),
          slider('Разрез земли', 0.02, 1, 0.005, 1, v => this.actions.slice(v), v => (v >= 0.999 ? 'нет' : `${Math.round(v * 100)} %`)).root,
          element('label', { className: 'check' }, day, 'Смена дня и ночи'),
          element('label', { className: 'check' }, clouds, 'Облака'),
          element('label', { className: 'check' }, links, 'Связи, обозы и залежи'),
          legend,
          element('label', { className: 'check' }, labels, 'Подписи над головой'),
          element('label', { className: 'check' }, thinning, 'Уменьшать деревья вблизи'),
        ),
      },
    ]
    const tabs = pages.map((page, i) => {
      page.body.classList.add('page')
      page.body.hidden = i !== 0
      return button(
        page.title,
        () => {
          pages.forEach((other, j) => (other.body.hidden = j !== i))
          tabs.forEach((tab, j) => tab.classList.toggle('active', j === i))
        },
        i === 0 ? 'active' : '',
      )
    })
    return element('aside', { className: 'panel right' }, element('nav', {}, ...tabs), ...pages.map(page => page.body))
  }
  
  private credits(): void {
    const open = document.querySelector('.credits')
    if (open) {
      open.remove()
      return
    }
    const card = element('section', { className: 'panel credits' }, element('h3', {}, 'Лицензии и источники'), ...CREDITS.map(credit => element('p', {}, element('b', {}, `${credit.title}: `), credit.note)))
    card.append(button('Закрыть', () => card.remove(), 'accent wide'))
    document.body.append(card)
  }
  
  private hint(root: HTMLElement): void {
    if (localStorage.getItem('world-hint')) {
      return
    }
    const lines = ['Прокрутка двигает камеру, Command + прокрутка приближает.', 'Правая кнопка поворачивает, WASD и стрелки тоже двигают.', 'Слева инструменты: лепите землю, выпускайте зверей, вызывайте стихии.', '«Осмотр» и вкладка «Жители» покажут, кто чем занят.']
    const card = element('section', { className: 'panel hint' }, element('h3', {}, 'Как играть'), ...lines.map(line => element('p', {}, line)))
    card.append(
      button('Понятно', () => {
        localStorage.setItem('world-hint', '1')
        card.remove()
      }, 'accent wide'),
    )
    root.append(card)
  }
  
  private drawYears(year: number): void {
    const journey = this.session.journeyYears()
    this.years.hidden = year < 2 && !journey
    if (this.years.hidden) {
      return
    }
    const scale = yearScale(this.session.chronicle.entries(), year, journey)
    const drawn = `${this.session.chronicle.total()}:${year}:${scale.from}:${scale.to}`
    if (drawn === this.drawnYears) {
      return
    }
    this.drawnYears = drawn
    const place = <T extends HTMLElement>(node: T, at: number): T => {
      node.style.left = `${Math.min(1, Math.max(0, at)) * 100}%`
      return node
    }
    const track = element('div', { className: 'track' })
    const passed = element('i', { className: 'passed' })
    passed.style.width = `${Math.min(1, scale.now) * 100}%`
    track.append(passed)
    for (const tick of scale.ticks) {
      track.append(place(element('span', { className: 'tick' }, String(tick)), (tick - scale.from) / (scale.to - scale.from)))
    }
    for (const mark of scale.marks) {
      const node = place(button('', () => (mark.point ? this.actions.focus(mark.point) : undefined), `mark ${mark.kind}`), mark.at)
      node.title = `Год ${mark.year}: ${mark.text}${mark.count > 1 ? ` (и ещё ${mark.count - 1})` : ''}`
      track.append(node)
    }
    const caption = scale.journey ? `Пропуск: ${scale.journey.done} из ${scale.journey.total} лет` : `Год ${year}`
    this.years.replaceChildren(element('span', { className: 'muted' }, caption), track)
  }
  
  private drawHistory(figure: Element): void {
    const years = this.session.yearbook.years()
    figure.firstElementChild!.textContent = years.length > 0 ? `Годы: жителей ${years.at(-1)!.people}, деревень ${years.at(-1)!.towns}` : 'Годы: пока не прошло ни одного'
    const canvas = figure.lastElementChild as HTMLCanvasElement
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, canvas.width, canvas.height)
    if (years.length < 2) {
      return
    }
    const first = years[0].year
    const span = years.at(-1)!.year - first || 1
    const across = (year: number) => ((year - first) / span) * canvas.width
    context.strokeStyle = 'rgba(255, 110, 80, 0.5)'
    context.lineWidth = 2
    const marked = new Set<number>()
    for (const entry of this.session.chronicle.entries()) {
      if (markKindOf(entry.topic) === 'trouble' && entry.year >= first && !marked.has(entry.year)) {
        marked.add(entry.year)
        context.beginPath()
        context.moveTo(across(entry.year), 0)
        context.lineTo(across(entry.year), canvas.height)
        context.stroke()
      }
    }
    const line = (pick: (item: (typeof years)[number]) => number, color: string) => {
      const top = Math.max(...years.map(pick)) || 1
      context.strokeStyle = color
      context.lineWidth = 3
      context.beginPath()
      years.forEach((item, i) => context[i === 0 ? 'moveTo' : 'lineTo'](across(item.year), canvas.height - 6 - (pick(item) / top) * (canvas.height - 12)))
      context.stroke()
    }
    line(item => item.towns, '#ffb347')
    line(item => item.people, '#6fb0ff')
  }
  
  private drawCharts(): void {
    if (this.charts.hidden) {
      return
    }
    const stats = this.session.stats()
    if (this.charts.childElementCount === 0) {
      this.charts.append(element('figure', {}, element('figcaption'), element('canvas', { width: 440, height: 110 })))
      for (const chart of CHARTS) {
        this.charts.append(element('figure', {}, element('figcaption'), element('canvas', { width: 440, height: 80 })))
      }
    }
    this.drawHistory(this.charts.children[0])
    CHARTS.forEach((chart, i) => {
      const figure = this.charts.children[i + 1]
      const values = stats.map(entry => entry[chart.key])
      figure.firstElementChild!.textContent = `${chart.title}: ${chart.unit(values.at(-1) ?? 0)}`
      const canvas = figure.lastElementChild as HTMLCanvasElement
      const context = canvas.getContext('2d')!
      context.clearRect(0, 0, canvas.width, canvas.height)
      if (values.length < 2) {
        return
      }
      const low = Math.min(...values)
      const range = Math.max(...values) - low || 1
      context.strokeStyle = chart.color
      context.lineWidth = 3
      context.beginPath()
      values.forEach((value, j) => context.lineTo((j / (values.length - 1)) * canvas.width, canvas.height - 6 - ((value - low) / range) * (canvas.height - 12)))
      context.stroke()
    })
  }
}
