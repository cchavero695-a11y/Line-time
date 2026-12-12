// Groq: servicio de IA muy rápido (chips especiales). Opcional: se usa si el usuario pega su clave en ⚙.
// Formato compatible con OpenAI. La clave se guarda SOLO en este navegador.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { HERRAMIENTAS, instrucciones } from './acciones'
import { guardarClave, leerClave } from './claves'

const K_CLAVE = 'linetime_groq_key',
  K_MODELO = 'linetime_groq_modelo'
const URL = 'https://api.groq.com/openai/v1'
/** fetch con tiempo máximo: si el servicio se cuelga, no se queda la voz bloqueada para siempre. */
export function conLimite(url: string, init: RequestInit, ms: number, signal?: AbortSignal): Promise<Response> {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  signal?.addEventListener('abort', () => ac.abort())
  return fetch(url, { ...init, signal: ac.signal }).finally(() => clearTimeout(t))
}
/** Groq gratis tiene un tope de palabras por minuto: si se pasa, se descansa hasta que se libere. */
let pausadoHasta = 0
export const groqDisponible = () => !!claveGroq() && Date.now() > pausadoHasta
function anotarLimite(r: Response) {
  const ra = parseFloat(r.headers.get('retry-after') || '')
  pausadoHasta = Date.now() + (isFinite(ra) && ra > 0 ? ra * 1000 : 20000)
}
const leer = (k: string) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
export const claveGroq = () => leerClave(K_CLAVE)
export const K_GROQ = K_CLAVE
export const modeloGroqGuardado = () => {
  const m = leer(K_MODELO)
  return /^(gsk_|AIza)/.test(m) || /\s/.test(m) ? '' : m // una clave pegada en la casilla del modelo no es un modelo
}
/** Guarda la clave (y comprueba que quedó). Devuelve '' si todo bien, o el motivo del fallo. */
export async function guardarGroq(clave: string, modelo: string): Promise<string> {
  try {
    if (modelo.trim()) localStorage.setItem(K_MODELO, modelo.trim())
    else localStorage.removeItem(K_MODELO)
  } catch {
    /* el modelo no es importante */
  }
  elegido = null
  return guardarClave(K_CLAVE, clave)
}

/** Modelos preferidos, del más conveniente al menos. Se elige el primero que tu cuenta tenga. */
const PREFERIDOS = [/gpt-oss-20b/, /gpt-oss-120b/, /llama-3\.3-70b/, /llama-4-scout/, /qwen/, /llama/, /gpt-oss/]
let elegido: Promise<string> | null = null
function modeloGroq(): Promise<string> {
  const fijo = modeloGroqGuardado()
  if (fijo) return Promise.resolve(fijo)
  elegido ||= conLimite(URL + '/models', { headers: { authorization: 'Bearer ' + claveGroq() } }, 5000)
    .catch(() => {
      throw new Error('Groq: no pude conectar (revisa tu internet).')
    })
    .then(async (r) => {
      const j = await r.json().catch(() => null)
      if (r.status === 401) throw new Error('Groq: la clave no es válida.')
      if (!r.ok) throw new Error('Groq: ' + (j?.error?.message || r.status))
      return j
    })
    .then((j) => {
      const ids: string[] = (j?.data || []).filter((m: any) => m.active !== false).map((m: any) => m.id)
      for (const re of PREFERIDOS) {
        const m = ids.find((id) => re.test(id) && !/guard|whisper|tts|vision|embed/.test(id))
        if (m) return m
      }
      throw new Error('Groq: tu cuenta no tiene un modelo de chat disponible.')
    })
    .catch((e) => {
      elegido = null
      throw e
    })
  return elegido
}
export function calentarGroq() {
  if (claveGroq()) modeloGroq().catch(() => {})
}

/** Las herramientas en el formato de OpenAI (tipos en minúscula). */
function minus(x: any): any {
  if (Array.isArray(x)) return x.map(minus)
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'type' && typeof v === 'string' ? v.toLowerCase() : minus(v)]))
  return x
}
let herramientas: any[] | null = null
const tools = () => (herramientas ||= HERRAMIENTAS.map((h) => ({ type: 'function', function: { name: h.name, description: h.description, parameters: minus(h.parameters) } })))

export async function pedirGroq(mensajes: any[], signal?: AbortSignal): Promise<{ msg: any; modelo: string }> {
  const modelo = await modeloGroq()
  const body: any = {
    model: modelo,
    messages: [{ role: 'system', content: instrucciones() }, ...mensajes],
    tools: tools(),
    tool_choice: 'auto',
    temperature: 0.1,
    max_completion_tokens: 500, // Groq cuenta esto en su tope por minuto: no pedir más de lo necesario
  }
  if (/gpt-oss/.test(modelo)) body.reasoning_effort = 'low'
  let r: Response
  try {
    r = await conLimite(URL + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + claveGroq() }, body: JSON.stringify(body) }, 9000, signal)
  } catch {
    throw new Error('Groq: no respondió a tiempo (o no hay internet).')
  }
  const j = await r.json().catch(() => null)
  if (!r.ok) {
    const m = j?.error?.message || r.statusText
    if (r.status === 401) throw new Error('Groq: la clave no es válida.')
    if (r.status === 429 || r.status === 413) {
      anotarLimite(r)
      throw new Error('Groq: límite gratis por minuto alcanzado (' + m.slice(0, 120) + ')')
    }
    if (r.status === 404 || /model/i.test(m)) elegido = null
    throw new Error('Groq: ' + m)
  }
  return { msg: j?.choices?.[0]?.message, modelo }
}

/** Comprueba la clave de Groq. Devuelve un texto para mostrar. */
export async function comprobarGroq(clave: string): Promise<string> {
  if (!clave.trim()) return 'Groq: sin clave'
  try {
    const r = await fetch(URL + '/models', { headers: { authorization: 'Bearer ' + clave.trim() } })
    const j = await r.json().catch(() => null)
    if (r.status === 401) return '❌ Groq: la clave no es válida. Cópiala de nuevo completa desde console.groq.com → API Keys.'
    if (!r.ok) return '❌ Groq: ' + (j?.error?.message || r.status)
    const n = (j?.data || []).length
    return `✅ Groq funciona (${n} modelos disponibles)`
  } catch {
    return '❌ Groq: no pude conectar.'
  }
}

/* ---------- Whisper: pasar la voz a texto (muy rápido) ---------- */
let whisper: Promise<string> | null = null
function modeloWhisper(): Promise<string> {
  whisper ||= conLimite(URL + '/models', { headers: { authorization: 'Bearer ' + claveGroq() } }, 4000)
    .then((r) => r.json())
    .then((j) => {
      const ids: string[] = (j?.data || []).map((m: any) => m.id)
      return ids.find((id) => /whisper.*turbo/.test(id)) || ids.find((id) => /whisper/.test(id)) || 'whisper-large-v3-turbo'
    })
    .catch(() => 'whisper-large-v3-turbo')
  return whisper
}
/** Frases que Whisper se inventa cuando solo oye ruido. */
const ALUCINA = /amara\.org|subt[ií]tulos (realizados|por)|gracias por ver|suscr[ií]bete|^\W*$/i
/** Devuelve el texto dicho, o '' si no se entendió nada. */
export async function transcribirGroq(wav: Blob): Promise<string> {
  const fd = new FormData()
  fd.append('file', wav, 'orden.wav')
  fd.append('model', await modeloWhisper())
  fd.append('language', 'es')
  fd.append('temperature', '0')
  fd.append('response_format', 'json')
  fd.append('prompt', 'Órdenes para un editor de video: subtítulo, texto, zoom, animación, biblioteca, curva, transición, frame, segundo, súbelo, bájalo, ponlo en rojo.')
  let r: Response
  try {
    r = await conLimite(URL + '/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + claveGroq() }, body: fd }, 10000)
  } catch {
    throw new Error('Groq (voz a texto) no respondió a tiempo.')
  }
  const j = await r.json().catch(() => null)
  if (r.status === 401) throw new Error('Groq: la clave no es válida (toca ⚙ → Comprobar claves).')
  if (!r.ok) throw new Error('Groq (voz a texto): ' + (j?.error?.message || r.status))
  const t = String(j?.text || '').trim()
  return ALUCINA.test(t) ? '' : t
}
