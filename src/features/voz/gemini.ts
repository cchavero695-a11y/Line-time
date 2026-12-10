// Conversación con Gemini: le manda la orden (audio o texto) y el estado, y hace lo que pide, paso a paso.
// La clave se guarda SOLO en este navegador (localStorage); nunca va al repositorio.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { pausarHistorial, useEditor } from '../../store/editorStore'
import { ejecutar, estadoParaIA, HERRAMIENTAS, INSTRUCCIONES } from './acciones'

const K_CLAVE = 'linetime_gemini_key',
  K_MODELO = 'linetime_gemini_modelo'
export const MODELO_DEFECTO = 'gemini-flash-lite-latest'
/** Modelo más preciso al que se sube solo si el rápido se equivoca. */
export const MODELO_PRECISO = 'gemini-3.5-flash'
const leerLS = (k: string) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
export const claveGemini = () => leerLS(K_CLAVE)
export const modeloGemini = () => {
  const m = leerLS(K_MODELO)
  return !m || m === 'gemini-flash-latest' ? MODELO_DEFECTO : m // el antiguo por defecto era lento
}
export function guardarGemini(clave: string, modelo: string) {
  try {
    if (clave) localStorage.setItem(K_CLAVE, clave.trim())
    else localStorage.removeItem(K_CLAVE)
    localStorage.setItem(K_MODELO, modelo.trim() || MODELO_DEFECTO)
  } catch {
    /* nada */
  }
}

const RESERVA = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest']
/** Abre la conexión con Google antes de hablar, así la primera orden no paga ese tiempo. */
export function calentar() {
  fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
    headers: { 'x-goog-api-key': claveGemini() || 'proxy' },
  }).catch(() => {})
}
/** Si Google está saturado (503/500), reintenta y luego prueba con otro modelo. */
async function pedir(contents: any[], preciso = false) {
  const base = preciso ? MODELO_PRECISO : modeloGemini()
  const modelos = [base, ...RESERVA.filter((m) => m !== base)]
  let ultimo: unknown
  for (const [i, m] of modelos.entries())
    for (let intento = 0; intento < (i === 0 ? 3 : 2); intento++) {
      try {
        return await pedirA(m, contents)
      } catch (e) {
        ultimo = e
        const x = e as { saturado?: boolean; limite?: boolean }
        if (x.limite) break // ese modelo llegó a su cupo: pasar al siguiente
        if (!x.saturado) throw e
        await new Promise((r) => setTimeout(r, 300 * (intento + 1)))
      }
    }
  throw ultimo
}
const sinPensar = new Set<string>() // modelos que no aceptan el ajuste de pensar
async function pedirA(modelo: string, contents: any[]): Promise<any> {
  const gen: any = { temperature: 0.1 }
  if (!sinPensar.has(modelo)) gen.thinkingConfig = { thinkingLevel: 'minimal' }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': claveGemini() || 'proxy' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
      contents,
      tools: [{ functionDeclarations: HERRAMIENTAS }],
      generationConfig: gen,
    }),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) {
    const m = j?.error?.message || r.statusText
    if (r.status === 429 || r.status === 404) {
      const err = new Error('Gemini: se llegó al límite gratis por ahora. Espera un minuto.') as Error & { limite?: boolean }
      err.limite = true
      throw err
    }
    if (r.status === 400 && gen.thinkingConfig && /think/i.test(m)) {
      sinPensar.add(modelo)
      return pedirA(modelo, contents)
    }
    if (r.status === 400 && /API key/i.test(m)) throw new Error('La clave de Gemini no es válida.')
    const err = new Error(r.status >= 500 ? 'Gemini está saturado ahora mismo. Prueba en un momento.' : 'Gemini: ' + m) as Error & { saturado?: boolean }
    err.saturado = r.status >= 500
    throw err
  }
  return j
}

/** Hace una orden completa. Devuelve el texto corto para mostrar. */
export async function ordenar(orden: { audio?: string; texto?: string }, onPaso?: (t: string) => void): Promise<string> {
  const partes: any[] = []
  if (orden.audio) partes.push({ inlineData: { mimeType: 'audio/wav', data: orden.audio } })
  if (orden.texto) partes.push({ text: 'Orden: ' + orden.texto })
  partes.push({ text: 'Estado actual del proyecto:\n' + estadoParaIA() })
  const contents: any[] = [{ role: 'user', parts: partes }]
  const avisos: string[] = []
  const st = useEditor.getState()
  st.guardarYa()
  pausarHistorial(true)
  let preciso = false
  try {
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      const j = await pedir(contents, preciso)
      const c = j?.candidates?.[0]?.content
      if (!c?.parts) return avisos[0] || 'No entendí la orden.'
      const hayLlamadas = c.parts.some((p: any) => p.functionCall)
      if (vuelta === 0 && !hayLlamadas && !preciso) {
        // el modelo rápido no hizo nada: se lo pasa una vez al preciso
        preciso = true
        vuelta--
        continue
      }
      contents.push({ role: 'model', parts: c.parts })
      const llamadas = c.parts.filter((p: any) => p.functionCall)
      if (!llamadas.length) {
        const t = c.parts.map((p: any) => p.text || '').join(' ').trim()
        return avisos.length ? avisos.join(' · ') : t || 'Hecho.'
      }
      const respuestas: any[] = []
      for (const [i, p] of llamadas.entries()) {
        const { name, args } = p.functionCall
        onPaso?.(name.replace(/_/g, ' '))
        const r = await ejecutar(name, args || {})
        if (r.startsWith('AVISO:')) avisos.push(r.slice(6))
        const resp: any = { resultado: r }
        if (i === llamadas.length - 1) resp.estado_nuevo = JSON.parse(estadoParaIA())
        respuestas.push({ functionResponse: { name, response: resp } })
      }
      // ahorro: si nada de lo hecho necesita ver la pantalla nueva, la orden termina sin otra petición
      const FINALES = ['cambiar_ajustes', 'ajustar_animacion_biblioteca', 'copiar_ajustes', 'crear_pieza', 'borrar_piezas', 'duplicar_piezas', 'ajustar_proyecto', 'ir_a', 'reproducir', 'no_se_puede']
      const malos = respuestas.some((x) => /^(No |Error|Herramienta)/.test(String(x.functionResponse.response.resultado)))
      if (!malos && llamadas.every((p: any) => FINALES.includes(p.functionCall.name))) {
        if (avisos.length) return avisos.join(' · ')
        const txt = c.parts.map((p: any) => p.text || '').join(' ').trim()
        return txt || respuestas.map((x) => x.functionResponse.response.resultado).join(' ')
      }
      if (malos) preciso = true // si algo falló, la corrección la hace el modelo preciso
      contents.push({ role: 'user', parts: respuestas })
      if (avisos.length && llamadas.every((p: any) => p.functionCall.name === 'no_se_puede')) return avisos.join(' · ')
    }
    return 'Hecho (orden larga).'
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}
