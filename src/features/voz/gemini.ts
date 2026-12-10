// Conversación con Gemini: le manda la orden (audio o texto) y el estado, y hace lo que pide, paso a paso.
// La clave se guarda SOLO en este navegador (localStorage); nunca va al repositorio.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { pausarHistorial, useEditor } from '../../store/editorStore'
import { ejecutar, estadoParaIA, HERRAMIENTAS, INSTRUCCIONES } from './acciones'

const K_CLAVE = 'linetime_gemini_key',
  K_MODELO = 'linetime_gemini_modelo'
export const MODELO_DEFECTO = 'gemini-flash-latest'
const leerLS = (k: string) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
export const claveGemini = () => leerLS(K_CLAVE)
export const modeloGemini = () => leerLS(K_MODELO) || MODELO_DEFECTO
export function guardarGemini(clave: string, modelo: string) {
  try {
    if (clave) localStorage.setItem(K_CLAVE, clave.trim())
    else localStorage.removeItem(K_CLAVE)
    localStorage.setItem(K_MODELO, modelo.trim() || MODELO_DEFECTO)
  } catch {
    /* nada */
  }
}

const RESERVA = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
/** Si Google está saturado (503/500), reintenta y luego prueba con otro modelo. */
async function pedir(contents: any[]) {
  const modelos = [modeloGemini(), ...RESERVA.filter((m) => m !== modeloGemini())]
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
        await new Promise((r) => setTimeout(r, 700 * (intento + 1)))
      }
    }
  throw ultimo
}
async function pedirA(modelo: string, contents: any[]) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': claveGemini() || 'proxy' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
      contents,
      tools: [{ functionDeclarations: HERRAMIENTAS }],
      generationConfig: { temperature: 0.2 },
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
  try {
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      const j = await pedir(contents)
      const c = j?.candidates?.[0]?.content
      if (!c?.parts) return avisos[0] || 'No entendí la orden.'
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
      const FINALES = ['cambiar_ajustes', 'copiar_ajustes', 'crear_pieza', 'borrar_piezas', 'duplicar_piezas', 'ajustar_proyecto', 'ir_a', 'reproducir', 'no_se_puede']
      const malos = respuestas.some((x) => /^(No |Error|Herramienta)/.test(String(x.functionResponse.response.resultado)))
      if (!malos && llamadas.every((p: any) => FINALES.includes(p.functionCall.name))) {
        if (avisos.length) return avisos.join(' · ')
        const txt = c.parts.map((p: any) => p.text || '').join(' ').trim()
        return txt || respuestas.map((x) => x.functionResponse.response.resultado).join(' ')
      }
      contents.push({ role: 'user', parts: respuestas })
      if (avisos.length && llamadas.every((p: any) => p.functionCall.name === 'no_se_puede')) return avisos.join(' · ')
    }
    return 'Hecho (orden larga).'
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}
