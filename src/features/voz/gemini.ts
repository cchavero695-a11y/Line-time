// Conversación con Gemini: le manda la orden (audio o texto) y el estado, y hace lo que pide, paso a paso.
// La clave se guarda SOLO en este navegador (localStorage); nunca va al repositorio.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { pausarHistorial, useEditor } from '../../store/editorStore'
import { ejecutar, estadoParaIA, HERRAMIENTAS, INSTRUCCIONES } from './acciones'
import { interpretarRapido } from './rapido'

const K_CLAVE = 'linetime_gemini_key',
  K_MODELO = 'linetime_gemini_modelo'
export const MODELO_DEFECTO = 'gemini-3.5-flash'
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
  return !m || m === 'gemini-flash-latest' || m === 'gemini-flash-lite-latest' ? MODELO_DEFECTO : m // los antiguos por defecto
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

const RESERVA = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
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
const ESPERA_RELEVO = 1500
function candidatos(evitar: Set<string>) {
  const todos = [...new Set([modeloGemini(), ...RESERVA])].filter((m) => !evitar.has(m))
  const libres = todos.filter((m) => (pausa.get(m) || 0) < Date.now())
  return libres.length ? libres : todos
}
const hizoAlgo = (j: any) => (j?.candidates?.[0]?.content?.parts || []).some((p: any) => p.functionCall)
async function pedir(contents: any[], evitar = new Set<string>(), exigirAccion = false): Promise<{ j: any; modelo: string }> {
  const lista = candidatos(evitar)
  return new Promise((resolve, reject) => {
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
    const relevo = setInterval(() => vivos < 3 && lanzar(), ESPERA_RELEVO)
    lanzar()
  })
}
const nivelPensar = new Map<string, string>() // algunos modelos no aceptan 'minimal'
async function pedirA(modelo: string, contents: any[], signal: AbortSignal): Promise<any> {
  const gen: any = { temperature: 0.1, thinkingConfig: { thinkingLevel: nivelPensar.get(modelo) || 'minimal' } }
  let r: Response
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': claveGemini() || 'proxy' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
        contents,
        tools: [{ functionDeclarations: HERRAMIENTAS }],
        generationConfig: gen,
      }),
    })
  } catch (e) {
    if (signal.aborted) throw e
    const err = new Error('Sin conexión con Gemini.') as Error & { saturado?: boolean }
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

/** Hace una orden completa. Devuelve el texto corto para mostrar. */
export async function ordenar(orden: { audio?: string; texto?: string }, onPaso?: (t: string) => void): Promise<string> {
  // 1) órdenes frecuentes: al instante, sin IA
  const rapido = orden.texto ? interpretarRapido(orden.texto) : null
  if (rapido) {
    const t0 = performance.now()
    useEditor.getState().guardarYa()
    pausarHistorial(true)
    try {
      const res: string[] = []
      for (const p of rapido) res.push(await ejecutar(p.herramienta, p.args))
      const malo = res.find((x) => /^(No |Error)/.test(x))
      if (!malo) return `⚡ «${orden.texto}» → ${res.join(' ')} (${((performance.now() - t0) / 1000).toFixed(1)} s)`
    } finally {
      pausarHistorial(false)
      useEditor.getState().guardarYa()
    }
  }
  // 2) lo demás: la IA
  const partes: any[] = []
  if (orden.audio) partes.push({ inlineData: { mimeType: 'audio/wav', data: orden.audio } })
  if (orden.texto) partes.push({ text: 'Orden (dictada, puede traer errores de dictado; NO escribas la línea «Oí»): ' + orden.texto })
  partes.push({ text: 'Estado actual del proyecto:\n' + estadoParaIA() })
  const contents: any[] = [{ role: 'user', parts: partes }]
  const avisos: string[] = []
  const st = useEditor.getState()
  st.guardarYa()
  pausarHistorial(true)
  const evitar = new Set<string>()
  let revisado = false
  let oi = ''
  const t0 = performance.now()
  if (orden.texto) oi = orden.texto
  const fin = (t: string) => (oi ? `«${oi}» → ` : '') + t + ` (${((performance.now() - t0) / 1000).toFixed(1)} s)`
  try {
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      const { j, modelo } = await pedir(contents, evitar, vuelta === 0 && evitar.size === 0)
      const c = j?.candidates?.[0]?.content
      if (!c?.parts) return fin(avisos[0] || 'No entendí la orden.')
      const txt0 = c.parts.map((p: any) => p.text || '').join(' ')
      const mo = txt0.match(/O[ií]:\s*«?([^»\n]+)/)
      if (mo && !oi) oi = mo[1]!.trim().replace(/[».]+$/, '')
      const hayLlamadas = c.parts.some((p: any) => p.functionCall)
      if (vuelta === 0 && !hayLlamadas && evitar.size < 2) {
        // ese modelo no hizo nada (o escribió la orden como texto): se le pasa a otro
        evitar.add(modelo)
        vuelta--
        continue
      }
      contents.push({ role: 'model', parts: c.parts })
      const llamadas = c.parts.filter((p: any) => p.functionCall)
      if (!llamadas.length) {
        const t = c.parts.map((p: any) => p.text || '').join(' ').replace(/O[ií]:[^\n]*/, '').trim()
        return fin(avisos.length ? avisos.join(' · ') : t || 'No supe qué hacer.')
      }
      const respuestas: any[] = []
      for (const [i, p] of llamadas.entries()) {
        const { name, args } = p.functionCall
        onPaso?.(name.replace(/_/g, ' '))
        const r = await ejecutar(name, args || {})
        if (r.startsWith('AVISO:')) {
          if (!revisado) {
            // antes de rendirse, se revisa otra vez
            revisado = true
            respuestas.push({ functionResponse: { name, response: { resultado: 'Revisa otra vez: casi todo se puede con cambiar_ajustes (cualquier campo), crear_pieza, ajustar_animacion_biblioteca o pulsar_boton. Si hay una forma, hazla ahora. Si de verdad no existe, vuelve a llamar no_se_puede.' } } })
            continue
          }
          avisos.push(r.slice(6))
        }
        const resp: any = { resultado: r }
        if (i === llamadas.length - 1) resp.estado_nuevo = JSON.parse(estadoParaIA())
        respuestas.push({ functionResponse: { name, response: resp } })
      }
      // ahorro: si nada de lo hecho necesita ver la pantalla nueva, la orden termina sin otra petición
      const FINALES = ['cambiar_ajustes', 'ajustar_animacion_biblioteca', 'copiar_ajustes', 'crear_pieza', 'borrar_piezas', 'duplicar_piezas', 'ajustar_proyecto', 'ir_a', 'reproducir', 'no_se_puede']
      const malos = respuestas.some((x) => /^(No |Error|Herramienta|Revisa otra vez)/.test(String(x.functionResponse.response.resultado)))
      if (!malos && llamadas.every((p: any) => FINALES.includes(p.functionCall.name))) {
        if (avisos.length) return fin(avisos.join(' · '))
        return fin(respuestas.map((x) => x.functionResponse.response.resultado).join(' '))
      }
      contents.push({ role: 'user', parts: respuestas })
      if (avisos.length && llamadas.every((p: any) => p.functionCall.name === 'no_se_puede')) return fin(avisos.join(' · '))
    }
    return fin('Hecho (orden larga).')
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}
