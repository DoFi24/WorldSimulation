type Child = Node | string

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, properties: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), properties)
  node.append(...children)
  return node
}

export function button(title: string, onClick: () => void, className = ''): HTMLButtonElement {
  const node = element('button', { type: 'button', className }, title)
  node.addEventListener('click', () => {
    onClick()
    node.blur()
  })
  return node
}

export function slider(title: string, min: number, max: number, step: number, value: number, onInput: (value: number) => void, format = (v: number) => String(v)) {
  const input = element('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) })
  const output = element('output', {}, format(value))
  input.addEventListener('input', () => {
    output.textContent = format(input.valueAsNumber)
    onInput(input.valueAsNumber)
  })
  input.addEventListener('change', () => input.blur())
  const root = element('label', { className: 'slider' }, element('span', {}, title), output, input)
  const set = (next: number) => {
    input.value = String(next)
    output.textContent = format(next)
  }
  return { root, set }
}
