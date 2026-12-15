// Una orden completa: ⚡ instantánea (sin IA) → 🧠 aprendida (sin IA) → IA (Groq y/o Gemini, en carrera).
// Lo que resuelve la IA se aprende para la próxima vez.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { pausarHistorial, useEditor } from '../../store/editorStore'
import { anotar } from './registro'
import { buscarEnMapa, resumirEntradas } from './mapa'
import { ejecutar, estadoParaIA, fijarNecesidad, necesidades } from './acciones'
import { claveGemini, pedir } from './gemini'
import { claveGroq, groqDisponible, pedirGroq } from './groq'
import { anotarUso, aprender, buscarEnMemoria, generalizar, olvidarFrase } from './memoria'
import { interpretarRapido, sin, type Paso } from './rapido'
import { describirPantalla, pararDeslizar } from './pantalla'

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
  modelo?: string
  pedir(primera: boolean): Promise<Respuesta>
  agregarModelo(crudo: any): void
  agregarRespuestas(rs: { ll: Llamada; resp: any }[]): void
}

function conGemini(partes: any[], cancelar?: AbortSignal): Conversacion {
  const contents: any[] = [{ role: 'user', parts: partes }]
  const yo: Conversacion = {
    nombre: 'Gemini',
    async pedir(primera) {
      const { j, modelo } = await pedir(contents, new Set(), primera, cancelar)
      anotar('Gemini respondió (' + modelo + ')')
      yo.modelo = modelo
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
  return yo
}
function conGroq(texto: string, cancelar?: AbortSignal): Conversacion {
  const mensajes: any[] = [{ role: 'user', content: texto }]
  const yo: Conversacion = {
    nombre: 'Groq',
    async pedir() {
      const { msg, modelo } = await pedirGroq(mensajes, cancelar)
      anotar('Groq respondió (' + modelo + ')')
      yo.modelo = 'Groq ' + modelo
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
  return yo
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

export async function ordenar(orden: { audio?: string; texto?: string }, onPaso?: (t: string) => void, cancelar?: AbortSignal): Promise<string> {
  const t0 = performance.now()
  const vivo = () => {
    if (cancelar?.aborted) throw new Error('cancelada')
  }
  const seg = () => `(${((performance.now() - t0) / 1000).toFixed(1)} s)`
  const texto = orden.texto?.trim() || ''

  // una orden nueva para el deslizamiento lento; «para» / «ya» solo lo detienen
  if (pararDeslizar() && /^(para|paralo|parar|detente|deten|stop|ya|basta|alto|quieto|espera)( ya)?( de deslizar)?$/.test(sin(texto))) return '⚡ Dejé de deslizar.'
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
      // «borra los subtítulos» sin subtítulos: se avisa, no hace falta preguntarle a la IA
      const f = r.length === 1 && r[0]!.herramienta === 'borrar_piezas' ? r[0]!.args?.filtro : null
      if (f?.todas && !useEditor.getState().P.clips.some((c) => c.lane === f.carril)) return `⚡ «${texto}» → No hay nada que borrar en ese carril. ${seg()}`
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

  // 3) IA: solo se le manda lo que esta orden necesita
  const st0 = useEditor.getState()
  const selLane = st0.P.clips.find((c) => c.id === st0.selId)?.lane
  const nec = texto ? necesidades(texto) : { carriles: [selLane || 'txt'], docs: [selLane || 'txt'], lib: true, botones: false, proyecto: false }
  fijarNecesidad(nec)
  const estado = estadoParaIA(false, nec)
  anotar(`IA: mensaje de ${estado.length} caracteres (listas: ${nec.carriles.join(',') || 'ninguna'}${nec.lib ? ', biblioteca' : ''}${nec.botones ? ', botones' : ''})`)
  const pedidoTexto = 'Orden (dictada, puede traer errores de dictado): ' + texto + '\nEstado:\n' + estado
  const partes: any[] = []
  if (orden.audio) partes.push({ inlineData: { mimeType: 'audio/wav', data: orden.audio } })
  else partes.push({ text: 'Orden (dictada, puede traer errores de dictado): ' + texto })
  partes.push({ text: 'Estado:\n' + estado })
  const convs: Conversacion[] = []
  // Gemini lite primero (rápido y con cupo amplio); Groq entra de relevo (su plan gratis solo aguanta ~1 orden por minuto)
  if (claveGemini() && !geminiRota) convs.push(conGemini(partes, cancelar))
  if (texto && groqDisponible()) convs.push(conGroq(pedidoTexto, cancelar))
  if (!convs.length && claveGemini()) convs.push(conGemini(partes, cancelar))
  if (!convs.length && texto && claveGroq()) return `«${texto}» → Groq gratis llegó a su tope por minuto. Espera unos segundos y repítelo (o guarda también la clave de Gemini en ⚙ para que te cubra).`
  if (!convs.length) return `«${texto}» → esta orden necesita IA y no hay clave guardada: toca ⚙, pega la de Groq o Gemini y pulsa Guardar.`

  const avisos: string[] = []
  const hechos: string[] = []
  let fallos: string[] = [] // errores que la IA no llegó a corregir después
  let quien = ''
  const aprendidos: Paso[] = []
  let puedeAprender = true
  let revisado = false
  let oi = texto
  /** Informe exacto de lo que pasó: cada paso hecho, lo que falló y lo que la IA dijo que no se puede. */
  const informe = (textoIA = '') => {
    const p: string[] = []
    if (hechos.length) p.push((fallos.length || avisos.length ? '' : '✅ ') + (hechos.length > 1 ? hechos.map((h, i) => `${i + 1}) ${h}`).join(' ') : hechos[0]))
    if (fallos.length) p.push('❌ No salió: ' + fallos.join(' · '))
    if (avisos.length) p.push('⚠ No lo hice: ' + avisos.join(' · '))
    if (!p.length) p.push(textoIA ? '⚠ La IA no hizo nada y respondió: ' + textoIA.slice(0, 160) : '⚠ La IA no hizo nada: no entendió la orden. Dígala de otra forma o con más detalle.')
    return p.join(' ')
  }
  const fin = (t: string) => (oi ? `«${oi}» → ` : '') + t + ` (${quien ? quien + ' · ' : ''}${seg().slice(1, -1)})`
  useEditor.getState().guardarYa()
  pausarHistorial(true)
  try {
    const { conv, res: r0 } = await carrera(convs)
    let res = r0
    quien = conv.modelo || conv.nombre
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      vivo()
      if (vuelta > 0) res = await conv.pedir(false)
      vivo()
      const mo = res.texto.match(/O[ií]:\s*«?([^»\n]+)/)
      if (mo && !oi) oi = mo[1]!.trim().replace(/[».]+$/, '')
      if (!res.llamadas.length) {
        const t = res.texto.replace(/O[ií]:[^\n]*/, '').trim()
        if (vuelta > 0 && !avisos.length && oi && puedeAprender && aprendidos.length) {
          aprender(oi, aprendidos)
          ultima = { texto: oi, origen: 'ia', t: Date.now() }
        }
        // si ya hizo algo y luego no dijo nada, se cuenta lo hecho (antes decía «No supe qué hacer» aunque sí había hecho algo)
        return fin(informe(t))
      }
      conv.agregarModelo(res.crudo)
      const respuestas: { ll: Llamada; resp: any }[] = []
      for (const [i, ll] of res.llamadas.entries()) {
        vivo()
        if (ll.name === 'ver_estado' || ll.name === 'ver_pantalla') {
          // consulta: no cambia nada ni se aprende
          const r = await ejecutar(ll.name, ll.args || {})
          let dato: unknown = r
          try {
            dato = JSON.parse(r)
          } catch {
            /* texto */
          }
          respuestas.push({ ll, resp: { resultado: dato } })
          continue
        }
        onPaso?.(String(ll.name).replace(/_/g, ' '))
        const g = oi ? generalizar(ll.name, ll.args, oi) : null
        const r = await ejecutar(ll.name, ll.args || {})
        if (r.startsWith('AVISO:')) {
          if (!revisado) {
            revisado = true // antes de rendirse, se revisa otra vez
            const guia = buscarEnMapa(oi || texto)
            respuestas.push({
              ll,
              resp: {
                resultado: 'Revisa otra vez antes de rendirte: puedes abrir cualquier pantalla, tocar y escribir_campo como el usuario. Mira la guía de la app y la pantalla. Si hay una forma, hazla ahora. Solo si la guía dice que aún no existe, vuelve a llamar no_se_puede.',
                guia_de_la_app: resumirEntradas(guia.length ? guia : []),
                pantalla_ahora: describirPantalla(),
              },
            })
            continue
          }
          avisos.push(r.slice(6))
        } else if (/^(No |Error|Herramienta)/.test(r)) fallos.push(r.replace(/^Error: /, ''))
        else {
          hechos.push(r)
          fallos = [] // lo que falló antes ya se corrigió
          if (g) aprendidos.push(g)
          else puedeAprender = false
        }
        const resp: any = { resultado: r }
        if (i === res.llamadas.length - 1) resp.estado_nuevo = JSON.parse(estadoParaIA(true))
        respuestas.push({ ll, resp })
      }
      const FINALES = ['animar_objetos', 'deslizar', 'cambiar_ajustes', 'ajustar_animacion_biblioteca', 'copiar_ajustes', 'crear_pieza', 'borrar_piezas', 'duplicar_piezas', 'ajustar_proyecto', 'ir_a', 'reproducir', 'no_se_puede']
      const malos = respuestas.some((x) => /^(No |Error|Herramienta|Revisa otra vez)/.test(String(x.resp.resultado)))
      if (!malos && res.llamadas.every((ll) => FINALES.includes(ll.name))) {
        if (!avisos.length && oi && puedeAprender && aprendidos.length) aprender(oi, aprendidos)
        ultima = { texto: oi, origen: 'ia', t: Date.now() }
        return fin(informe())
      }
      conv.agregarRespuestas(respuestas)
      if (avisos.length && res.llamadas.every((ll) => ll.name === 'no_se_puede')) return fin(informe())
    }
    return fin(informe() + ' (la orden tenía muchos pasos: paré en el 12.º)')
  } finally {
    pausarHistorial(false)
    useEditor.getState().guardarYa()
  }
}
