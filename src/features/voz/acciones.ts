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

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const CARRILES = LANES.map((l) => l.k)
const COMUNES = ['ts', 'te']
const MOV = ['x', 'y', 's', 'o', 'ai', 'ad', 'ao', 'od', 'ez', 'bz', 'ds', 'anim']
export const CAMPOS: Record<string, string[]> = {
  txt: [...COMUNES, ...MOV, 'text', 'font', 'weight', 'size', 'color', 'ls', 'lh', 'shadow', 'shadowColor', 'align', 'ln', 'sub', ...TXSK],
  frm: [...COMUNES, ...MOV, 'a', 'w', 'pm', 'pcs'],
  zoom: [...COMUNES, 'zt', 'z0', 'z1', 'fx', 'fy', 'ez', 'bz', 'hold'],
  trn: [...COMUNES, 'style', 'type', 'color', 'dir'],
  efx: [...COMUNES, 'fx', 'nm', 'ly', 'fi', 'fo', 'type', 'amt', 'sz', 'br', 'ct', 'sat', 'hue', 'tmp'],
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
  if (c.lane === 'zoom' && ['z0', 'z1', 'fx', 'fy'].includes(k)) return 'zbox'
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
  const nombres: Record<string, string[]> = { x: ['X'], y: ['Y'], s: ['Escala'], o: ['Opacidad'], size: ['Tamaño'], ls: ['Espaciado'], color: ['Color'], weight: ['Grueso'], font: ['Letra'], w: ['Ancho'], z0: ['Escala inicial'], z1: ['Escala'], fx: ['Horizontal'], fy: ['Vertical'], ai: ['Entrada'], ao: ['Salida'], ad: ['Dura'], od: ['Dura'], ds: ['Distancia'] }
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

/* ---------- el estado que ve la IA ---------- */
/** ligero = sin biblioteca ni datos del proyecto (para las respuestas intermedias: ahorra mucho). */
export function estadoParaIA(ligero = false): string {
  const st = useEditor.getState()
  const P = st.P
  const pantalla = st.NAV.map((n) => TITLES[n.t] || n.t).join(' › ') || 'tabla de carriles'
  // compacto: por carril, el estilo que comparten todas va una vez; cada pieza solo lleva lo suyo
  const todas = elegir(P, { todas: true })
  const limpia = (c: Clip) => {
    const o: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(c)) {
      if (k === 'wt' || k === 'tfx' || k === 'ofx' || k === 'lane' || v === undefined) continue
      o[k] = k === 'pcs' && Array.isArray(v) ? (v as any[]).map((p) => ({ id: p.id, nm: p.nm, tp: p.tp, dl: p.dl, anim: p.anim, ai: p.ai, ad: p.ad })) : v
    }
    return o
  }
  const piezas: Record<string, { comun: Record<string, unknown>; lista: Record<string, unknown>[] }> = {}
  for (const lane of CARRILES) {
    const L = todas.filter((c) => c.lane === lane).map(limpia)
    if (!L.length) continue
    const comun: Record<string, unknown> = {}
    if (L.length > 1)
      for (const [k, v] of Object.entries(L[0]!)) {
        if (['id', 'ts', 'te', 'text'].includes(k)) continue
        const j = JSON.stringify(v)
        if (L.every((o) => JSON.stringify(o[k]) === j)) comun[k] = v
      }
    piezas[lane] = {
      comun,
      lista: L.map((o, i) => {
        const r: Record<string, unknown> = { n: i + 1 }
        for (const [k, v] of Object.entries(o)) if (!(k in comun)) r[k] = v
        return r
      }),
    }
  }
  // biblioteca: solo id → nombre (los detalles de la animación en uso van aparte). Antes ocupaba la mitad del mensaje.
  const lib: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(P.lib).map(([k, l]) => [k, Object.fromEntries((l as any[]).map((e) => [e.id, e.name]))]))
  const sel = P.clips.find((c) => c.id === st.selId)
  const lsel = sel && LISTA_DE[sel.lane]
  const enUso = sel && lsel ? (P.lib[lsel] || []).find((e: any) => e.id === sel[CAMPO_LIB[sel.lane]!]) : undefined
  const top = st.NAV[st.NAV.length - 1]
  const abierta = top?.t === 'lib' && top.edit && lsel ? (P.lib[lsel] || []).find((e: any) => e.id === top.edit) : undefined
  if (ligero)
    return JSON.stringify({
      cabezal_segundos: +st.T.toFixed(2),
      pieza_seleccionada: st.selId,
      animacion_de_biblioteca_abierta_en_pantalla: abierta ? { lista: lsel, ...paramsLib(abierta) } : null,
      pantalla_abierta: pantalla,
      piezas_por_carril: piezas,
      botones_visibles: botonesVisibles(),
    })
  return JSON.stringify({
    proyecto: { ancho: P.w, alto: P.h, fps: P.fps, duracion: P.dur, video: P.video.name || null, carriles_apagados: Object.entries(P.lanes).filter(([, v]) => v?.off).map(([k]) => k) },
    cabezal_segundos: +st.T.toFixed(2),
    pieza_seleccionada: st.selId,
    animacion_de_biblioteca_de_la_seleccionada: enUso ? { lista: lsel, ...paramsLib(enUso) } : null,
    animacion_de_biblioteca_abierta_en_pantalla: abierta ? { lista: lsel, ...paramsLib(abierta) } : null,
    pantalla_abierta: pantalla,
    biblioteca_id_nombre: lib,
    piezas_por_carril: piezas,
    botones_visibles: botonesVisibles(),
  })
}

/* ---------- herramientas que se le dan a Gemini ---------- */
const FILTRO = {
  type: 'OBJECT',
  description: 'Qué piezas. Sin nada = la pieza seleccionada. todas=true para todas (combinable con carril, desde/hasta en segundos, texto_contiene, o indices 1,2,3… dentro de lo filtrado).',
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
    name: 'pulsar_boton',
    description: 'Pulsa cualquier botón visible de la app por su texto (ver botones_visibles). Úsalo para todo lo que no cubren las otras herramientas: deshacer (↶), rehacer (↷), dividir subtítulos, configurar varios, biblioteca, exportar (⬇ Remotion), cerrar, Atrás, etc. Después de pulsar recibes el estado nuevo con los botones que aparecieron.',
    parameters: { type: 'OBJECT', properties: { texto: { type: 'STRING' } }, required: ['texto'] },
  },
  { name: 'no_se_puede', description: 'Úsalo cuando la app NO tiene una función para lo pedido o hace falta que el usuario suba un archivo. motivo: frase muy corta en español.', parameters: { type: 'OBJECT', properties: { motivo: { type: 'STRING' } }, required: ['motivo'] } },
]

export const INSTRUCCIONES = `Eres el control por voz de Line-time, un editor de video con línea de tiempo (estilo After Effects) que exporta a Remotion.
Recibes una orden hablada en español (audio) y el estado completo del proyecto en JSON. NO conversas: solo haces lo pedido usando las herramientas.
No existe una lista cerrada de órdenes: todo lo que la app puede hacer, tú puedes hacerlo combinando herramientas. Si una orden lleva varios pasos, hazlos todos.
ANTES de llamar herramientas escribe una línea: «Oí: <lo que dijo el usuario, palabra por palabra>». Luego llama las herramientas en esa misma respuesta.
ACTITUD: sé muy atento y CUMPLE la orden. Interpreta la intención aunque la frase sea informal, incompleta o use otras palabras. Si es ambigua, elige lo más probable según la pieza seleccionada y la pantalla abierta, y hazlo. Nunca respondas solo con texto sin hacer nada.
Casi todo se puede: cambiar_ajustes cambia CUALQUIER campo listado abajo, crear_pieza crea, ajustar_animacion_biblioteca edita la biblioteca, y pulsar_boton pulsa cualquier botón visible. no_se_puede es SOLO para lo que ningún campo, herramienta ni botón logra, o si hace falta que el usuario suba un archivo nuevo.
"Este/esta/esto/el texto" = la pieza seleccionada. "Todos/todas" = todas las de ese carril (si no dice carril, el de la seleccionada). "El tercero" = indices [3] dentro del carril. Los tiempos están en segundos.
Palabras: subir = y menos; bajar = y más; derecha = x más; izquierda = x menos; «un poco» ≈ 40 px o 10 %; «más grande» en texto = size, en frame = w o s; transparente = o; negrita = weight 800; delgada = weight 300; borde/contorno = stw y stc; sombra = shadow, sho, shx, shy; caja/fondo del texto = bxon '1', bg, bga; mayúsculas = up '1'; cursiva = it '1'; que dure más = te; que empiece antes/después = ts y te juntos.
Piezas: el JSON trae piezas_por_carril: {carril: {comun: campos iguales en todas, lista: [{n, id, ts, te, text, y lo que difiere}]}}. El valor real de un campo de una pieza es el de su lista o, si no está, el de comun.
Ejemplos:
- «súbelo un poco» → cambiar_ajustes {y:{restar:40}} (sin filtro = la seleccionada).
- «todos los subtítulos amarillos con borde negro» → cambiar_ajustes filtro {carril:'txt', todas:true}, cambios {color:'#ffd400', stw:3, stc:'#000000'}.
- «aplica esto a todos» → copiar_ajustes a {carril:<carril de la seleccionada>, todas:true}.
- «que la animación vaya más lenta» (la pieza tiene anim) → ajustar_animacion_biblioteca {duracion: actual×1.3}.
- «ponle la animación de letras que suben» → cambiar_ajustes {anim:<id de la biblioteca cuyo nombre encaja>}.
- «un zoom de 1.3 en el segundo 5» → crear_pieza carril zoom, en 5, campos {z1:1.3}.
- «del segundo 10 al 20 en mayúsculas» → cambiar_ajustes filtro {carril:'txt', desde:10, hasta:20}, {up:'1'}.
- «deshaz eso» → pulsar_boton «↶».
Al terminar NO escribas nada más (la línea «Oí:» basta).

MUY IMPORTANTE — hay DOS tipos de animación y no se deben confundir:
1) ANIMACIÓN DE LA BIBLIOTECA: la pieza tiene el campo anim (texto/frame) o style (transición) con el id de una entrada de la biblioteca. Sus parámetros (duración, curva, tiempo entre letras/palabras) viven DENTRO de la biblioteca y se cambian SOLO con ajustar_animacion_biblioteca. Si el usuario dice «la animación de la biblioteca», «esta animación», «la animación que puse», o la pieza tiene anim/style y pide cambiar duración/curva/velocidad de su animación, usa ajustar_animacion_biblioteca (mira animacion_de_biblioteca_de_la_seleccionada). Para poner otra animación de la biblioteca: cambiar_ajustes con anim (o style) = id.
2) MOVIMIENTO BASE (entrada/salida de la pieza): ai, ad, ao, od, ez, ds. Úsalos solo si la pieza NO usa animación de biblioteca o si el usuario dice «entrada», «salida» o «movimiento base».
Curvas de la biblioteca (curva): spr = rebote suave (resorte), expo = frenado largo, quint = frenado fuerte, out = suave al final, inout = suave en ambos, in = suave al inicio, linear = lineal, spring = rebote, c1 = suave en ambos fuerte, c2 = arranque suave y frenado largo, c3 = entra y sale lento, c4 = disparo rápido, c5 = acelera fuerte, c6 = arranque suave y frenado fuerte, s1 = resorte suave, s2 = resorte con rebote.
«Más rápida» = menos duración; «más lenta» = más duración. Si no dice cuánto, cambia un 30 %.

CARRILES: txt (textos/subtítulos), frm (frames PNG), zoom (zooms y cortes de plano), trn (transiciones), efx (efectos), vid (el video), sfx (sonidos), mus (música).
CAMPOS de toda pieza: id, lane, ts (empieza), te (termina).
TEXTO (txt): text, font (Helvetica Neue, Inter Tight, Archivo, Hanken Grotesk, Schibsted Grotesk, Instrument Sans, Space Grotesk, Bricolage Grotesque, DM Sans, Poppins, Montserrat, Inter, Anton, Bebas Neue, Playfair Display, Space Mono), weight (300..900), size (px), color (#hex), ls (espaciado entre letras), lh (interlineado), align (left/center/right), x, y (px desde el centro; derecha y abajo positivos; el cuadro mide ancho×alto), s (escala), o (opacidad 0..1), ai/ao (entrada/salida: none, fade, up, down, left, right, pop, zoom, type, words), ad/od (duración de entrada/salida en s), ds (distancia del movimiento en px), ez (curva: out, in, inout, linear, spring, c1..c6, s1, s2, bez), bz ([x1,y1,x2,y2] si ez=bez), anim (id de animación de la biblioteca txtAnim, '' = ninguna).
  Estilo del texto: fill (solid/grad), g2 (2.º color del degradado), ga (ángulo), tex (none/grano/brillo), stw (grosor contorno), stc (color contorno), shadow (brillo/desenfoque de sombra px), shadowColor, shx, shy (desplazamiento sombra), sho (opacidad sombra), bxon ('1' caja de fondo, '0' sin), bg (color caja), bga (opacidad caja), bgp (margen caja em), bgr (esquinas px), it ('1' cursiva), up ('1' mayúsculas), ln (líneas: [{n,x,y,size,weight,color}]), sub (1 si es subtítulo).
FRAME (frm): a (archivo), w (ancho px), x, y, s, o, ai, ao, ad, od, ds, ez, anim (biblioteca frmAnim), pcs (piezas separadas del frame), pm.
ZOOM (zoom): zt ('cut' = corte de plano, si no zoom animado), z0 (escala inicial ≥1), z1 (escala final ≥1), fx, fy (foco -50..50 %), ez, hold (true se mantiene al terminar).
TRANSICIÓN (trn): style (id de la biblioteca trn) o type (dip, flash, fadeIn, fadeOut, wipe), color, dir (l, r, u, d).
EFECTOS (efx): fx (id de la biblioteca efx), nm, ly (capas), fi, fo (aparece/se va en s); efectos simples: type (blur, vig, color, bw, sepia, grain, mblur, grad, bars), amt, sz, br, ct, sat, hue, tmp.
SFX/MÚSICA: a (archivo), vol (0..1+), fi, fo (fundidos s), from (segundo del archivo donde empieza).`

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
        return L.length > 1 ? `Cambié ${L.length} piezas.` : 'Listo.'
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
        if (['frm', 'sfx', 'mus', 'vid'].includes(lane) && !o.a) return 'Para eso el usuario tiene que subir el archivo.'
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
        return `Borradas ${L.length}.`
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
        st.seleccionar(c.id, args.pantalla && args.pantalla !== 'cfg' ? [{ t: 'cfg' }, { t: args.pantalla }] : [{ t: 'cfg' }])
        return 'Seleccionada.'
      }
      case 'pulsar_boton':
        return await pulsar(String(args.texto || ''))
      case 'no_se_puede':
        return 'AVISO:' + (args.motivo || 'No existe una función para eso todavía.')
      default:
        return 'Herramienta desconocida.'
    }
  } catch (e) {
    return 'Error: ' + (e instanceof Error ? e.message : String(e))
  }
}
