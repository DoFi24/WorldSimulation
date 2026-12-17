export class Recorder {
  private active: MediaRecorder | null = null
  
  constructor(private readonly canvas: HTMLCanvasElement) {}
  
  recording(): boolean {
    return this.active !== null
  }
  
  start(): void {
    const chunks: Blob[] = []
    const recorder = new MediaRecorder(this.canvas.captureStream(30), { mimeType: 'video/webm', videoBitsPerSecond: 12_000_000 })
    recorder.ondataavailable = event => chunks.push(event.data)
    recorder.start(1000)
    this.active = recorder
    this.finished = new Promise(resolve => (recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))))
  }
  
  stop(): Promise<Blob | null> {
    const recorder = this.active
    if (!recorder) {
      return Promise.resolve(null)
    }
    this.active = null
    recorder.stop()
    return this.finished
  }
  
  private finished: Promise<Blob | null> = Promise.resolve(null)
}
