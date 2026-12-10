// Groq: servicio de IA muy rápido (chips especiales). Opcional: se usa si el usuario pega su clave en ⚙.
// Formato compatible con OpenAI. La clave se guarda SOLO en este navegador.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { HERRAMIENTAS, INSTRUCCIONES } from './acciones'

const K_CLAVE = 'linetime_groq_key',
  K_MODELO = 'linetime_groq_modelo'
const URL = 'https://api.groq.com/openai/v1'
const leer = (k: string) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
export const claveGroq = () => leer(K_CLAVE)
export const modeloGroqGuardado = () => leer(K_MODELO)
export function guardarGroq(clave: string, modelo: string) {
  try {
    if (clave.trim()) localStorage.setItem(K_CLAVE, clave.trim())
    else localStorage.removeItem(K_CLAVE)
    if (modelo.trim()) localStorage.setItem(K_MODELO, modelo.trim())
    else localStorage.removeItem(K_MODELO)
  } catch {
    /* nada */
  }
  elegido = null
}

/** Modelos preferidos, del más conveniente al menos. Se elige el primero que tu cuenta tenga. */
const PREFERIDOS = [/gpt-oss-20b/, /gpt-oss-120b/, /llama-3\.3-70b/, /llama-4-scout/, /qwen/, /llama/, /gpt-oss/]
let elegido: Promise<string> | null = null
function modeloGroq(): Promise<string> {
  const fijo = modeloGroqGuardado()
  if (fijo) return Promise.resolve(fijo)
  elegido ||= fetch(URL + '/models', { headers: { authorization: 'Bearer ' + claveGroq() } })
    .then((r) => r.json())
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
    messages: [{ role: 'system', content: INSTRUCCIONES }, ...mensajes],
    tools: tools(),
    tool_choice: 'auto',
    temperature: 0.1,
    max_completion_tokens: 800,
  }
  if (/gpt-oss/.test(modelo)) body.reasoning_effort = 'low'
  const r = await fetch(URL + '/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + claveGroq() },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) {
    const m = j?.error?.message || r.statusText
    if (r.status === 401) throw new Error('La clave de Groq no es válida.')
    if (r.status === 404 || /model/i.test(m)) elegido = null
    throw new Error('Groq: ' + m)
  }
  return { msg: j?.choices?.[0]?.message, modelo }
}
