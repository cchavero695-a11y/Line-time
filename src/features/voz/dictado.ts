// Oído con el dictado del propio iPad/navegador (el mismo del teclado). Gratis, sin clave y rápido:
// el texto aparece mientras hablas y, en cuanto dejas de hablar, la orden sale como TEXTO (no audio).
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { EstadoOido } from './oido'

const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null
export const hayDictado = () => !!SR

/** Silencio (ms) con el texto quieto para dar la frase por terminada.
 *  1,5 s: se puede pensar en medio de una orden larga sin que se corte en dos (antes 0,55 s). */
const QUIETO = 1500

export class Dictado {
  automatico = true
  onEstado: (e: EstadoOido) => void = () => {}
  /** texto parcial mientras hablas (final=false) y la frase terminada (final=true) */
  onTexto: (texto: string, final: boolean) => void = () => {}
  private rec: any = null
  private activo = false
  private forzado = false
  private estado: EstadoOido = 'apagado'
  private texto = ''
  private base = '' // lo dicho antes de que el navegador reiniciara la escucha (al mantener pulsado)
  private enviado = false
  private reloj: ReturnType<typeof setTimeout> | undefined
  private lang = (() => {
    const l = (typeof navigator !== 'undefined' && navigator.language) || ''
    return l.toLowerCase().startsWith('es') ? l : 'es-ES'
  })()

  async encender() {
    if (!SR) throw new Error('Este navegador no tiene dictado.')
    this.activo = true
    this.arrancar()
  }
  apagar() {
    this.activo = false
    this.forzado = false
    clearTimeout(this.reloj)
    try {
      this.rec?.abort()
    } catch {
      /* nada */
    }
    this.rec = null
    this.poner('apagado')
  }
  empezarForzado() {
    this.forzado = true
    this.nuevaFrase()
    if (!this.rec) this.arrancar()
    this.poner('hablando')
  }
  terminarForzado() {
    this.forzado = false
    this.cerrar()
  }

  private nuevaFrase() {
    this.texto = ''
    this.base = ''
    this.enviado = false
    clearTimeout(this.reloj)
  }
  private poner(e: EstadoOido) {
    if (this.estado !== e) {
      this.estado = e
      this.onEstado(e)
    }
  }
  private arrancar(mantener = false) {
    if (!this.activo) return
    const r = new SR()
    r.lang = this.lang
    r.interimResults = true
    r.continuous = false // en iPad el modo continuo falla; se reinicia solo al terminar cada frase
    r.maxAlternatives = 1
    r.onresult = (ev: any) => {
      let t = ''
      for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript
      t = (this.base + ' ' + t).trim()
      if (!t || this.enviado) return
      this.texto = t
      this.poner('hablando')
      this.onTexto(t, false)
      clearTimeout(this.reloj)
      // la frase se da por terminada cuando el texto queda quieto QUIETO ms. Aunque el navegador diga «final»
      // (lo hace con cualquier pausa corta), se sigue escuchando por si continúas la misma orden.
      if (!this.forzado) this.reloj = setTimeout(() => this.cerrar(), QUIETO)
    }
    r.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.apagar()
        this.onTexto('', true)
      }
    }
    r.onend = () => {
      if (this.rec !== r) return
      this.rec = null
      if (this.forzado) {
        this.base = this.texto
        return this.arrancar(true)
      } // sigue escuchando mientras mantienes pulsado
      // el navegador cortó en una pausa, pero aún no pasaron QUIETO ms: sigue escuchando y junta lo que digas después
      if (this.texto && !this.enviado && this.activo) {
        this.base = this.texto
        return this.arrancar(true)
      }
      if (this.texto && !this.enviado) this.cerrar()
      if (this.activo && this.automatico) setTimeout(() => this.arrancar(), 60)
      else if (!this.forzado) this.poner(this.activo ? 'esperando' : 'apagado')
    }
    this.rec = r
    if (!mantener) this.nuevaFrase()
    try {
      r.start()
      this.poner(this.forzado ? 'hablando' : 'esperando')
    } catch {
      /* ya estaba escuchando */
    }
  }
  private cerrar() {
    clearTimeout(this.reloj)
    if (this.enviado) return
    const t = this.texto.trim()
    this.enviado = true
    this.texto = ''
    if (t) this.onTexto(t, true)
    if (!this.forzado) this.poner(this.activo && this.automatico ? 'esperando' : 'apagado')
    // corta la escucha actual para que la siguiente frase empiece limpia
    try {
      this.rec?.abort()
    } catch {
      /* nada */
    }
  }
}
