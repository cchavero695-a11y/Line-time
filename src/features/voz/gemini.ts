// Conversación con Gemini: le manda la orden (audio o texto) y el estado, y hace lo que pide, paso a paso.
// La clave se guarda SOLO en este navegador (localStorage); nunca va al repositorio.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { HERRAMIENTAS, instrucciones } from './acciones'
import { guardarClave, leerClave } from './claves'
import { conLimite } from './groq'

const K_CLAVE = 'linetime_gemini_key',
  K_MODELO = 'linetime_gemini_modelo'
export const MODELO_DEFECTO = 'gemini-3.5-flash-lite' // medido: ~0,7 s y acierta casi todo (el «flash» normal tardaba 5-13 s)
const leerLS = (k: string) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
export const claveGemini = () => leerClave(K_CLAVE)
export const K_GEMINI = K_CLAVE
export const modeloGemini = () => {
  const m = leerLS(K_MODELO)
  if (!/^gemini/i.test(m)) return MODELO_DEFECTO // algo que no es un modelo (p. ej. una clave pegada ahí)
  return !m || ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.5-flash'].includes(m) ? MODELO_DEFECTO : m // los antiguos por defecto
}
/** Guarda la clave (y comprueba que quedó). Devuelve '' si todo bien, o el motivo del fallo. */
export async function guardarGemini(clave: string, modelo: string): Promise<string> {
  try {
    localStorage.setItem(K_MODELO, modelo.trim() || MODELO_DEFECTO)
  } catch {
    /* el modelo no es importante */
  }
  return guardarClave(K_CLAVE, clave)
}

const RESERVA = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.6-flash', 'gemini-3-flash-preview'] // primero los «lite»: gratis con ~500 usos al día cada uno
/** Abre la conexión con Google antes de hablar, así la primera orden no paga ese tiempo. */
export function calentar() {
  fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
    headers: { 'x-goog-api-key': claveGemini() || 'proxy' },
  }).catch(() => {})
}

// Google varía mucho: a veces un modelo tarda 7 s o está saturado. Por eso:
// - si un modelo está saturado o sin cupo, se pasa al siguiente AL INSTANTE y ese queda en pausa un rato;
// - si la respuesta tarda más de 2 s, se lanza la misma orden a otro modelo y gana el primero que conteste.
const pausa = new Map<string, number>()
const ESPERA_RELEVO = 1200
function candidatos(evitar: Set<string>) {
  const todos = [...new Set([modeloGemini(), ...RESERVA])].filter((m) => !evitar.has(m))
  const libres = todos.filter((m) => (pausa.get(m) || 0) < Date.now())
  return libres.length ? libres : todos
}
const hizoAlgo = (j: any) => (j?.candidates?.[0]?.content?.parts || []).some((p: any) => p.functionCall)
export async function pedir(contents: any[], evitar = new Set<string>(), exigirAccion = false, cancelar?: AbortSignal): Promise<{ j: any; modelo: string }> {
  const lista = candidatos(evitar)
  return new Promise((resolve, reject) => {
    cancelar?.addEventListener('abort', () => !listo && (acabar(), reject(new Error('cancelada'))))
    let sig = 0,
      vivos = 0,
      listo = false,
      ultimo: unknown = new Error('Gemini no respondió.'),
      flojo: { j: any; modelo: string } | null = null // respuesta que no ejecutó nada: solo si no hay otra
    const ctrls: AbortController[] = []
    const acabar = () => {
      listo = true
      clearInterval(relevo)
      ctrls.forEach((c) => c.abort())
    }
    const lanzar = () => {
      if (listo) return
      const m = lista[sig++]
      if (!m) {
        if (!vivos) (acabar(), flojo ? resolve(flojo) : reject(ultimo))
        return
      }
      vivos++
      const ac = new AbortController()
      ctrls.push(ac)
      pedirA(m, contents, ac.signal).then(
        (j) => {
          vivos--
          if (listo) return
          if (exigirAccion && !hizoAlgo(j)) {
            // escribió en vez de actuar: se espera a otro modelo
            flojo ||= { j, modelo: m }
            return lanzar()
          }
          acabar()
          resolve({ j, modelo: m })
        },
        (e) => {
          vivos--
          if (listo) return
          ultimo = e
          const x = e as { saturado?: boolean; limite?: boolean }
          if (x.limite) pausa.set(m, Date.now() + 60000)
          else if (x.saturado) pausa.set(m, Date.now() + 20000)
          else return acabar(), reject(e)
          lanzar()
        },
      )
    }
    const relevo = setInterval(() => vivos < 2 && lanzar(), ESPERA_RELEVO) // máx. 2 a la vez: cada intento gasta cupo gratis
    lanzar()
  })
}
const nivelPensar = new Map<string, string>() // algunos modelos no aceptan 'minimal'
async function pedirA(modelo: string, contents: any[], signal: AbortSignal): Promise<any> {
  const gen: any = { temperature: 0.1, thinkingConfig: { thinkingLevel: nivelPensar.get(modelo) || 'minimal' } }
  let r: Response
  try {
    r = await conLimite(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': claveGemini() || 'proxy' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instrucciones() }] },
        contents,
        tools: [{ functionDeclarations: HERRAMIENTAS }],
        generationConfig: gen,
      }),
    }, 15000, signal)
  } catch (e) {
    if (signal.aborted) throw e
    const err = new Error('Gemini no respondió a tiempo (o no hay internet).') as Error & { saturado?: boolean }
    err.saturado = true
    throw err
  }
  const j = await r.json().catch(() => null)
  if (!r.ok) {
    const m = j?.error?.message || r.statusText
    if (r.status === 429 || r.status === 404) {
      const err = new Error('Gemini: se llegó al límite gratis por ahora. Espera un minuto.') as Error & { limite?: boolean }
      err.limite = true
      throw err
    }
    if (r.status === 400 && /think/i.test(m) && nivelPensar.get(modelo) !== 'low') {
      nivelPensar.set(modelo, 'low')
      return pedirA(modelo, contents, signal)
    }
    if (r.status === 400 && /API key/i.test(m)) throw new Error('La clave de Gemini no es válida.')
    const err = new Error(r.status >= 500 ? 'Gemini está saturado ahora mismo. Prueba en un momento.' : 'Gemini: ' + m) as Error & { saturado?: boolean }
    err.saturado = r.status >= 500 || r.status === 400
    throw err
  }
  return j
}


/** Comprueba la clave de Gemini. Devuelve un texto para mostrar. */
export async function comprobarGemini(clave: string): Promise<string> {
  if (!clave.trim()) return 'Gemini: sin clave'
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': clave.trim() } })
    const j = await r.json().catch(() => null)
    if (r.ok) return '✅ Gemini funciona'
    if (r.status === 400 || r.status === 401 || r.status === 403) return '❌ Gemini: la clave no es válida. Crea una nueva en aistudio.google.com/apikey.'
    return '❌ Gemini: ' + (j?.error?.message || r.status)
  } catch {
    return '❌ Gemini: no pude conectar.'
  }
}
