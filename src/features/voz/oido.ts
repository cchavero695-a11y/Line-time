// Oído: escucha el micrófono y detecta solo cuándo empiezas y terminas de hablar.
// Solo ese pedacito se manda a Gemini, así no se gasta mientras estás en silencio.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type EstadoOido = 'apagado' | 'esperando' | 'hablando'

export class Oido {
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private proc: ScriptProcessorNode | null = null
  private src: MediaStreamAudioSourceNode | null = null
  private previo: Float32Array[] = []
  private trozo: Float32Array[] = []
  private silencio = 0
  private voz = 0
  private piso = 0.01
  private forzado = false
  automatico = true
  estado: EstadoOido = 'apagado'
  onEstado: (e: EstadoOido) => void = () => {}
  onFrase: (wavBase64: string, segundos: number) => void = () => {}

  /** Nivel de voz del último bloque (0..1), para el medidor de «Probar micrófono». */
  nivel = 0
  /** Nivel máximo desde que se encendió (para saber si de verdad llega sonido). */
  maxNivel = 0
  /** Datos técnicos para el registro. */
  info() {
    const t = this.stream?.getAudioTracks()[0]
    return `${this.ctx?.state || 'sin audio'}, ${this.ctx?.sampleRate || 0} Hz, pista ${t ? t.readyState + (t.muted ? ' silenciada' : '') : 'ninguna'}`
  }
  async encender() {
    if (this.ctx) return
    // iPad: el sonido solo se puede activar en el MISMO instante del toque, antes de cualquier espera
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext
    const ctx = new AC() as AudioContext
    this.ctx = ctx
    this.maxNivel = 0
    const reanudar = ctx.state === 'suspended' ? ctx.resume() : Promise.resolve()
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch (e) {
      void ctx.close()
      this.ctx = null
      throw e
    }
    await reanudar
    if (this.ctx !== ctx) {
      // se apagó mientras el iPad pedía el micrófono
      this.stream?.getTracks().forEach((t) => t.stop())
      return
    }
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
    this.src = this.ctx.createMediaStreamSource(this.stream)
    this.proc = this.ctx.createScriptProcessor(2048, 1, 1)
    const mudo = this.ctx.createGain()
    mudo.gain.value = 0
    this.src.connect(this.proc)
    this.proc.connect(mudo)
    mudo.connect(this.ctx.destination)
    this.proc.onaudioprocess = (ev) => this.bloque(new Float32Array(ev.inputBuffer.getChannelData(0)))
    this.poner('esperando')
  }
  apagar() {
    try {
      this.proc?.disconnect()
      this.src?.disconnect()
      this.stream?.getTracks().forEach((t) => t.stop())
      void this.ctx?.close()
    } catch {
      /* nada */
    }
    this.ctx = this.stream = this.proc = this.src = null
    this.trozo = []
    this.previo = []
    this.poner('apagado')
  }
  /** Mantener pulsado: graba todo mientras el dedo está puesto. */
  empezarForzado() {
    this.forzado = true
    this.trozo = [...this.previo]
    this.poner('hablando')
  }
  terminarForzado() {
    this.forzado = false
    this.cerrarFrase(true)
  }
  private poner(e: EstadoOido) {
    if (this.estado !== e) {
      this.estado = e
      this.onEstado(e)
    }
  }
  private bloque(x: Float32Array) {
    if (!this.ctx) return
    const sr = this.ctx.sampleRate,
      dur = x.length / sr
    let s = 0
    for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!
    const rms = Math.sqrt(s / x.length)
    this.nivel = rms
    if (rms > this.maxNivel) this.maxNivel = rms
    if (this.forzado) {
      this.trozo.push(x)
      if (this.trozo.length * dur > 30) this.terminarForzado() // nunca se queda grabando para siempre
      return
    }
    if (this.estado !== 'hablando') {
      // ruido de fondo: se va acomodando solo
      this.piso = this.piso * 0.97 + Math.min(rms, 0.05) * 0.03
      this.previo.push(x)
      while (this.previo.length * dur > 0.45) this.previo.shift()
    }
    if (!this.automatico) return
    const umbral = Math.max(0.012, this.piso * 3)
    if (this.estado === 'esperando') {
      if (rms > umbral) {
        if (++this.voz >= 2) {
          this.trozo = [...this.previo]
          this.silencio = 0
          this.poner('hablando')
        }
      } else this.voz = 0
      return
    }
    if (this.estado === 'hablando') {
      this.trozo.push(x)
      this.silencio = rms > umbral * 0.7 ? 0 : this.silencio + dur
      const total = this.trozo.length * dur
      if (this.silencio > 0.6 || total > 25) this.cerrarFrase(false)
    }
  }
  private cerrarFrase(forzado: boolean) {
    if (!this.ctx) return
    const sr = this.ctx.sampleRate
    const n = this.trozo.reduce((a, b) => a + b.length, 0)
    const segundos = n / sr
    const datos = this.trozo
    this.trozo = []
    this.voz = 0
    this.silencio = 0
    this.poner('esperando')
    if (segundos < (forzado ? 0.3 : 0.6)) return
    const todo = new Float32Array(n)
    let o = 0
    for (const b of datos) {
      todo.set(b, o)
      o += b.length
    }
    this.onFrase(wav16k(todo, sr), segundos)
  }
}

/** Pasa el audio a WAV mono de 16 kHz en base64 (lo que Gemini entiende). */
export function wav16k(x: Float32Array, sr: number): string {
  const k = sr / 16000,
    L = Math.floor(x.length / k),
    y = new Int16Array(L)
  for (let i = 0; i < L; i++) {
    const a = Math.floor(i * k),
      b = Math.min(x.length, Math.floor((i + 1) * k))
    let s = 0
    for (let q = a; q < b; q++) s += x[q]!
    const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)))
    y[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  const buf = new ArrayBuffer(44 + y.byteLength),
    d = new DataView(buf)
  const w = (o: number, t: string) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF')
  d.setUint32(4, 36 + y.byteLength, true)
  w(8, 'WAVE')
  w(12, 'fmt ')
  d.setUint32(16, 16, true)
  d.setUint16(20, 1, true)
  d.setUint16(22, 1, true)
  d.setUint32(24, 16000, true)
  d.setUint32(28, 32000, true)
  d.setUint16(32, 2, true)
  d.setUint16(34, 16, true)
  w(36, 'data')
  d.setUint32(40, y.byteLength, true)
  new Uint8Array(buf, 44).set(new Uint8Array(y.buffer))
  let bin = ''
  const u = new Uint8Array(buf)
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** De base64 a bytes (para mandar el WAV como archivo). */
export function b64aBlob(b64: string, tipo = 'audio/wav'): Blob {
  const bin = atob(b64)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return new Blob([u], { type: tipo })
}
