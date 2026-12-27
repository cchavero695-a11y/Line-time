// Lo que la voz puede hacer: acceso a TODO el proyecto y a todos los botones de la app.
// No es una lista cerrada de órdenes: cualquier ajuste de cualquier pieza se puede cambiar,
// cualquier botón visible se puede pulsar y cualquier sección se puede abrir.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { clamp, uid } from '../../engine/motor.js'
import type { Clip, Lane, Proyecto } from '../../model/proyecto'
import { LANES } from '../../model/proyecto'
import { useEditor } from '../../store/editorStore'
import { LF_CURVES, TITLES, editarEntradaBiblioteca } from '../panel/Pantallas'
import { TXSK } from '../../model/proyecto'
import { abrir, buscarObjeto, deslizar, DESTINOS, describirPantalla, escribirCampo, nombresDeObjetos, objetoAbierto, tocar } from './pantalla'
import { buscarEnMapa, INDICE_MAPA, resumirEntradas } from './mapa'

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const CARRILES = LANES.map((l) => l.k)
const NOMBRE_CARRIL: Record<string, string> = Object.fromEntries(LANES.map((l) => [l.k, l.n]))
const COMUNES = ['ts', 'te']
const MOV = ['x', 'y', 's', 'o', 'ai', 'ad', 'ao', 'od', 'ez', 'bz', 'ds', 'anim']
export const CAMPOS: Record<string, string[]> = {
  txt: [...COMUNES, ...MOV, 'text', 'font', 'weight', 'size', 'color', 'ls', 'lh', 'shadow', 'shadowColor', 'align', 'ln', 'sub', ...TXSK],
  frm: [...COMUNES, ...MOV, 'a', 'w', 'pm', 'pcs'],
  zoom: [...COMUNES, 'zt', 'z0', 'z1', 'fx', 'fy', 'fx2', 'fy2', 'ez', 'bz', 'hold'],
  trn: [...COMUNES, 'style', 'type', 'color', 'dir'],
  efx: [...COMUNES, 'fx', 'nm', 'ly', 'fi', 'fo', 'type', 'amt', 'sz', 'br', 'ct', 'sat', 'hue', 'tmp'],
  brl: [...COMUNES, 'a', 'x', 'y', 's', 'vol', 'from'],
  sfx: [...COMUNES, 'a', 'vol', 'from', 'fi', 'fo'],
  mus: [...COMUNES, 'a', 'vol', 'from', 'fi', 'fo'],
}
export const LISTA_DE: Record<string, 'txtAnim' | 'frmAnim' | 'trn'> = { txt: 'txtAnim', frm: 'frmAnim', trn: 'trn' }
export const CAMPO_LIB: Record<string, string> = { txt: 'anim', frm: 'anim', trn: 'style' }
/** Parámetros editables de una animación de la biblioteca, en palabras simples. */
export function paramsLib(e: any) {
  const f = e?.fx || {}
  const exitOnly = f.ex && (f.d || 0) <= 0.02
  return {
    id: e.id,
    nombre: e.name,
    duracion: f.k ? f.d : exitOnly ? f.ex?.d : f.d,
    curva: exitOnly ? undefined : f.spr ? 'spr' : f.ez,
    entre: f.u === 'char' || f.u === 'word' ? f.st : undefined,
    por: f.u === 'char' ? 'letra' : f.u === 'word' ? 'palabra' : f.u === 'line' ? 'línea' : undefined,
    solo_duracion: !!f.k || undefined,
  }
}

/* ---------- elegir piezas ---------- */
export interface Filtro {
  ids?: string[]
  carril?: string
  seleccionada?: boolean
  todas?: boolean
  desde?: number
  hasta?: number
  texto_contiene?: string
  indices?: number[]
}
export function elegir(P: Proyecto, f: Filtro = {}): Clip[] {
  const st = useEditor.getState()
  let L = P.clips.slice().sort((a, b) => (a.lane === b.lane ? a.ts - b.ts : CARRILES.indexOf(a.lane) - CARRILES.indexOf(b.lane)))
  if (f.ids?.length) return L.filter((c) => f.ids!.includes(c.id))
  if (f.seleccionada) return L.filter((c) => c.id === st.selId)
  if (f.carril) L = L.filter((c) => c.lane === f.carril)
  if (f.desde != null) L = L.filter((c) => c.te > f.desde!)
  if (f.hasta != null) L = L.filter((c) => c.ts < f.hasta!)
  if (f.texto_contiene) {
    const q = f.texto_contiene.toLowerCase()
    L = L.filter((c) => String(c.text || c.nm || '').toLowerCase().includes(q))
  }
  if (f.indices?.length) L = f.indices.map((i) => L[i - 1]).filter(Boolean) as Clip[]
  if (!f.todas && !f.carril && f.desde == null && f.hasta == null && !f.texto_contiene && !f.indices?.length) return L.filter((c) => c.id === st.selId)
  return L
}

/* ---------- dónde vive cada ajuste en el panel (para mostrarlo "como si lo tocaran") ---------- */
function pantallaDe(c: Clip, campos: string[]): string {
  const k = campos[0] || ''
  if (c.lane === 'txt' && ['text', 'font', 'weight', 'size', 'ls', 'color', 'x', 'y', 's', 'o'].includes(k)) return 'font'
  if (c.lane === 'frm' && ['w', 'x', 'y', 's', 'o'].includes(k)) return 'place'
  if (['ai', 'ad', 'ao', 'od', 'ds'].includes(k)) return 'anim'
  if (['ez', 'bz'].includes(k)) return 'curve'
  if (c.lane === 'zoom' && ['z0', 'z1', 'fx', 'fy', 'fx2', 'fy2'].includes(k)) return 'zbox'
  if (c.lane === 'txt' && (['fill', 'g2', 'ga', 'tex', 'stw', 'stc', 'shx', 'shy', 'sho', 'shadow', 'shadowColor', 'bxon', 'bg', 'bga', 'bgp', 'bgr', 'it', 'up', 'lh', 'align'].includes(k) || k === 'ln')) return 'lines'
  return 'cfg'
}
async function mostrar(c: Clip, campos: string[]) {
  const st = useEditor.getState()
  const t = pantallaDe(c, campos)
  if (st.selId !== c.id) st.seleccionar(c.id)
  useEditor.getState().setNAV(t === 'cfg' ? [{ t: 'cfg' }] : [{ t: 'cfg' }, { t }])
  const T = useEditor.getState().T
  if (T < c.ts || T >= c.te) {
    st.pause()
    st.irA(Math.min(c.te - 0.05, c.ts + Math.min(0.6, (c.te - c.ts) / 2)))
  }
  await espera(110)
  marcarFilas(campos)
}
/** Ilumina en el panel las filas que se están cambiando. */
function marcarFilas(campos: string[]) {
  const nombres: Record<string, string[]> = { x: ['X'], y: ['Y'], s: ['Escala'], o: ['Opacidad'], size: ['Tamaño'], ls: ['Espaciado'], color: ['Color'], weight: ['Grueso'], font: ['Letra'], w: ['Ancho'], z0: ['Escala inicial'], z1: ['Escala'], fx: ['Horizontal (%)', 'Horizontal inicial'], fy: ['Vertical (%)', 'Vertical inicial'], fx2: ['Horizontal final'], fy2: ['Vertical final'], ai: ['Entrada'], ao: ['Salida'], ad: ['Dura'], od: ['Dura'], ds: ['Distancia'] }
  const aside = document.querySelector('aside')
  if (!aside) return
  for (const row of aside.querySelectorAll<HTMLElement>('.row')) {
    const l = row.querySelector('label')?.textContent?.trim() || ''
    if (campos.some((k) => (nombres[k] || []).some((n) => l.startsWith(n)))) {
      row.classList.remove('vozfoco')
      void row.offsetWidth
      row.classList.add('vozfoco')
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }
}

/* ---------- cambiar valores con animación ---------- */
function valorNuevo(actual: any, pedido: any): any {
  if (pedido && typeof pedido === 'object' && !Array.isArray(pedido)) {
    const a = Number(actual) || 0
    if ('sumar' in pedido) return a + Number(pedido.sumar)
    if ('restar' in pedido) return a - Number(pedido.restar)
    if ('multiplicar' in pedido) return a * Number(pedido.multiplicar)
    if ('valor' in pedido) return pedido.valor
  }
  return pedido
}
async function animarCambios(lista: { id: string; cambios: Record<string, any> }[]) {
  const st = useEditor.getState()
  const desde: Record<string, Record<string, number>> = {}
  const numericos: Record<string, Record<string, number>> = {}
  const directos: Record<string, Record<string, any>> = {}
  for (const { id, cambios } of lista) {
    const c = st.P.clips.find((x) => x.id === id)
    if (!c) continue
    for (const [k, v] of Object.entries(cambios)) {
      const a = c[k]
      if (typeof v === 'number' && (typeof a === 'number' || a == null) && Number.isFinite(v)) {
        ;(desde[id] ||= {})[k] = typeof a === 'number' ? a : v
        ;(numericos[id] ||= {})[k] = v
      } else (directos[id] ||= {})[k] = v
    }
  }
  for (const [id, ch] of Object.entries(directos)) useEditor.getState().tocarClip(id, ch as Partial<Clip>)
  const dur = 260
  const t0 = performance.now()
  await new Promise<void>((res) => {
    const paso = () => {
      const p = clamp((performance.now() - t0) / dur, 0, 1)
      const e = 1 - Math.pow(1 - p, 3)
      for (const [id, ch] of Object.entries(numericos)) {
        const o: Record<string, number> = {}
        for (const [k, v] of Object.entries(ch)) {
          const a = desde[id]![k]!
          const r = a + (v - a) * e
          o[k] = p >= 1 ? v : Math.abs(v - a) > 5 ? Math.round(r) : +r.toFixed(3)
        }
        useEditor.getState().tocarClip(id, o as Partial<Clip>)
      }
      if (p < 1) requestAnimationFrame(paso)
      else res()
    }
    requestAnimationFrame(paso)
  })
}

/* ---------- botones de la app ---------- */
export function botonesVisibles(): string[] {
  const out: string[] = []
  for (const el of document.querySelectorAll<HTMLElement>('.ltapp button, .ltapp .gorow, .ltapp label.fbtn, .ltapp .cathd, .ltapp .libitem, .ltapp .cv, .ltapp .efxcard, .ltapp .it')) {
    if (!el.offsetParent || el.closest('.vozbox, .vozajustes')) continue // los botones de la propia voz no le sirven a la IA
    const t = (el.innerText || el.title || '').replace(/\s+/g, ' ').trim()
    if (t && !out.includes(t.slice(0, 50))) out.push(t.slice(0, 50))
  }
  return out
}
async function pulsar(texto: string): Promise<string> {
  const q = texto.trim().toLowerCase()
  const els = [...document.querySelectorAll<HTMLElement>('.ltapp button, .ltapp .gorow, .ltapp .cathd, .ltapp .libitem, .ltapp .cv, .ltapp .efxcard, .ltapp .it')].filter((e) => e.offsetParent)
  const txt = (e: HTMLElement) => (e.innerText || e.title || '').replace(/\s+/g, ' ').trim().toLowerCase()
  const el = els.find((e) => txt(e) === q) || els.find((e) => txt(e).startsWith(q)) || els.find((e) => txt(e).includes(q))
  if (!el) return `No encontré un botón «${texto}» en la pantalla.`
  if (el.querySelector('input[type=file]') || el.matches('label.fbtn')) return 'Ese botón sube un archivo: eso lo tiene que hacer el usuario.'
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  el.classList.add('voztoque')
  await espera(160)
  el.click()
  await espera(120)
  el.classList.remove('voztoque')
  return 'Pulsado: ' + (el.innerText || '').trim().slice(0, 60)
}

/* ---------- el estado que ve la IA: SOLO lo que hace falta para esta orden ---------- */
// La IA ya conoce la app de memoria (instrucciones fijas). En cada orden recibe la pieza seleccionada,
// un resumen de los carriles y, solo si la orden lo necesita, la lista de piezas, la biblioteca o los botones.
// Si le falta algo, lo pide con la herramienta ver_estado. Así el mensaje es corto, rápido y gasta poco cupo.
export interface Necesita {
  carriles: string[] // carriles cuya lista de piezas se manda
  docs: string[] // carriles cuyos campos se explican en las instrucciones
  lib: boolean
  botones: boolean
  proyecto: boolean
  orden?: string
}
const PALABRAS_CARRIL: [string, RegExp][] = [
  ['txt', /subt[ií]tul|text|frase|letra|palabra|t[ií]tulo|rótulo|rotulo/],
  ['frm', /frame|imagen|logo|png|foto|objeto/],
  ['zoom', /zoom|acerc|alej|plano|pane[oa]|panear|c[aá]mara/],
  ['trn', /transici|flash|fundido a negro|barrido/],
  ['efx', /efecto|desenfo|blur|grano|vi[ñn]eta|blanco y negro|sepia|filtro/],
  ['brl', /b-? ?roll|broll|toma de apoyo|clip de apoyo/],
  ['sfx', /sonido|sfx|efecto de sonido|whoosh/],
  ['mus', /m[uú]sica|canci[oó]n|cancion/],
]
// solo hace falta la lista cuando hay que ELEGIR piezas concretas («todos» se resuelve con el filtro, sin lista)
const VARIAS = /\bsegundo\b|\bdel\b.*\bal\b|primer|tercer|cuart|quint|sext|s[eé]ptim|octav|noven|d[eé]cim|[uú]ltim|siguiente|anterior|\bcada\b|que dice|\d+(º|°|o|a)?\s*(subt|text|zoom|frame)|\bel \d|\bla \d/
const ANIM = /anim|aparezc|aparec|entr|sal(ga|ida|e)|rebot|curva|r[aá]pid|lent|movimiento|tiembl|estilo|transici|efecto/
const BOTONES = /bot[oó]n|puls|abre|abrir|ll[eé]v|\bve a\b|\bir a\b|apartado|secci[oó]n|muestr|ens[eé][ñn]|entra|\bpasa\b|vuelve|regresa|cierra|cerrar|atr[aá]s|export|descarg|remotion|biblioteca|divid|separ|configur|men[uú]|pantalla|pesta[ñn]|creador|ajustes|desliz|scroll|opciones|objeto/
const PROYECTO = /proyecto|fps|resoluci|ancho|alto|vertical|horizontal|duraci[oó]n del (video|proyecto)|carril/
export function necesidades(orden: string): Necesita {
  const o = orden.toLowerCase()
  const st = useEditor.getState()
  const sel = st.P.clips.find((c) => c.id === st.selId)
  const nombrados = PALABRAS_CARRIL.filter(([, re]) => re.test(o)).map(([k]) => k)
  const varias = VARIAS.test(o) || !sel
  const carriles = varias ? (nombrados.length ? nombrados : sel ? [sel.lane] : ['txt']) : []
  const docs = [...new Set([...(sel ? [sel.lane] : []), ...nombrados])]
  if (!docs.length) docs.push('txt')
  return { orden, carriles, docs, lib: ANIM.test(o) || docs.some((k) => k === 'trn' || k === 'efx'), botones: BOTONES.test(o) || st.NAV.length > 1, proyecto: PROYECTO.test(o) }
}
let ultimaNecesidad: Necesita = { carriles: [], docs: ['txt'], lib: false, botones: false, proyecto: false }
export const fijarNecesidad = (n: Necesita) => void (ultimaNecesidad = n)

const limpia = (c: Clip) => {
  const o: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(c)) {
    if (k === 'wt' || k === 'tfx' || k === 'ofx' || k === 'lane' || v === undefined || v === '') continue
    o[k] = k === 'pcs' && Array.isArray(v) ? (v as any[]).map((p) => ({ id: p.id, nm: p.nm, tp: p.tp, dl: p.dl, anim: p.anim, ai: p.ai, ad: p.ad })) : v
  }
  return o
}
/** Lista compacta de un carril: lo común una vez; cada pieza solo su n, id, tiempos, texto y lo que la diferencia. */
function listaCarril(P: Proyecto, lane: string) {
  const L = elegir(P, { carril: lane, todas: true }).map(limpia)
  const comun: Record<string, unknown> = {}
  if (L.length > 1)
    for (const [k, v] of Object.entries(L[0]!)) {
      if (['id', 'ts', 'te', 'text'].includes(k)) continue
      const j = JSON.stringify(v)
      if (L.every((o) => JSON.stringify(o[k]) === j)) comun[k] = v
    }
  return {
    comun,
    lista: L.map((o, i) => {
      const r: Record<string, unknown> = { n: i + 1 }
      for (const [k, v] of Object.entries(o)) if (!(k in comun)) r[k] = k === 'text' && typeof v === 'string' && v.length > 60 ? v.slice(0, 60) + '…' : v
      return r
    }),
  }
}
const LISTA_LIB: Record<string, string> = { txt: 'txtAnim', frm: 'frmAnim', trn: 'trn', efx: 'efx' }
function biblioteca(P: Proyecto, carriles: string[]) {
  const listas = carriles.length ? carriles.map((k) => LISTA_LIB[k]).filter(Boolean) : Object.values(LISTA_LIB)
  return Object.fromEntries(listas.map((k) => [k, Object.fromEntries(((P.lib as any)[k!] || []).map((e: any) => [e.id, e.name]))]))
}
/** Lo que se le manda a la IA. ligero = respuesta intermedia (sin biblioteca ni proyecto). */
export function estadoParaIA(ligero = false, n: Necesita = ultimaNecesidad): string {
  const st = useEditor.getState()
  const P = st.P
  const sel = P.clips.find((c) => c.id === st.selId)
  const lsel = sel && LISTA_DE[sel.lane]
  const enUso = sel && lsel ? (P.lib[lsel] || []).find((e: any) => e.id === sel[CAMPO_LIB[sel.lane]!]) : undefined
  const top = st.NAV[st.NAV.length - 1]
  const abierta = top?.t === 'lib' && top.edit && lsel ? (P.lib[lsel] || []).find((e: any) => e.id === top.edit) : undefined
  const resumen: Record<string, string> = {}
  for (const lane of CARRILES) {
    const L = P.clips.filter((c) => c.lane === lane)
    if (L.length) resumen[lane] = `${L.length} pieza${L.length > 1 ? 's' : ''} (${Math.min(...L.map((c) => c.ts))}–${Math.max(...L.map((c) => c.te))} s)`
  }
  const nSel = sel ? elegir(P, { carril: sel.lane, todas: true }).findIndex((c) => c.id === sel.id) + 1 : 0
  const e: Record<string, unknown> = {
    cabezal_segundos: +st.T.toFixed(2),
    pantalla_abierta: st.NAV.map((x) => TITLES[x.t] || x.t).join(' › ') || 'tabla de carriles',
    pieza_seleccionada: sel ? { carril: sel.lane, n: nSel, ...limpia(sel) } : null,
    piezas_en_cada_carril: resumen,
  }
  const ob = objetoAbierto()
  if (ob) {
    const lo = P.lib[ob.p.tp === 'texto' ? 'txtAnim' : 'frmAnim'] || []
    e.objeto_abierto = { nombre: ob.p.nm, tipo: ob.p.tp, n: ob.i + 1, animacion_de_biblioteca: (lo as any[]).find((x) => x.id === ob.p.anim)?.name || '(ninguna)', nota: 'las órdenes «este objeto», «el seleccionado», «abre la biblioteca» se refieren a ESTE objeto, no al frame entero' }
  }
  if (sel?.lane === 'frm' && sel.pcs?.length) e.objetos_del_frame = sel.pcs.map((p: any) => p.nm)
  if (enUso && !ligero) e.animacion_de_biblioteca_de_la_seleccionada = { lista: lsel, ...paramsLib(enUso) }
  if (abierta) e.animacion_de_biblioteca_abierta_en_pantalla = { lista: lsel, ...paramsLib(abierta) }
  if (n.carriles.length) e.piezas_por_carril = Object.fromEntries(n.carriles.filter((k) => resumen[k]).map((k) => [k, listaCarril(P, k)]))
  if (n.lib && !ligero) e.biblioteca_id_nombre = biblioteca(P, n.docs)
  if (n.botones || ligero) e.pantalla_ahora = describirPantalla()
  const guia = ligero ? [] : buscarEnMapa(n.orden || '')
  if (guia.length) e.guia_de_la_app = resumirEntradas(guia)
  if (n.proyecto && !ligero) e.proyecto = { ancho: P.w, alto: P.h, fps: P.fps, duracion: P.dur, video: P.video.name || null, carriles_apagados: Object.entries(P.lanes).filter(([, v]) => v?.off).map(([k]) => k) }
  return JSON.stringify(e)
}
/** Para la herramienta ver_estado: lo que la IA pida y no le llegó. */
function verEstado(que: string, carril?: string): string {
  const P = useEditor.getState().P
  if (que === 'piezas') return JSON.stringify(carril ? { [carril]: listaCarril(P, carril) } : Object.fromEntries(CARRILES.filter((k) => P.clips.some((c) => c.lane === k)).map((k) => [k, listaCarril(P, k)])))
  if (que === 'biblioteca') return JSON.stringify(biblioteca(P, carril ? [carril] : []))
  if (que === 'botones') return JSON.stringify(botonesVisibles())
  return JSON.stringify({ ancho: P.w, alto: P.h, fps: P.fps, duracion: P.dur, carriles_apagados: Object.entries(P.lanes).filter(([, v]) => v?.off).map(([k]) => k) })
}

/* ---------- herramientas que se le dan a Gemini ---------- */
const FILTRO = {
  type: 'OBJECT',
  description: 'Qué piezas. Sin nada = la seleccionada.',
  properties: {
    ids: { type: 'ARRAY', items: { type: 'STRING' } },
    carril: { type: 'STRING', enum: CARRILES },
    seleccionada: { type: 'BOOLEAN' },
    todas: { type: 'BOOLEAN' },
    desde: { type: 'NUMBER' },
    hasta: { type: 'NUMBER' },
    texto_contiene: { type: 'STRING' },
    indices: { type: 'ARRAY', items: { type: 'INTEGER' } },
  },
}
export const HERRAMIENTAS = [
  {
    name: 'cambiar_ajustes',
    description:
      'Cambia CUALQUIER ajuste (campo) de una o varias piezas. cambios_json es un objeto JSON {campo: valor}. El valor puede ser absoluto o relativo: {"sumar":n}, {"restar":n}, {"multiplicar":n}. Sirve para todo: posición, tamaño, color, letra, tiempos (ts/te), animaciones, curvas, zoom, volumen, efectos, estilo, etc.',
    parameters: { type: 'OBJECT', properties: { filtro: FILTRO, cambios_json: { type: 'STRING' } }, required: ['cambios_json'] },
  },
  {
    name: 'copiar_ajustes',
    description: 'Copia ajustes de una pieza a otras (ej. «aplica este estilo a todos»). campos: lista de campos a copiar; vacía = todo el estilo y la animación (sin texto ni tiempos).',
    parameters: { type: 'OBJECT', properties: { desde_id: { type: 'STRING' }, a: FILTRO, campos: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['a'] },
  },
  {
    name: 'crear_pieza',
    description: 'Crea una pieza nueva en un carril. en = segundo de inicio (por defecto el cabezal). campos_json = objeto JSON con los campos que quieras darle (texto, te, z1, etc.). Frames, SFX y música necesitan un archivo que sube el usuario.',
    parameters: { type: 'OBJECT', properties: { carril: { type: 'STRING', enum: CARRILES }, en: { type: 'NUMBER' }, campos_json: { type: 'STRING' } }, required: ['carril'] },
  },
  {
    name: 'ajustar_animacion_biblioteca',
    description:
      'Cambia los parámetros PROPIOS de una animación de la BIBLIOTECA (no los de entrada/salida de la pieza): duracion (s), curva, entre (segundos entre cada letra/palabra), nombre, o restaurar_original. Afecta a todas las piezas que usan esa animación. Sin id = la animación de biblioteca de la pieza seleccionada (o la abierta en pantalla).',
    parameters: {
      type: 'OBJECT',
      properties: {
        lista: { type: 'STRING', enum: ['txtAnim', 'frmAnim', 'trn'] },
        id: { type: 'STRING' },
        duracion: { type: 'NUMBER' },
        curva: { type: 'STRING', enum: LF_CURVES.map((c) => c[0]) },
        entre: { type: 'NUMBER' },
        nombre: { type: 'STRING' },
        restaurar_original: { type: 'BOOLEAN' },
      },
    },
  },
  { name: 'borrar_piezas', description: 'Borra piezas.', parameters: { type: 'OBJECT', properties: { filtro: FILTRO }, required: ['filtro'] } },
  { name: 'duplicar_piezas', description: 'Duplica piezas (la copia va justo después).', parameters: { type: 'OBJECT', properties: { filtro: FILTRO }, required: ['filtro'] } },
  {
    name: 'ajustar_proyecto',
    description: 'Cambia el proyecto: duracion (s), fps, ancho, alto, y carriles encendidos/apagados (apagar/encender: lista de carriles).',
    parameters: { type: 'OBJECT', properties: { duracion: { type: 'NUMBER' }, fps: { type: 'INTEGER' }, ancho: { type: 'INTEGER' }, alto: { type: 'INTEGER' }, apagar: { type: 'ARRAY', items: { type: 'STRING' } }, encender: { type: 'ARRAY', items: { type: 'STRING' } } } },
  },
  { name: 'ir_a', description: 'Mueve el cabezal a un segundo.', parameters: { type: 'OBJECT', properties: { segundo: { type: 'NUMBER' } }, required: ['segundo'] } },
  { name: 'reproducir', description: 'Reproduce o pausa.', parameters: { type: 'OBJECT', properties: { pausa: { type: 'BOOLEAN' } } } },
  { name: 'seleccionar', description: 'Selecciona una pieza y abre sus ajustes. pantalla opcional: cfg, font, place, anim, curve, zbox, lines, lib, split, multi, pcs.', parameters: { type: 'OBJECT', properties: { id: { type: 'STRING' }, pantalla: { type: 'STRING' } }, required: ['id'] } },
  {
    name: 'abrir',
    description:
      'Abre CUALQUIER parte de la app como si el usuario la tocara, sin tener que seleccionar nada antes (se elige sola una pieza que sirva). Sigue desde la pantalla abierta: no vuelve al principio. destino: inicio (tabla de carriles), un carril (txt, frm, zoom, trn, efx, brl, sfx, mus) = su apartado, atras, editor, creador_de_frames, o una pantalla de pieza: cfg, font, place, anim, zbox, curve, lib, lines, txtref, split, multi, pcs, pc. objeto = nombre de un OBJETO SEPARADO de un frame (o «seleccionado»): con destino pc lo selecciona y abre su pantalla; con destino lib abre la biblioteca de ESE objeto. Si ya hay un objeto abierto, destino lib abre la biblioteca de ese objeto. modo (solo split): letras o manual. carril/pieza_id (id de una pieza de la línea de tiempo) opcionales.',
    parameters: { type: 'OBJECT', properties: { destino: { type: 'STRING', enum: DESTINOS }, objeto: { type: 'STRING' }, modo: { type: 'STRING' }, carril: { type: 'STRING', enum: CARRILES }, pieza_id: { type: 'STRING' } }, required: ['destino'] },
  },
  {
    name: 'animar_objetos',
    description: 'Pone una animación de la biblioteca a OBJETOS SEPARADOS de un frame (no al frame entero). objetos = nombres (vacío = el objeto abierto); todos = todos los objetos del frame. animacion = nombre o id de la biblioteca (frmAnim; txtAnim si el objeto es un texto); «ninguna» la quita.',
    parameters: { type: 'OBJECT', properties: { objetos: { type: 'ARRAY', items: { type: 'STRING' } }, todos: { type: 'BOOLEAN' }, animacion: { type: 'STRING' } }, required: ['animacion'] },
  },
  {
    name: 'deslizar',
    description: 'Desliza la pantalla o la lista abierta como con el dedo (para ver más opciones, animaciones, botones…). direccion: abajo o arriba. cuanto: poco, pantalla (por defecto) o final (hasta el final / al principio). lento: true = baja despacio, tramo a tramo, con pausas para mirar, hasta el final (se para si el usuario toca la pantalla o dice «para»). pausa = segundos entre tramos (por defecto 1.6).',
    parameters: { type: 'OBJECT', properties: { direccion: { type: 'STRING', enum: ['abajo', 'arriba'] }, cuanto: { type: 'STRING', enum: ['poco', 'pantalla', 'final'] }, lento: { type: 'BOOLEAN' }, pausa: { type: 'NUMBER' } } },
  },
  { name: 'ver_pantalla', description: 'Devuelve lo que se ve ahora: casillas con su valor y opciones, botones, listas y palabras. Úsala cuando necesites saber qué tocar o escribir.', parameters: { type: 'OBJECT', properties: {} } },
  {
    name: 'tocar',
    description: 'Toca cualquier cosa visible por su texto: botones (↶ deshacer, ↷ rehacer, «Dividir todos», «⬇ Remotion», «← Atrás»…), filas de una lista, palabras, opciones. Tras tocar recibes la pantalla nueva.',
    parameters: { type: 'OBJECT', properties: { texto: { type: 'STRING' } }, required: ['texto'] },
  },
  {
    name: 'escribir_campo',
    description: 'Escribe un valor en una casilla de la pantalla por su nombre (ej. «Máximo», «Mínimo», «Tamaño (px)», un desplegable o una casilla de marcar). grupo opcional si hay dos casillas con el mismo nombre.',
    parameters: { type: 'OBJECT', properties: { campo: { type: 'STRING' }, valor: { type: 'STRING' }, grupo: { type: 'STRING' } }, required: ['campo', 'valor'] },
  },
  {
    name: 'ver_estado',
    description: 'Consulta lo que no venga en el estado: piezas (lista de un carril o de todos), biblioteca (animaciones disponibles), botones (visibles en pantalla) o proyecto. Úsala solo si de verdad te falta.',
    parameters: { type: 'OBJECT', properties: { que: { type: 'STRING', enum: ['piezas', 'biblioteca', 'botones', 'proyecto'] }, carril: { type: 'STRING', enum: CARRILES } }, required: ['que'] },
  },
  { name: 'no_se_puede', description: 'Úsalo cuando la app NO tiene una función para lo pedido o hace falta que el usuario suba un archivo. motivo: frase muy corta en español.', parameters: { type: 'OBJECT', properties: { motivo: { type: 'STRING' } }, required: ['motivo'] } },
]

const INSTR_BASE = `Eres el control por voz de Line-time, un editor de video con línea de tiempo (estilo After Effects) que exporta a Remotion.
Recibes una orden hablada en español y el estado de lo que importa para esa orden (pieza seleccionada, resumen de carriles y, si hace falta, listas). Si te falta algo, pídelo con ver_estado. NO conversas: solo haces lo pedido usando las herramientas.
No existe una lista cerrada de órdenes: todo lo que la app puede hacer, tú puedes hacerlo combinando herramientas. Si una orden lleva varios pasos, hazlos todos.
Si la orden llega como AUDIO, antes de las herramientas escribe una línea: «Oí: <lo que dijo, palabra por palabra>». Si llega como texto, no escribas nada: solo llama las herramientas.
HAZ EXACTAMENTE LO QUE DICE LA ORDEN, paso a paso y en ese orden. Si nombra un objeto, una pantalla, un botón o una animación, usa ESE; no lo cambies por otro parecido (un objeto separado NO es el frame entero). Sigue desde la pantalla que está abierta: no vuelvas al principio si no lo pide.
ACTITUD: sé muy atento y CUMPLE la orden. Interpreta la intención aunque la frase sea informal, incompleta o use otras palabras. Si es ambigua, elige lo más probable según la pieza seleccionada y la pantalla abierta, y hazlo. Nunca respondas solo con texto sin hacer nada.
Puedes hacer TODO lo que el usuario hace con el dedo: abrir cualquier pantalla (sin seleccionar antes), ver_pantalla para ver sus casillas y botones, tocar y escribir_campo. Para cambiar datos de piezas es más rápido cambiar_ajustes / crear_pieza / ajustar_animacion_biblioteca. Si el estado trae guia_de_la_app, síguela: dice dónde está cada cosa y cómo se hace. no_se_puede es SOLO si la guía dice que eso aún no existe o si hace falta que el usuario elija un archivo; antes de rendirte, abre la pantalla que corresponda y mírala con ver_pantalla.
PARTES DE LA APP (cómo llegar):
${INDICE_MAPA}
Filtro de piezas: sin filtro = la seleccionada; {carril, todas:true} = todas las del carril; además desde/hasta (segundos), texto_contiene, indices [1,2,3] (orden dentro de lo filtrado) o ids. "Este/esta/esto/el texto" = la pieza seleccionada. "Todos/todas" = todas las de ese carril (si no dice carril, el de la seleccionada). "El tercero" = indices [3] dentro del carril. Los tiempos están en segundos.
NUNCA cambies el campo text (lo que dice un texto) salvo que el usuario pida cambiar lo que dice; para unir o dividir subtítulos usa la pantalla split.
Palabras: «desliza», «baja/sube la lista o la pantalla», «muéstrame más opciones», «para ver las demás» = deslizar (NO mover piezas). Para piezas: subir = y menos; bajar = y más; derecha = x más; izquierda = x menos; «un poco» ≈ 40 px o 10 %; «más grande» en texto = size, en frame = w o s; transparente = o; negrita = weight 800; delgada = weight 300; borde/contorno = stw y stc; sombra = shadow, sho, shx, shy; caja/fondo del texto = bxon '1', bg, bga; mayúsculas = up '1'; cursiva = it '1'; que dure más = te; que empiece antes/después = ts y te juntos.
Piezas: el JSON trae piezas_por_carril: {carril: {comun: campos iguales en todas, lista: [{n, id, ts, te, text, y lo que difiere}]}}. El valor real de un campo de una pieza es el de su lista o, si no está, el de comun.
Ejemplos:
- «súbelo un poco» → cambiar_ajustes {y:{restar:40}} (sin filtro = la seleccionada).
- «todos los subtítulos amarillos con borde negro» → cambiar_ajustes filtro {carril:'txt', todas:true}, cambios {color:'#ffd400', stw:3, stc:'#000000'}.
- «aplica esto a todos» → copiar_ajustes a {carril:<carril de la seleccionada>, todas:true}.
- «que la animación vaya más lenta» (la pieza tiene anim) → ajustar_animacion_biblioteca {duracion: actual×1.3}.
- «ponle la animación de letras que suben» → cambiar_ajustes {anim:<id de la biblioteca cuyo nombre encaja>}.
- «un zoom de 1.3 en el segundo 5» → crear_pieza carril zoom, en 5, campos {z1:1.3}.
- «del segundo 10 al 20 en mayúsculas» → cambiar_ajustes filtro {carril:'txt', desde:10, hasta:20}, {up:'1'}.
- «deshaz eso» → tocar «↶».
- «llévame al apartado de texto» / «abre las transiciones» → abrir {destino:'txt'} (o el carril que diga). «vuelve atrás» (en una pantalla) → abrir {destino:'atras'}.
- «divide los subtítulos en máximo 10 letras y mínimo 6» → abrir {destino:'split', modo:'letras'}, escribir_campo Máximo 10, escribir_campo Mínimo 6, tocar «Dividir todos».
- «abre la biblioteca de animaciones» → abrir {destino:'lib'} (si hay objeto_abierto, abre la de ese objeto).
- «selecciona el objeto Start» → abrir {destino:'pc', objeto:'Start'}. «abre la biblioteca del objeto Start» / «abre la biblioteca en el objeto seleccionado» → abrir {destino:'lib', objeto:'Start' o 'seleccionado'}.
- «ponle la animación Rebote a Start» → animar_objetos {objetos:['Start'], animacion:'Rebote'}. «a todos los objetos» → animar_objetos {todos:true, …}. Si solo dice «ponle esta» estando en la biblioteca abierta → tocar el nombre de la animación.
- «desliza lentamente para ver las demás opciones» → deslizar {direccion:'abajo', lento:true}. «baja un poco la lista» → deslizar {direccion:'abajo', cuanto:'poco'}. «vuelve arriba» (en una lista) → deslizar {direccion:'arriba', cuanto:'final'}.
Al terminar NO escribas nada más.`
const INSTR_ANIM = `MUY IMPORTANTE — hay DOS tipos de animación y no se deben confundir:
1) ANIMACIÓN DE LA BIBLIOTECA: la pieza tiene el campo anim (texto/frame) o style (transición) con el id de una entrada de la biblioteca. Sus parámetros (duración, curva, tiempo entre letras/palabras) viven DENTRO de la biblioteca y se cambian SOLO con ajustar_animacion_biblioteca. Si el usuario dice «la animación de la biblioteca», «esta animación», «la animación que puse», o la pieza tiene anim/style y pide cambiar duración/curva/velocidad de su animación, usa ajustar_animacion_biblioteca (mira animacion_de_biblioteca_de_la_seleccionada). Para poner otra animación de la biblioteca: cambiar_ajustes con anim (o style) = id.
2) MOVIMIENTO BASE (entrada/salida de la pieza): ai, ad, ao, od, ez, ds. Úsalos solo si la pieza NO usa animación de biblioteca o si el usuario dice «entrada», «salida» o «movimiento base».
Curvas de la biblioteca (curva): spr = rebote suave (resorte), expo = frenado largo, quint = frenado fuerte, out = suave al final, inout = suave en ambos, in = suave al inicio, linear = lineal, spring = rebote, c1 = suave en ambos fuerte, c2 = arranque suave y frenado largo, c3 = entra y sale lento, c4 = disparo rápido, c5 = acelera fuerte, c6 = arranque suave y frenado fuerte, s1 = resorte suave, s2 = resorte con rebote.
«Más rápida» = menos duración; «más lenta» = más duración. Si no dice cuánto, cambia un 30 %.`
const INSTR_CARRILES = `CARRILES: txt (textos/subtítulos), frm (frames PNG), brl (B-roll: imágenes y videos encima del video), zoom (zooms y cortes de plano), trn (transiciones), efx (efectos), vid (el video), sfx (sonidos), mus (música).
CAMPOS de toda pieza: id, lane, ts (empieza), te (termina).`
const INSTR_CAMPOS: Record<string, string> = {
  txt: `TEXTO (txt): text, font (Helvetica Neue, Inter Tight, Archivo, Hanken Grotesk, Schibsted Grotesk, Instrument Sans, Space Grotesk, Bricolage Grotesque, DM Sans, Poppins, Montserrat, Inter, Anton, Bebas Neue, Playfair Display, Space Mono), weight (300..900), size (px), color (#hex), ls (espaciado entre letras), lh (interlineado), align (left/center/right), x, y (px desde el centro; derecha y abajo positivos; el cuadro mide ancho×alto), s (escala), o (opacidad 0..1), ai/ao (entrada/salida: none, fade, up, down, left, right, pop, zoom, type, words), ad/od (duración de entrada/salida en s), ds (distancia del movimiento en px), ez (curva: out, in, inout, linear, spring, c1..c6, s1, s2, bez), bz ([x1,y1,x2,y2] si ez=bez), anim (id de animación de la biblioteca txtAnim, '' = ninguna).
  Estilo del texto: fill (solid/grad), g2 (2.º color del degradado), ga (ángulo), tex (none/grano/brillo), stw (grosor contorno), stc (color contorno), shadow (brillo/desenfoque de sombra px), shadowColor, shx, shy (desplazamiento sombra), sho (opacidad sombra), bxon ('1' caja de fondo, '0' sin), bg (color caja), bga (opacidad caja), bgp (margen caja em), bgr (esquinas px), it ('1' cursiva), up ('1' mayúsculas), ln (líneas: [{n,x,y,size,weight,color}]), sub (1 si es subtítulo).`,
  frm: `FRAME (frm): a (archivo), w (ancho px), x, y, s, o, ai, ao, ad, od, ds, ez, anim (biblioteca frmAnim), pcs (piezas separadas del frame), pm.`,
  zoom: `ZOOM (zoom): zt ('cut' = corte de plano, si no zoom animado), z0 (escala inicial ≥1), z1 (escala final ≥1), fx, fy (foco -50..50 %: −50 izquierda/arriba, 50 derecha/abajo), fx2, fy2 (PANEO: foco final; si los pones, la cámara se MUEVE de fx,fy a fx2,fy2 mientras dura la pieza. «Mueve el zoom / la cámara de izquierda a derecha» = fx −50 → fx2 50; «de arriba abajo» = fy −50 → fy2 50. Para SOLO mover sin acercar, deja z0 = z1 (con ×1 se usa ×1,15 solo, para que haya lugar). Para quitar el movimiento, fx2 y fy2 = null), ez, hold (true se mantiene al terminar).`,
  trn: `TRANSICIÓN (trn): style (id de la biblioteca trn) o type (dip, flash, fadeIn, fadeOut, wipe), color, dir (l, r, u, d).`,
  efx: `EFECTOS (efx): fx (id de la biblioteca efx), nm, ly (capas), fi, fo (aparece/se va en s); efectos simples: type (blur, vig, color, bw, sepia, grain, mblur, grad, bars), amt, sz, br, ct, sat, hue, tmp.`,
  brl: `B-ROLL (brl): imagen o video ENCIMA del video principal. a (archivo), s (escala: 1 = entera dentro del cuadro, es lo MÍNIMO; más = más grande; para llenar el cuadro mira el botón «Llenar el cuadro»), x, y (px desde el centro; la app no deja bordes vacíos de más), vol (volumen 0..1, solo si es video), from (segundo del video donde empieza). No tiene animaciones.`,
  sfx: `SFX/MÚSICA: a (archivo), vol (0..1+), fi, fo (fundidos s), from (segundo del archivo donde empieza).`,
  mus: `SFX/MÚSICA: a (archivo), vol (0..1+), fi, fo (fundidos s), from (segundo del archivo donde empieza).`,
}
/** Instrucciones para esta orden: lo fijo + solo los campos de los carriles que importan. */
export function instrucciones(n: Necesita = ultimaNecesidad): string {
  const docs = [...new Set(n.docs.map((k) => INSTR_CAMPOS[k]).filter(Boolean))]
  return [INSTR_BASE, n.lib ? INSTR_ANIM : '', INSTR_CARRILES, ...docs].filter(Boolean).join('\n\n')
}
/** Todas las instrucciones (para medir o depurar). */
export const INSTRUCCIONES = instrucciones({ carriles: [], docs: Object.keys(INSTR_CAMPOS), lib: true, botones: true, proyecto: true })

/* ---------- ejecutar lo que pide Gemini ---------- */
export async function ejecutar(nombre: string, args: any): Promise<string> {
  const st = useEditor.getState()
  const P = st.P
  try {
    switch (nombre) {
      case 'cambiar_ajustes': {
        const cambios = JSON.parse(args.cambios_json || '{}')
        const L = elegir(P, args.filtro)
        if (!L.length) return 'No encontré piezas con ese filtro.'
        for (const c of L) {
          const malos = Object.keys(cambios).filter((k) => !(CAMPOS[c.lane] || []).includes(k))
          if (malos.length) return `Error: el carril ${c.lane} no tiene los campos ${malos.join(', ')}. Campos válidos: ${(CAMPOS[c.lane] || []).join(', ')}. Si querías cambiar la animación de la biblioteca usa ajustar_animacion_biblioteca.`
        }
        await mostrar(L.find((c) => c.id === st.selId) || L[0]!, Object.keys(cambios))
        const tiempos = 'ts' in cambios || 'te' in cambios
        await animarCambios(
          L.map((c) => ({
            id: c.id,
            cambios: Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, valorNuevo(c[k], v)])),
          })),
        )
        if (tiempos) useEditor.getState().cambiar((p) => void p.clips.forEach((c) => (c.te <= c.ts + 0.05 ? (c.te = +(c.ts + 0.1).toFixed(2)) : 0, c.te > p.dur ? (p.dur = Math.ceil(c.te)) : 0)))
        const qué = Object.entries(cambios).map(([k, v]) => `${k} → ${typeof v === 'object' ? JSON.stringify(v).replace(/[{}"]/g, '') : v}`).join(', ')
        const quién = L.length > 1 ? `${L.length} piezas de ${NOMBRE_CARRIL[L[0]!.lane]}` : L[0]!.lane === 'txt' ? `«${String(L[0]!.text || '').slice(0, 25)}»` : `la pieza de ${NOMBRE_CARRIL[L[0]!.lane]} del segundo ${L[0]!.ts}`
        return `Cambié ${qué} en ${quién}.`
      }
      case 'copiar_ajustes': {
        const src = P.clips.find((c) => c.id === (args.desde_id || st.selId))
        if (!src) return 'No sé de qué pieza copiar.'
        const L = elegir(P, args.a).filter((c) => c.id !== src.id && c.lane === src.lane)
        if (!L.length) return 'No hay piezas a las que copiar.'
        const fuera = ['id', 'lane', 'ts', 'te', 'text', 'a', 'pcs', 'wt', 'sub', 'ln', 'nm']
        const campos: string[] = args.campos?.length ? args.campos : Object.keys(src).filter((k) => !fuera.includes(k))
        await mostrar(src, campos)
        await animarCambios(L.map((c) => ({ id: c.id, cambios: Object.fromEntries(campos.map((k) => [k, structuredClone(src[k])])) })))
        return `Apliqué el estilo a ${L.length} piezas.`
      }
      case 'crear_pieza': {
        const lane = args.carril as Lane
        const o = args.campos_json ? JSON.parse(args.campos_json) : {}
        if (['frm', 'brl', 'sfx', 'mus', 'vid'].includes(lane) && !o.a) return 'AVISO:Para eso usted tiene que subir el archivo (apartado ' + (NOMBRE_CARRIL[lane] || lane) + ').'
        const c = st.nuevoClip(lane, o, args.en)
        useEditor.getState().seleccionar(c.id)
        return `Creé ${({ txt: 'un texto', zoom: 'un zoom', trn: 'una transición', efx: 'un efecto' } as Record<string, string>)[lane] || 'una pieza'} en el segundo ${c.ts}.`
      }
      case 'ajustar_animacion_biblioteca': {
        const sel = P.clips.find((c) => c.id === st.selId)
        const top = st.NAV[st.NAV.length - 1]
        const lista = (args.lista || (sel && LISTA_DE[sel.lane])) as 'txtAnim' | 'frmAnim' | 'trn' | undefined
        if (!lista) return 'Error: no sé de qué biblioteca (txtAnim, frmAnim o trn).'
        const id = args.id || (top?.t === 'lib' && top.edit) || (sel ? sel[CAMPO_LIB[sel.lane]!] : '')
        if (!id) return 'Error: la pieza seleccionada no usa ninguna animación de la biblioteca.'
        // valores relativos (los usa la memoria de órdenes): «el doble de lo que tenga»
        const actual = paramsLib((P.lib[lista] || []).find((e: any) => e.id === id))
        if (args.duracion_factor && actual.duracion) args.duracion = +(actual.duracion * args.duracion_factor).toFixed(3)
        if (args.entre_factor && actual.entre) args.entre = +(actual.entre * args.entre_factor).toFixed(3)
        let r = ''
        st.cambiar((p) => void (r = editarEntradaBiblioteca(p, lista, id, { d: args.duracion, st: args.entre, ez: args.curva, nombre: args.nombre, restaurar: args.restaurar_original })))
        if (r !== 'ok') return 'Error: ' + r
        if (sel && LISTA_DE[sel.lane] === lista) {
          useEditor.getState().setNAV([{ t: 'cfg' }, { t: 'lib', edit: id }])
          const T = useEditor.getState().T
          if (T < sel.ts || T >= sel.te) st.irA(sel.ts)
        }
        await espera(120)
        marcarFilas(['ad'])
        const e = useEditor.getState().P.lib[lista].find((x: any) => x.id === id)
        return `Animación «${e?.name}» ajustada.`
      }
      case 'borrar_piezas': {
        const L = elegir(P, args.filtro)
        const ids = new Set(L.map((c) => c.id))
        st.cambiar((p) => void (p.clips = p.clips.filter((c) => !ids.has(c.id))))
        if (st.selId && ids.has(st.selId)) st.seleccionar(null)
        if (!L.length) return args.filtro?.carril ? `AVISO:No hay piezas en ${NOMBRE_CARRIL[args.filtro.carril] || 'ese carril'} para borrar.` : 'AVISO:No hay ninguna pieza seleccionada para borrar. Diga cuál o selecciónela.'
        return `Borré ${L.length} ${L.length === 1 ? 'pieza' : 'piezas'}. Si fue un error, diga «deshaz» o toque ↶.`
      }
      case 'duplicar_piezas': {
        const L = elegir(P, args.filtro)
        st.cambiar((p) => {
          for (const c of L) {
            const n = { ...structuredClone(c), id: uid() }
            const len = c.te - c.ts
            n.ts = +c.te.toFixed(2)
            n.te = +(n.ts + len).toFixed(2)
            if (n.te > p.dur) p.dur = Math.ceil(n.te)
            p.clips.push(n)
          }
        })
        return `Duplicadas ${L.length}.`
      }
      case 'ajustar_proyecto': {
        st.cambiar((p) => {
          if (args.duracion > 0) p.dur = args.duracion
          if (args.fps > 0) p.fps = args.fps
          if (args.ancho > 0) p.w = args.ancho
          if (args.alto > 0) p.h = args.alto
          for (const k of args.apagar || []) p.lanes[k as Lane] = { ...p.lanes[k as Lane], off: true }
          for (const k of args.encender || []) p.lanes[k as Lane] = { ...p.lanes[k as Lane], off: false }
        })
        return 'Proyecto ajustado.'
      }
      case 'ir_a':
        st.pause()
        st.irA(clamp(+args.segundo || 0, 0, P.dur), true)
        return 'Cabezal en ' + args.segundo
      case 'reproducir':
        if (args.pausa) st.pause()
        else st.play()
        return 'ok'
      case 'seleccionar': {
        const c = P.clips.find((x) => x.id === args.id)
        if (!c) return 'No existe esa pieza.'
        if (args.pantalla && !(args.pantalla in TITLES)) return `Error: «${args.pantalla}» no es una pantalla de pieza (válidas: ${Object.keys(TITLES).join(', ')}). Para ir a un apartado o carril usa ir_a_seccion.`
        st.seleccionar(c.id, args.pantalla && args.pantalla !== 'cfg' ? [{ t: 'cfg' }, { t: args.pantalla }] : [{ t: 'cfg' }])
        return 'Seleccionada.'
      }
      case 'abrir':
        return await abrir(String(args.destino || ''), args)
      case 'deslizar':
        return await deslizar(args)
      case 'animar_objetos': {
        let objs = (args.todos ? null : ((args.objetos || []) as string[]).map((n) => ({ n, x: buscarObjeto(n) }))) as { n: string; x: ReturnType<typeof buscarObjeto> }[] | null
        if (objs && !objs.length) objs = [{ n: 'el abierto', x: objetoAbierto() }]
        if (!objs) {
          const base = objetoAbierto()?.c || P.clips.find((c) => c.id === st.selId && c.pcs?.length) || P.clips.find((c) => c.lane === 'frm' && c.pcs?.length)
          if (!base) return 'Error: no hay objetos separados. Objetos: ' + nombresDeObjetos()
          objs = (base.pcs || []).map((p: any, i: number) => ({ n: p.nm, x: { c: base, p, i } }))
        }
        const malos = objs.filter((o) => !o.x).map((o) => o.n)
        if (malos.length) return `Error: no encontré ${malos.map((m) => '«' + m + '»').join(', ')}. Objetos separados: ${nombresDeObjetos()}.`
        const quitar = /^(ninguna|ninguno|nada|quitar|sin)$/i.test(String(args.animacion || '').trim())
        const hechos: string[] = []
        st.cambiar((p) => {
          for (const o of objs!) {
            const lista = o.x!.p.tp === 'texto' ? 'txtAnim' : 'frmAnim'
            const L = (p.lib[lista] || []) as any[]
            const q = String(args.animacion || '').toLowerCase().trim()
            const e = quitar ? null : L.find((x) => x.id === args.animacion) || L.find((x) => String(x.name).toLowerCase() === q) || L.find((x) => String(x.name).toLowerCase().includes(q)) || L.find((x) => q.includes(String(x.name).toLowerCase()))
            if (!quitar && !e) continue
            const cc = p.clips.find((c) => c.id === o.x!.c.id)
            const pc = cc?.pcs?.find((x: any) => x.id === o.x!.p.id)
            if (!pc) continue
            pc.anim = e ? e.id : ''
            hechos.push(`«${pc.nm}» → ${e ? e.name : '(ninguna)'}`)
          }
        })
        if (!hechos.length) return `Error: no encontré la animación «${args.animacion}» en la biblioteca. Pide la lista con ver_estado {que:'biblioteca', carril:'frm'}.`
        // se deja abierta la biblioteca del (último) objeto para que el usuario vea cuál quedó marcada
        const ult = objs[objs.length - 1]!.x!
        await abrir('lib', { objeto: ult.p.id })
        return 'Animación puesta: ' + hechos.join(' · ') + '.'
      }
      case 'ir_a_seccion': // nombre antiguo (órdenes aprendidas)
        return await abrir(args.seccion === 'biblioteca' ? 'lib' : String(args.seccion || ''))
      case 'ver_pantalla':
        return JSON.stringify(describirPantalla())
      case 'tocar':
        return await tocar(String(args.texto || ''))
      case 'escribir_campo':
        return await escribirCampo(String(args.campo || ''), args.valor, args.grupo)
      case 'pulsar_boton':
        return await pulsar(String(args.texto || ''))
      case 'ver_estado':
        return verEstado(String(args.que || ''), args.carril)
      case 'no_se_puede':
        return 'AVISO:' + (args.motivo || 'No existe una función para eso todavía.')
      default:
        return 'Herramienta desconocida.'
    }
  } catch (e) {
    return 'Error: ' + (e instanceof Error ? e.message : String(e))
  }
}
