export interface PointerHandlers {
  hover: (x: number, y: number) => void
  leave: () => void
  start: (x: number, y: number) => void
  move: (x: number, y: number) => void
  end: () => void
}

export function attachPointer(canvas: HTMLCanvasElement, handlers: PointerHandlers): void {
  let active: number | null = null
  const finish = () => {
    if (active === null) {
      return
    }
    active = null
    handlers.end()
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.altKey) {
      return
    }
    active = event.pointerId
    canvas.setPointerCapture(event.pointerId)
    handlers.start(event.clientX, event.clientY)
  })
  canvas.addEventListener('pointermove', event => {
    handlers.hover(event.clientX, event.clientY)
    if (active === event.pointerId) {
      handlers.move(event.clientX, event.clientY)
    }
  })
  canvas.addEventListener('pointerleave', () => handlers.leave())
  canvas.addEventListener('pointerup', finish)
  canvas.addEventListener('pointercancel', finish)
  canvas.addEventListener('lostpointercapture', finish)
  window.addEventListener('blur', finish)
}
