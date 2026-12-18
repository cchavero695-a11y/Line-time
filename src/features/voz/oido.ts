// Oído: escucha el micrófono y detecta solo cuándo empiezas y terminas de hablar.
// Solo ese pedacito se manda a Gemini, así no se gasta mientras estás en silencio.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type EstadoOido = 'apagado' | 'esperando' | 'hablando'

const PEDIDO: MediaStreamConstraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
/** Una promesa que no puede quedarse colgada para siempre. */
function conTope<T>(p: Promise<T>, ms: number, error: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const tope = new Promise<never>((_, no) => (reloj = setTimeout(() => no(Object.assign(new Error(error), { name: 'TimeoutError' })), ms)))
  // si el pedido llega tarde, el micrófono se suelta en vez de quedar encendido sin uso
  p.then((v: any) => reloj === undefined && v?.getTracks?.().forEach((t: MediaStreamTrack) => t.stop())).catch(() => {})
  return Promise.race([p, tope]).finally(() => {
    clearTimeout(reloj)
    reloj = undefined
  })
}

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
  /** el encendido en curso (antes, un encendido colgado dejaba el botón trabado hasta recargar) */
  private arrancando: Promise<void> | null = null
  private vigia: ReturnType<typeof setInterval> | undefined
  private ultimoBloque = 0
  private mudoDesde = 0
  private reconexiones = 0
  private reconectando = false
  private ultimaReconexion = 0
  automatico = true
  estado: EstadoOido = 'apagado'
  onEstado: (e: EstadoOido) => void = () => {}
  onFrase: (wavBase64: string, segundos: number) => void = () => {}
  /** avisos para la persona (se muestran junto al botón) */
  onAviso: (texto: string) => void = () => {}
  /** notas técnicas para el registro */
  onNota: (texto: string) => void = () => {}

  /** Nivel de voz del último bloque (0..1), para el medidor de «Probar micrófono». */
  nivel = 0
  /** Nivel máximo desde que se encendió (para saber si de verdad llega sonido). */
  maxNivel = 0
  /** Datos técnicos para el registro. */
  info() {
    const t = this.stream?.getAudioTracks()[0]
    return `${this.ctx?.state || 'sin audio'}, ${this.ctx?.sampleRate || 0} Hz, pista ${t ? t.readyState + (t.muted ? ' silenciada' : '') : 'ninguna'}`
  }

  /**
   * Enciende el micrófono. Se llama en el mismo toque o clic.
   * Si tarda, no se queda colgado: a los 3 s avisa y a los 10 s se reinicia para que el próximo toque funcione.
   */
  encender(): Promise<void> {
    if (this.arrancando) return this.arrancando
    if (this.ctx && this.estado !== 'apagado') return Promise.resolve()
    if (this.ctx) this.soltarTodo() // restos de un intento anterior que no terminó
    const intento = this.arrancar()
    const p = intento.finally(() => {
      if (this.arrancando === p) this.arrancando = null
    })
    this.arrancando = p
    return p
  }
  private async arrancar() {
    // el sonido de la página se crea y se activa YA, dentro del toque o clic (regla de Safari)
    const ctx = this.nuevoContexto()
    this.maxNivel = 0
    let avisado = false
    let aviso: ReturnType<typeof setTimeout> | undefined
    // a los 3 s sin respuesta se pide el micrófono otra vez: gana el primero que conteste y el otro se suelta.
    // Si Safari dice que no (permiso), se avisa enseguida sin reintentar.
    const pedidos: Promise<MediaStream>[] = []
    const pedir = () => {
      const q = navigator.mediaDevices.getUserMedia(PEDIDO)
      pedidos.push(q)
      return q
    }
    const alguno = new Promise<MediaStream>((ok, no) => {
      pedir().then(ok, (e) => (clearTimeout(aviso), no(e)))
      aviso = setTimeout(() => {
        avisado = true
        this.onNota('El micrófono tarda más de 3 s en responder: lo pido de nuevo')
        this.onAviso('⏳ El micrófono está tardando, lo reinicio… Si Safari pregunta, toque «Permitir».')
        pedir().then(ok, no)
      }, 3000)
    })
    let stream: MediaStream
    try {
      stream = await conTope(alguno, 10000, 'El micrófono no respondió en 10 s')
      for (const q of pedidos) void q.then((x) => x !== stream && x.getTracks().forEach((t) => t.stop())).catch(() => {})
    } catch (e) {
      clearTimeout(aviso)
      for (const q of pedidos) void q.then((x) => x.getTracks().forEach((t) => t.stop())).catch(() => {}) // si contestan tarde, se sueltan
      if (this.ctx === ctx) this.soltarTodo()
      throw e
    }
    clearTimeout(aviso)
    if (this.ctx !== ctx) {
      // se apagó mientras se pedía el micrófono
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.conectar(stream)
    // no se espera a que el sonido arranque: si Safari lo deja en pausa, el vigía y el próximo toque lo despiertan
    void ctx.resume().catch(() => {})
    this.reconexiones = 0
    this.poner('esperando')
    if (avisado) this.onAviso('Te escucho. Da tu orden cuando quieras.')
    this.vigilar()
  }
  private nuevoContexto() {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext
    const ctx = new AC() as AudioContext
    this.ctx = ctx
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    ctx.onstatechange = () => this.onNota('Sonido de la página: ' + ctx.state)
    return ctx
  }
  private conectar(stream: MediaStream) {
    const ctx = this.ctx!
    this.stream = stream
    const pista = stream.getAudioTracks()[0]
    if (pista) {
      pista.onended = () => this.onNota('El iPad cortó el micrófono (pista terminada)')
      pista.onmute = () => this.onNota('El micrófono quedó silenciado (¿otra pestaña o app lo tomó?)')
      pista.onunmute = () => this.onNota('El micrófono volvió')
    }
    this.src = ctx.createMediaStreamSource(stream)
    this.proc = ctx.createScriptProcessor(2048, 1, 1)
    const mudo = ctx.createGain()
    mudo.gain.value = 0
    this.src.connect(this.proc)
    this.proc.connect(mudo)
    mudo.connect(ctx.destination)
    this.ultimoBloque = performance.now()
    this.mudoDesde = 0
    this.proc.onaudioprocess = (ev) => this.bloque(new Float32Array(ev.inputBuffer.getChannelData(0)))
  }
  /** En cada toque o clic mientras escucha: si Safari dejó el sonido en pausa, lo despierta. */
  despertar() {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {})
  }
  /**
   * Vigía: cada segundo comprueba que de verdad llega sonido.
   * Si el iPad pausó el sonido, otra pestaña tomó el micrófono o la pista se cortó, reconecta solo.
   */
  private vigilar() {
    clearInterval(this.vigia)
    this.vigia = setInterval(() => {
      if (!this.ctx || this.estado === 'apagado' || this.reconectando) return
      if (document.hidden) return // en otra pestaña Safari no deja escuchar: se revisa al volver
      const pista = this.stream?.getAudioTracks()[0]
      const ahora = performance.now()
      const sinBloques = ahora - this.ultimoBloque > 2500
      const mudo = this.mudoDesde && ahora - this.mudoDesde > 3000
      if (sinBloques && this.ctx.state !== 'running') this.despertar()
      const problema = !pista || pista.readyState === 'ended' ? 'pista cortada' : pista.muted && mudo ? 'pista silenciada' : mudo ? 'silencio total (sin señal)' : sinBloques && ahora - this.ultimoBloque > 4000 ? 'no llega sonido (' + this.ctx.state + ')' : ''
      if (problema) void this.reconectar(problema)
      else if (this.reconexiones && ahora - this.ultimaReconexion > 15000) this.reconexiones = 0 // volvió a funcionar bien
    }, 1000)
  }
  private async reconectar(motivo: string) {
    if (this.reconectando) return
    if (this.reconexiones >= 3) {
      this.onNota('Micrófono: no se pudo reconectar (' + motivo + ')')
      this.onAviso('⚠ El micrófono dejó de responder. Toque 🎙 de nuevo. Si sigue igual, cierre el micrófono de las otras pestañas o apps.')
      this.apagar()
      return
    }
    this.reconectando = true
    this.reconexiones++
    this.ultimaReconexion = performance.now()
    this.onNota(`Micrófono: reconectando (${motivo}), intento ${this.reconexiones}`)
    const automatico = this.automatico
    try {
      this.desconectar()
      const stream = await conTope(navigator.mediaDevices.getUserMedia(PEDIDO), 6000, 'sin respuesta')
      if (!this.ctx) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      if (this.ctx.state === 'closed') this.nuevoContexto()
      this.conectar(stream)
      this.despertar()
      this.automatico = automatico
      this.onNota('Micrófono reconectado (' + this.info() + ')')
    } catch (e) {
      this.onNota('Micrófono: la reconexión falló: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      this.reconectando = false
    }
  }
  /** Suelta el micrófono y los nodos, pero deja el sonido de la página (para reconectar). */
  private desconectar() {
    try {
      if (this.proc) this.proc.onaudioprocess = null
      this.proc?.disconnect()
      this.src?.disconnect()
      this.stream?.getTracks().forEach((t) => t.stop())
    } catch {
      /* nada */
    }
    this.stream = this.proc = this.src = null
  }
  private soltarTodo() {
    clearInterval(this.vigia)
    this.desconectar()
    try {
      void this.ctx?.close()
    } catch {
      /* nada */
    }
    this.ctx = null
    this.arrancando = null
  }
  apagar() {
    this.soltarTodo()
    this.reconectando = false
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
    this.ultimoBloque = performance.now()
    // un micrófono de verdad siempre trae algo de ruido; ceros exactos = el iPad lo dejó mudo
    if (rms < 1e-7) this.mudoDesde ||= this.ultimoBloque
    else this.mudoDesde = 0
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
      // 1,5 s de silencio cierra la orden: una pausa para pensar no la corta en dos (antes 0,6 s)
      if (this.silencio > 1.5 || total > 25) this.cerrarFrase(false)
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
