// La IA puede ver y tocar la app como el usuario: abrir cualquier pantalla, leer lo que hay en ella,
// tocar cualquier botón y escribir en cualquier casilla. Así no depende de una lista cerrada de acciones.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Clip, Lane } from '../../model/proyecto'
import { LANES } from '../../model/proyecto'
import { useEditor, type Pantalla } from '../../store/editorStore'
import { TITLES } from '../panel/Pantallas'

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w#.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const visible = (el: HTMLElement) => !!el.offsetParent && !el.closest('.vozbox, .vozajustes')
const textoDe = (el: HTMLElement) => (el.innerText || el.getAttribute('title') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()

/* ---------- ver la pantalla ---------- */
/** Lo que el usuario ve ahora en el panel (y en una ventana abierta): grupos, casillas con su valor, botones y listas. */
export function describirPantalla(): Record<string, unknown> {
  const st = useEditor.getState()
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) => visible(m))
  const raiz = modal || document.querySelector<HTMLElement>('aside') || document.body
  const out: Record<string, unknown> = {
    pestaña: st.modo === 'editor' ? 'Editor' : 'Creador de frames',
    pantalla: modal ? 'ventana: ' + textoDe(modal.querySelector('h2, h3, b') || modal).slice(0, 60) : st.NAV.map((n) => TITLES[n.t] || n.t).join(' › ') || 'tabla de carriles',
  }
  const campos: Record<string, unknown>[] = []
  for (const row of raiz.querySelectorAll<HTMLElement>('.row')) {
    if (!visible(row)) continue
    const lab = textoDe(row.querySelector('label') || row).slice(0, 40)
    const grupo = textoDe(row.closest('.grp')?.querySelector('b, .gt, h4') || row).slice(0, 30)
    const sel = row.querySelector('select')
    const inp = row.querySelector<HTMLInputElement>('input:not([type=range]), textarea')
    if (sel) campos.push({ campo: lab, grupo, valor: sel.selectedOptions[0]?.text, opciones: [...sel.options].map((o) => o.text).slice(0, 25) })
    else if (inp) campos.push({ campo: lab, grupo, valor: inp.type === 'checkbox' ? inp.checked : inp.value, tipo: inp.type })
  }
  const botones: string[] = []
  for (const el of raiz.querySelectorAll<HTMLElement>('button, .gorow, .cathd, .libitem, .cv, .efxcard, label.fbtn, label.chk')) {
    if (!visible(el) || el.closest('.row') || el.closest('.it')) continue
    const t = textoDe(el).slice(0, 50)
    if (t && !botones.includes(t)) botones.push(t + (el.matches('.primary') ? ' (marcado)' : ''))
  }
  const lista = [...raiz.querySelectorAll<HTMLElement>('.it')].filter(visible).map((el) => textoDe(el).slice(0, 60))
  const palabras = [...raiz.querySelectorAll<HTMLElement>('.wd')].filter(visible).map((el) => textoDe(el))
  if (campos.length) out.casillas = campos
  if (botones.length) out.botones = botones.slice(0, 60)
  if (lista.length) out.lista = lista.slice(0, 40)
  if (palabras.length) out.palabras_para_cortar = palabras
  out.arriba = ['Editor', 'Creador de frames', '↶', '↷', '▶', '⬇ Exportar']
  return out
}

/* ---------- tocar ---------- */
const TOCABLES = 'button, .gorow, .cathd, .libitem, .cv, .efxcard, .it, .wd, label.chk, label.fbtn, [role=button]'
export async function tocar(texto: string): Promise<string> {
  const q = norm(texto).replace(/ \(marcado\)$/, '')
  if (!q) return 'Error: falta el texto del botón.'
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) => visible(m))
  const zona = modal || document.querySelector<HTMLElement>('.ltapp') || document.body
  const els = [...zona.querySelectorAll<HTMLElement>(TOCABLES)].filter(visible)
  const t = (e: HTMLElement) => norm(textoDe(e))
  const el = els.find((e) => t(e) === q) || els.find((e) => t(e).startsWith(q)) || els.find((e) => t(e).includes(q)) || els.find((e) => q.includes(t(e)) && t(e).length > 3)
  if (!el) return `No encontré «${texto}» en la pantalla. Mira la pantalla con ver_pantalla y usa el texto exacto de un botón.`
  if (el.querySelector('input[type=file]') || el.matches('label.fbtn')) return `AVISO:«${textoDe(el)}» sube un archivo: ese paso lo tiene que hacer usted (yo no puedo elegir archivos de su iPad).`
  if ((el as HTMLButtonElement).disabled) return `No toqué «${textoDe(el)}»: ese botón está desactivado ahora mismo.`
  const antes = resumenPiezas()
  const aviso0 = useEditor.getState().aviso
  el.scrollIntoView({ block: 'nearest' })
  el.classList.add('voztoque')
  setTimeout(() => el.classList.remove('voztoque'), 500)
  const informes0 = new Map([...document.querySelectorAll<HTMLElement>('[data-informe]')].map((e) => [e, e.textContent || '']))
  el.click()
  await espera(180)
  // trabajos largos (por ejemplo separar objetos con IA): se espera a que la app termine, máximo 45 s
  for (let i = 0; i < 450 && document.querySelector('[data-ocupado]'); i++) await espera(100)
  const informe = [...document.querySelectorAll<HTMLElement>('[data-informe]')]
    .filter((e) => visible(e) && (e.textContent || '').trim() && e.textContent !== informes0.get(e))
    .map((e) => (e.textContent || '').trim())
    .join(' ')
  const cambio = diferencia(antes, resumenPiezas())
  const aviso = useEditor.getState().aviso
  return (
    `Toqué «${textoDe(el).slice(0, 50)}».` +
    (aviso && aviso !== aviso0 ? ` La app dijo: «${aviso}».` : '') +
    (informe ? ` La app dijo: «${informe.slice(0, 300)}».` : '') +
    (cambio ? ' ' + cambio : '')
  )
}

/* ---------- escribir en una casilla ---------- */
export async function escribirCampo(campo: string, valor: unknown, grupo?: string): Promise<string> {
  const q = norm(campo)
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) => visible(m))
  const raiz = modal || document.querySelector<HTMLElement>('aside') || document.body
  const filas = [...raiz.querySelectorAll<HTMLElement>('.row')].filter(visible).filter((r) => !grupo || norm(textoDe(r.closest('.grp')?.querySelector('b, .gt, h4') || r)).includes(norm(grupo)))
  const lab = (r: HTMLElement) => norm(textoDe(r.querySelector('label') || r))
  const fila = filas.find((r) => lab(r) === q) || filas.find((r) => lab(r).startsWith(q)) || filas.find((r) => lab(r).includes(q))
  if (!fila) return `No encontré la casilla «${campo}» en esta pantalla. Casillas que hay: ${filas.map((r) => textoDe(r.querySelector('label') || r)).join(', ') || 'ninguna'}.`
  const nombre = textoDe(fila.querySelector('label') || fila)
  const sel = fila.querySelector('select')
  fila.classList.add('voztoque')
  setTimeout(() => fila.classList.remove('voztoque'), 600)
  if (sel) {
    const v = norm(String(valor))
    const op = [...sel.options].find((o) => norm(o.value) === v || norm(o.text) === v) || [...sel.options].find((o) => norm(o.text).includes(v) || v.includes(norm(o.text)))
    if (!op) return `«${valor}» no es una opción de «${nombre}». Opciones: ${[...sel.options].map((o) => o.text).join(', ')}.`
    const antes = sel.selectedOptions[0]?.text
    sel.value = op.value
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    await espera(120)
    return `«${nombre}»: ${antes} → ${op.text}.`
  }
  const inp = fila.querySelector<HTMLInputElement>('input:not([type=range]), textarea')
  if (!inp) return `La casilla «${nombre}» no se puede escribir.`
  if (inp.type === 'checkbox') {
    const quiero = valor === true || /^(1|si|sí|true|on|activ)/i.test(String(valor))
    if (inp.checked !== quiero) inp.click()
    await espera(120)
    return `«${nombre}»: ${quiero ? 'activado' : 'desactivado'}.`
  }
  const antes = inp.value
  const proto = inp instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(inp, String(valor))
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  inp.dispatchEvent(new Event('change', { bubbles: true }))
  inp.dispatchEvent(new Event('blur', { bubbles: true }))
  await espera(120)
  const queda = (fila.querySelector<HTMLInputElement>('input:not([type=range]), textarea') || inp).value
  return `«${nombre}»: ${antes} → ${queda}` + (String(queda) !== String(valor) ? ` (pedí ${valor}; la app lo dejó en ${queda} porque está fuera de su rango)` : '') + '.'
}

/* ---------- abrir cualquier pantalla (sin tener que seleccionar antes) ---------- */
export const DESTINOS = ['inicio', 'txt', 'frm', 'zoom', 'trn', 'efx', 'brl', 'sfx', 'mus', 'atras', 'editor', 'creador_de_frames', ...Object.keys(TITLES)]
/** Qué carril necesita cada pantalla de pieza. */
const CARRIL_DE_PANTALLA: Record<string, Lane[]> = {
  font: ['txt', 'frm'],
  lines: ['txt'],
  txtref: ['txt'],
  split: ['txt'],
  multi: ['txt'],
  zbox: ['zoom'],
  pcs: ['frm'],
  pc: ['frm'],
  lib: ['txt', 'frm', 'trn'],
  anim: ['txt', 'frm'],
  curve: ['txt', 'frm', 'zoom'],
  place: ['txt', 'frm'],
}
const NOMBRE_CARRIL: Record<string, string> = Object.fromEntries(LANES.map((l) => [l.k, l.n]))
/** La pieza con la que abrir una pantalla: la seleccionada si sirve; si no, la que está bajo el cabezal; si no, la primera. */
function piezaPara(lanes: Lane[] | undefined, carril?: string): Clip | undefined {
  const st = useEditor.getState()
  const ok = (c: Clip) => (!carril || c.lane === carril) && (!lanes || lanes.includes(c.lane))
  const sel = st.P.clips.find((c) => c.id === st.selId)
  if (sel && ok(sel)) return sel
  const L = st.P.clips.filter(ok).sort((a, b) => a.ts - b.ts)
  return L.find((c) => st.T >= c.ts && st.T < c.te) || L[0]
}
/* ---------- objetos separados de un frame ---------- */
type Objeto = { c: Clip; p: any; i: number }
const PRONOMBRE = /^(el |la )?(objeto |pieza |elemento )?(seleccionad[oa]|elegid[oa]|abiert[oa]|este|esta|actual|que tengo|que esta abierto)$/
/** El objeto separado que está abierto ahora en el panel (pantalla «Pieza» o su biblioteca), si hay uno. */
export function objetoAbierto(): Objeto | null {
  const st = useEditor.getState()
  const c = st.P.clips.find((x) => x.id === st.selId)
  const n = [...st.NAV].reverse().find((x) => x.pid)
  if (!c || !n) return null
  const i = (c.pcs || []).findIndex((p: any) => p.id === n.pid)
  return i < 0 ? null : { c, p: c.pcs![i], i }
}
/** Lista de objetos separados (para avisar a la IA de cómo se llaman). */
export function nombresDeObjetos(): string {
  const st = useEditor.getState()
  const fr = st.P.clips.filter((c) => c.lane === 'frm' && c.pcs?.length)
  return fr.map((c) => (fr.length > 1 ? `frame del segundo ${c.ts}: ` : '') + (c.pcs || []).map((p: any) => p.nm).join(', ')).join(' · ') || 'ninguno (primero hay que separar objetos de un frame)'
}
/** Busca un objeto separado por su nombre (o «el 2», «el segundo objeto», «el seleccionado»). Primero en el frame seleccionado. */
export function buscarObjeto(nombre: string): Objeto | null {
  const st = useEditor.getState()
  const q = norm(String(nombre || '')).replace(/^(el|la) /, '')
  if (!q) return null
  if (PRONOMBRE.test(q)) return objetoAbierto()
  const frames = st.P.clips.filter((c) => c.lane === 'frm' && c.pcs?.length).sort((a, b) => (a.id === st.selId ? -1 : b.id === st.selId ? 1 : a.ts - b.ts))
  const todos: Objeto[] = frames.flatMap((c) => (c.pcs || []).map((p: any, i: number) => ({ c, p, i })))
  const ORD: Record<string, number> = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, ultimo: -1, ultima: -1 }
  const mo = q.match(/^(?:objeto |pieza |elemento )?(\d+|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|ultim[oa])(?: objeto| pieza| elemento)?$/)
  if (mo && frames[0]) {
    const L = frames[0].pcs || []
    let k = /\d/.test(mo[1]!) ? +mo[1]! : ORD[mo[1]!]!
    if (k === -1) k = L.length
    return L[k - 1] ? { c: frames[0], p: L[k - 1], i: k - 1 } : null
  }
  const nm = (x: Objeto) => norm(String(x.p.nm || ''))
  const sinTipo = q.replace(/^(objeto|pieza|elemento|boton|texto|icono|flecha|linea|casilla|imagen) /, '')
  return (
    todos.find((x) => x.p.id === nombre) ||
    todos.find((x) => nm(x) === q || nm(x) === sinTipo) ||
    todos.find((x) => nm(x).startsWith(sinTipo)) ||
    todos.find((x) => nm(x).includes(sinTipo)) ||
    todos.find((x) => sinTipo.includes(nm(x)) && nm(x).length > 2) ||
    null
  )
}
/** Abre la pantalla de un objeto separado (y, si se pide, su biblioteca), como si el usuario lo tocara en la lista. */
function abrirObjeto(x: Objeto, conBiblioteca: boolean): string {
  const st = useEditor.getState()
  st.pause()
  const nav: Pantalla[] = [{ t: 'cfg' }, { t: 'pcs' }, { t: 'pc', pid: x.p.id } as Pantalla]
  if (conBiblioteca) nav.push({ t: 'lib', pid: x.p.id } as Pantalla)
  st.seleccionar(x.c.id, nav)
  // que se vea el objeto en la vista previa
  const T = x.c.ts + (x.p.dl || 0) + 0.3
  if (st.T < x.c.ts + (x.p.dl || 0) || st.T >= x.c.te) st.irA(Math.min(T, x.c.te - 0.05))
  return conBiblioteca ? `Abrí la biblioteca de animaciones del objeto «${x.p.nm}» (lo que toque ahí se le pone solo a ese objeto).` : `Seleccioné el objeto «${x.p.nm}» y abrí su pantalla.`
}

export async function abrir(destino: string, o: { carril?: string; pieza_id?: string; modo?: string; objeto?: string } = {}): Promise<string> {
  const st = useEditor.getState()
  if (!DESTINOS.includes(destino)) return `Error: «${destino}» no existe. Destinos: ${DESTINOS.join(', ')}.`
  // objetos separados de un frame: por su nombre, o el que ya está abierto
  if (o.objeto && ['pc', 'lib', 'pcs'].includes(destino)) {
    const x = buscarObjeto(o.objeto)
    if (!x) return `No encontré el objeto «${o.objeto}». Objetos separados: ${nombresDeObjetos()}.`
    if (destino === 'pcs') {
      st.seleccionar(x.c.id, [{ t: 'cfg' }, { t: 'pcs' }])
      return 'Abrí «Piezas del frame».'
    }
    if (st.modo !== 'editor') st.setModo('editor')
    return abrirObjeto(x, destino === 'lib')
  }
  const abierto = objetoAbierto()
  if (abierto && (destino === 'lib' || destino === 'pc')) {
    if (st.modo !== 'editor') st.setModo('editor')
    return abrirObjeto(abierto, destino === 'lib')
  }
  if (destino === 'pc') return `AVISO:Falta decir qué objeto. Objetos separados: ${nombresDeObjetos()}. Usa abrir {destino:'pc', objeto:'<nombre>'}.`
  if (destino === 'editor' || destino === 'creador_de_frames') {
    st.setModo(destino === 'editor' ? 'editor' : 'frames')
    return destino === 'editor' ? 'Abrí la pestaña Editor.' : 'Abrí la pestaña Creador de frames.'
  }
  if (st.modo !== 'editor') st.setModo('editor')
  if (destino === 'atras') {
    if (!st.NAV.length) return 'Ya estaba en la pantalla principal (tabla de carriles).'
    const de = TITLES[st.NAV[st.NAV.length - 1]!.t]
    st.setNAV(st.NAV.slice(0, -1))
    return `Volví atrás desde «${de}».`
  }
  if (destino === 'inicio' || NOMBRE_CARRIL[destino]) {
    st.setNAV([])
    if (destino === 'inicio') return 'Abrí la tabla de carriles.'
    for (const k of Object.keys(st.OPEN) as Lane[]) if (st.OPEN[k] && k !== destino) st.abrirCarril(k)
    if (!useEditor.getState().OPEN[destino as Lane]) st.abrirCarril(destino as Lane)
    await espera(60)
    const fila = [...document.querySelectorAll<HTMLElement>('.ltapp .cat')].find((el) => el.querySelector('.nm')?.textContent?.toUpperCase().startsWith(NOMBRE_CARRIL[destino]!.toUpperCase()))
    if (fila) {
      fila.scrollIntoView({ behavior: 'smooth', block: 'start' })
      fila.classList.add('vozmarca')
      setTimeout(() => fila.classList.remove('vozmarca'), 1200)
    }
    return `Abrí el apartado ${NOMBRE_CARRIL[destino]}.`
  }
  // pantalla de una pieza: se elige sola la pieza si no hay una seleccionada que sirva
  const lanes = CARRIL_DE_PANTALLA[destino]
  const c = (o.pieza_id && st.P.clips.find((x) => x.id === o.pieza_id)) || piezaPara(lanes, o.carril)
  if (!c) {
    const falta = (lanes || [o.carril || 'txt'])[0]!
    return `AVISO:No hay ninguna pieza de ${NOMBRE_CARRIL[falta]} para abrir «${TITLES[destino]}».` + (falta === 'txt' ? ' Primero genere los subtítulos (apartado TEXTO → 📝 Generar subtítulos).' : '')
  }
  const p: Pantalla = { t: destino } as Pantalla
  if (destino === 'split') Object.assign(p, { mode: /letra/i.test(o.modo || '') ? 'letters' : 'manual' })
  if (destino === 'multi') Object.assign(p, { sel: [c.id] })
  st.pause()
  // si ya está trabajando con esa pieza, se sigue desde donde está (como el dedo): no se vuelve al principio
  let nav: Pantalla[] = destino === 'cfg' ? [{ t: 'cfg' }] : [{ t: 'cfg' }, p]
  if (c.id === st.selId && st.NAV.length && destino !== 'split' && destino !== 'multi') {
    const i = st.NAV.findIndex((n) => n.t === destino && !n.pid)
    nav = i >= 0 ? st.NAV.slice(0, i + 1) : [...st.NAV.filter((n) => !n.pid && n.t !== 'pc'), p]
    if (nav[0]?.t !== 'cfg') nav.unshift({ t: 'cfg' })
  }
  st.seleccionar(c.id, nav)
  if (st.T < c.ts || st.T >= c.te) st.irA(c.ts)
  await espera(80)
  const cual = c.lane === 'txt' ? `«${String(c.text || '').slice(0, 30)}»` : `${NOMBRE_CARRIL[c.lane]} del segundo ${c.ts}`
  return `Abrí «${TITLES[destino]}»${destino === 'split' ? ' (' + (p.mode === 'letters' ? 'Por letras' : 'Manual') + ')' : ''} con ${cual}.`
}

/* ---------- para informar con precisión qué cambió ---------- */
function resumenPiezas(): Record<string, number> {
  const r: Record<string, number> = {}
  for (const c of useEditor.getState().P.clips) r[c.lane] = (r[c.lane] || 0) + 1
  return r
}
function diferencia(a: Record<string, number>, b: Record<string, number>): string {
  const ks = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => (a[k] || 0) !== (b[k] || 0))
  return ks.map((k) => `${NOMBRE_CARRIL[k] || k}: ${a[k] || 0} → ${b[k] || 0} piezas.`).join(' ')
}

/* ---------- deslizar (como pasar el dedo por la lista) ---------- */
let deslizando: { parar: () => void } | null = null
/** Para un deslizamiento lento en marcha. Devuelve true si había uno. */
export function pararDeslizar(): boolean {
  if (!deslizando) return false
  deslizando.parar()
  return true
}
/** Lo que se desliza: la ventana abierta, el panel de la derecha o, si no se puede, la página entera. */
function zonaDeslizable(): HTMLElement {
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) => visible(m))
  const cand = modal ? [modal.querySelector<HTMLElement>('.box'), modal] : [document.querySelector<HTMLElement>('.ltapp aside')]
  for (const el of cand) if (el && el.scrollHeight > el.clientHeight + 4) return el
  return (document.scrollingElement as HTMLElement) || document.documentElement
}
const posicion = (el: HTMLElement) => {
  const max = el.scrollHeight - el.clientHeight
  return max <= 0 ? 'todo cabe en la pantalla' : el.scrollTop <= 2 ? 'arriba del todo' : el.scrollTop >= max - 2 ? 'abajo del todo' : `al ${Math.round((el.scrollTop / max) * 100)} % de la lista`
}
export async function deslizar(o: { direccion?: string; cuanto?: string; lento?: boolean; pausa?: number }): Promise<string> {
  pararDeslizar()
  const el = zonaDeslizable()
  const arriba = /arriba|subir|sube|principio|inicio/.test(String(o.direccion || '')) || /principio|inicio/.test(String(o.cuanto || ''))
  const sg = arriba ? -1 : 1
  const max = el.scrollHeight - el.clientHeight
  if (max <= 0) return 'No hay nada más que ver: todo cabe en la pantalla.'
  const alFinal = /final|todo|fin|principio|inicio/.test(String(o.cuanto || ''))
  if (!o.lento) {
    const paso = alFinal ? max : el.clientHeight * (/poco|poquito/.test(String(o.cuanto || '')) ? 0.35 : 0.8)
    el.scrollBy({ top: sg * paso, behavior: 'smooth' })
    await espera(450)
    return `Deslicé hacia ${arriba ? 'arriba' : 'abajo'}. Ahora está ${posicion(el)}.`
  }
  // despacio: un tramo cada «pausa» segundos, hasta el final; se para si el usuario toca la pantalla o da otra orden
  const pausa = Math.min(6, Math.max(0.6, +(o.pausa || 0) || 1.6)) * 1000
  let vivo = true
  const tocar = () => pararDeslizar()
  const fin = () => {
    vivo = false
    deslizando = null
    for (const ev of ['pointerdown', 'wheel', 'touchstart']) window.removeEventListener(ev, tocar, true)
  }
  deslizando = { parar: fin }
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, tocar, { capture: true, passive: true })
  void (async () => {
    await espera(300)
    while (vivo) {
      const antes = el.scrollTop
      el.scrollBy({ top: sg * el.clientHeight * 0.3, behavior: 'smooth' })
      await espera(pausa)
      if (!vivo) break
      if (Math.abs(el.scrollTop - antes) < 2) break // llegó al final
    }
    fin()
  })()
  return `Deslizando despacio hacia ${arriba ? 'arriba' : 'abajo'} (un tramo cada ${(pausa / 1000).toFixed(1)} s, hasta el final). Para pararlo: toque la pantalla o diga «para».`
}
