// Una orden completa: ⚡ instantánea (sin IA) → 🧠 aprendida (sin IA) → IA (Groq y/o Gemini, en carrera).
// Lo que resuelve la IA se aprende para la próxima vez.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { pausarHistorial, useEditor } from '../../store/editorStore'
import { ejecutar, estadoParaIA } from './acciones'
import { claveGemini, pedir } from './gemini'
import { claveGroq, groqDisponible, pedirGroq } from './groq'
import { anotarUso, aprender, buscarEnMemoria, generalizar, olvidarFrase } from './memoria'
import { interpretarRapido, type Paso } from './rapido'

interface Llamada {
  id?: string
  name: string
  args: any
}
interface Respuesta {
  llamadas: Llamada[]
  texto: string
  crudo: any
}
interface Conversacion {
  nombre: string
  pedir(primera: boolean): Promise<Respuesta>
  agregarModelo(crudo: any): void
  agregarRespuestas(rs: { ll: Llamada; resp: any }[]): void
}

function conGemini(partes: any[]): Conversacion {
  const contents: any[] = [{ role: 'user', parts: partes }]
  return {
    nombre: 'Gemini',
    async pedir(primera) {
      const { j } = await pedir(contents, new Set(), primera)
      const c = j?.candidates?.[0]?.content || { role: 'model', parts: [] }
      const parts: any[] = c.parts || []
      return {
        llamadas: parts.filter((p) => p.functionCall).map((p) => ({ name: p.functionCall.name, args: p.functionCall.args || {} })),
        texto: parts.map((p) => p.text || '').join(' '),
        crudo: c,
      }
    },
    agregarModelo: (c) => void contents.push({ role: 'model', parts: c.parts }),
    agregarRespuestas: (rs) => void contents.push({ role: 'user', parts: rs.map(({ ll, resp }) => ({ functionResponse: { name: ll.name, response: resp } })) }),
  }
}
function conGroq(texto: string): Conversacion {
  const mensajes: any[] = [{ role: 'user', content: texto }]
  return {
    nombre: 'Groq',
    async pedir() {
      const { msg } = await pedirGroq(mensajes)
      const llamadas = (msg?.tool_calls || []).map((t: any) => {
        let args = {}
        try {
          args = JSON.parse(t.function?.arguments || '{}')
        } catch {
          /* argumentos rotos */
        }
        return { id: t.id, name: t.function?.name, args }
      })
      return { llamadas, texto: msg?.content || '', crudo: msg }
    },
    agregarModelo: (m) => void mensajes.push({ role: 'assistant', content: m?.content || '', tool_calls: m?.tool_calls }),
    agregarRespuestas: (rs) => rs.forEach(({ ll, resp }) => mensajes.push({ role: 'tool', tool_call_id: ll.id, content: JSON.stringify(resp) })),
  }
}

/** Primera pregunta en carrera: empieza el primero; si a los 1,2 s no contestó (o falló), entra el siguiente. Gana quien haga algo. */
function carrera(convs: Conversacion[]): Promise<{ conv: Conversacion; res: Respuesta }> {
  return new Promise((resolve, reject) => {
    let i = 0,
      pend = 0,
      listo = false,
      errores: string[] = [],
      flojo: { conv: Conversacion; res: Respuesta } | null = null
    const terminar = (x: { conv: Conversacion; res: Respuesta } | null) => {
      listo = true
      clearTimeout(reloj)
      if (x) resolve(x)
      else reject(new Error(errores.length ? errores.join(' · ') : 'No hubo respuesta de la IA.'))
    }
    const siguiente = () => {
      if (listo) return
      const c = convs[i++]
      if (!c) {
        if (!pend) terminar(flojo)
        return
      }
      pend++
      c.pedir(true).then(
        (res) => {
          pend--
          if (listo) return
          if (!res.llamadas.length) {
            flojo ||= { conv: c, res }
            return siguiente()
          }
          terminar({ conv: c, res })
        },
        (e) => {
          pend--
          const m = e instanceof Error ? e.message : String(e)
          errores.push(m.startsWith(c.nombre) ? m : c.nombre + ': ' + m)
          if (/Gemini/.test(c.nombre) && /no es válida/.test(m)) geminiRota = true
          if (!listo) siguiente()
        },
      )
    }
    siguiente()
    const reloj = setTimeout(siguiente, 1200)
    // si el primero falla rápido, el siguiente entra sin esperar (ya lo hace siguiente()); si no hay más, termina
  })
}

/** Ejecuta pasos ya conocidos (⚡ o 🧠). */
async function correr(pasos: Paso[]): Promise<string | null> {
  useEditor.getState().guardarYa()
  pausarHistorial(true)
  try {
    const res: string[] = []
    for (const p of pasos) {
      const r = await ejecutar(p.herramienta, p.args)
      if (/^(No |Error|AVISO|Herramienta)/.test(r)) return null
      res.push(r)
    }
    return res.join(' ')
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}

/** Si la clave de Gemini es inválida, no se vuelve a intentar con ella hasta que la cambies en ⚙. */
let geminiRota = false
export function reintentarGemini() {
  geminiRota = false
}

/** La última orden, para olvidar lo aprendido si justo después dices «deshaz». */
let ultima = { texto: '', origen: '', t: 0 }

export async function ordenar(orden: { audio?: string; texto?: string }, onPaso?: (t: string) => void): Promise<string> {
  const t0 = performance.now()
  const seg = () => `(${((performance.now() - t0) / 1000).toFixed(1)} s)`
  const texto = orden.texto?.trim() || ''

  if (texto) {
    // 1) ⚡ órdenes frecuentes
    const r = interpretarRapido(texto)
    if (r) {
      const out = await correr(r)
      if (out != null) {
        let extra = ''
        const deshizo = r.some((p) => p.herramienta === 'pulsar_boton' && p.args?.texto === '↶')
        if (deshizo && (ultima.origen === 'ia' || ultima.origen === 'memoria') && Date.now() - ultima.t < 30000) {
          olvidarFrase(ultima.texto)
          extra = ' · Olvidé «' + ultima.texto + '» para no repetir el error.'
        }
        ultima = { texto, origen: 'rapido', t: Date.now() }
        return `⚡ «${texto}» → ${out}${extra} ${seg()}`
      }
    }
    // 2) 🧠 órdenes aprendidas
    const m = buscarEnMemoria(texto)
    if (m) {
      const out = await correr(m.pasos)
      if (out != null) {
        anotarUso(m.receta, texto)
        ultima = { texto, origen: 'memoria', t: Date.now() }
        return `🧠 «${texto}» → ${out} ${seg()}`
      }
    }
  }

  // 3) IA
  const estado = estadoParaIA()
  const pedidoTexto = 'Orden (dictada, puede traer errores de dictado; NO escribas la línea «Oí»): ' + texto + '\nEstado actual del proyecto:\n' + estado
  const partes: any[] = []
  if (orden.audio) partes.push({ inlineData: { mimeType: 'audio/wav', data: orden.audio } })
  else partes.push({ text: 'Orden (dictada, puede traer errores de dictado; NO escribas la línea «Oí»): ' + texto })
  partes.push({ text: 'Estado actual del proyecto:\n' + estado })
  const convs: Conversacion[] = []
  // Gemini lite primero (rápido y con cupo amplio); Groq entra de relevo (su plan gratis solo aguanta ~1 orden por minuto)
  if (claveGemini() && !geminiRota) convs.push(conGemini(partes))
  if (texto && groqDisponible()) convs.push(conGroq(pedidoTexto))
  if (!convs.length && claveGemini()) convs.push(conGemini(partes))
  if (!convs.length && texto && claveGroq()) return `«${texto}» → Groq gratis llegó a su tope por minuto. Espera unos segundos y repítelo (o guarda también la clave de Gemini en ⚙ para que te cubra).`
  if (!convs.length) return `«${texto}» → esta orden necesita IA y no hay clave guardada: toca ⚙, pega la de Groq o Gemini y pulsa Guardar.`

  const avisos: string[] = []
  const aprendidos: Paso[] = []
  let puedeAprender = true
  let revisado = false
  let oi = texto
  const fin = (t: string) => (oi ? `«${oi}» → ` : '') + t + ' ' + seg()
  useEditor.getState().guardarYa()
  pausarHistorial(true)
  try {
    const { conv, res: r0 } = await carrera(convs)
    let res = r0
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      if (vuelta > 0) res = await conv.pedir(false)
      const mo = res.texto.match(/O[ií]:\s*«?([^»\n]+)/)
      if (mo && !oi) oi = mo[1]!.trim().replace(/[».]+$/, '')
      if (!res.llamadas.length) {
        const t = res.texto.replace(/O[ií]:[^\n]*/, '').trim()
        if (vuelta > 0 && !avisos.length && oi && puedeAprender && aprendidos.length) {
          aprender(oi, aprendidos)
          ultima = { texto: oi, origen: 'ia', t: Date.now() }
        }
        return fin(avisos.length ? avisos.join(' · ') : t || 'No supe qué hacer.')
      }
      conv.agregarModelo(res.crudo)
      const respuestas: { ll: Llamada; resp: any }[] = []
      for (const [i, ll] of res.llamadas.entries()) {
        onPaso?.(String(ll.name).replace(/_/g, ' '))
        const g = oi ? generalizar(ll.name, ll.args, oi) : null
        const r = await ejecutar(ll.name, ll.args || {})
        if (r.startsWith('AVISO:')) {
          if (!revisado) {
            revisado = true // antes de rendirse, se revisa otra vez
            respuestas.push({ ll, resp: { resultado: 'Revisa otra vez: casi todo se puede con cambiar_ajustes (cualquier campo), crear_pieza, ajustar_animacion_biblioteca o pulsar_boton. Si hay una forma, hazla ahora. Si de verdad no existe, vuelve a llamar no_se_puede.' } })
            continue
          }
          avisos.push(r.slice(6))
        } else if (!/^(No |Error|Herramienta)/.test(r)) {
          if (g) aprendidos.push(g)
          else puedeAprender = false
        }
        const resp: any = { resultado: r }
        if (i === res.llamadas.length - 1) resp.estado_nuevo = JSON.parse(estadoParaIA(true))
        respuestas.push({ ll, resp })
      }
      const FINALES = ['cambiar_ajustes', 'ajustar_animacion_biblioteca', 'copiar_ajustes', 'crear_pieza', 'borrar_piezas', 'duplicar_piezas', 'ajustar_proyecto', 'ir_a', 'reproducir', 'no_se_puede']
      const malos = respuestas.some((x) => /^(No |Error|Herramienta|Revisa otra vez)/.test(String(x.resp.resultado)))
      if (!malos && res.llamadas.every((ll) => FINALES.includes(ll.name))) {
        if (avisos.length) return fin(avisos.join(' · '))
        if (oi && puedeAprender && aprendidos.length) aprender(oi, aprendidos)
        ultima = { texto: oi, origen: 'ia', t: Date.now() }
        return fin(respuestas.map((x) => x.resp.resultado).join(' ') + (conv.nombre === 'Groq' ? ' · Groq' : ''))
      }
      conv.agregarRespuestas(respuestas)
      if (avisos.length && res.llamadas.every((ll) => ll.name === 'no_se_puede')) return fin(avisos.join(' · '))
    }
    return fin('Hecho (orden larga).')
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}
