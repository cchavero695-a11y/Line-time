// Memoria de órdenes: lo que la IA resuelve una vez se guarda y la próxima vez se hace al instante (🧠).
// Se guarda «en general» (la pieza seleccionada, el doble de lo que tenga, los números de la frase como huecos)
// y se reconoce aunque la orden se diga con otras palabras. Si después de usarla dices «deshaz», se olvida.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEditor } from '../../store/editorStore'
import { CAMPO_LIB, elegir, LISTA_DE, paramsLib } from './acciones'
import { sin, type Paso } from './rapido'

const K = 'linetime_memoria'
export interface Receta {
  frases: string[] // como las dijo el usuario (la primera es la que se muestra)
  pasos: string // JSON de Paso[] con huecos §0§, §1§… para los números de la frase
  usos: number
  ult: number
}
export function leerMemoria(): Receta[] {
  try {
    return JSON.parse(localStorage.getItem(K) || '[]')
  } catch {
    return []
  }
}
function guardar(m: Receta[]) {
  try {
    localStorage.setItem(K, JSON.stringify(m.sort((a, b) => b.ult - a.ult).slice(0, 300)))
  } catch {
    /* nada */
  }
}
export function olvidarReceta(i: number) {
  const m = leerMemoria()
  m.splice(i, 1)
  guardar(m)
}
export function olvidarTodo() {
  guardar([])
}

/* ---------- comparar frases dichas de distinta manera ---------- */
const VACIAS = new Set(
  'el la los las lo le les un una unos unas uno de del al a en y e o u que con por para mi me te se su sus tu este esta esto estos estas ese esa eso esos esas ahi aqui ahora porfa favor quiero quisiera queria puedes podrias puede necesito dame hazme haz hazlo hazla hacer pon ponle ponlo ponla poner coloca colocale cambia cambiale cambialo cambiar deja dejalo dejala vamos va como mas bien tambien ademas solo solamente nada mismo misma todo toda'.split(' '),
)
const SINONIMOS: Record<string, string> = {
  subtitulo: 'texto', frase: 'texto', letrero: 'texto', titulo: 'texto', letra: 'fuente', tipografia: 'fuente',
  rapida: 'rapido', veloz: 'rapido', lenta: 'lento', despacio: 'lento', grande: 'grande', agranda: 'grande',
  aumenta: 'grande', pequena: 'pequeno', chico: 'pequeno', chica: 'pequeno', achica: 'pequeno', reduce: 'pequeno',
  animacion: 'anim', animado: 'anim', efecto: 'efecto', rebote: 'rebote', rebota: 'rebote', elastico: 'rebote',
  duracion: 'dura', dure: 'dura', durar: 'dura', tiempo: 'dura', segundos: 'segundo', seg: 'segundo',
  quita: 'quitar', quitale: 'quitar', elimina: 'quitar', borra: 'quitar', sin: 'quitar', saca: 'quitar',
  todas: 'todos', cada: 'todos', demas: 'todos', arriba: 'sube', subir: 'sube', abajo: 'baja', bajar: 'baja',
}
function raiz(w: string): string {
  if (w.length > 5) w = w.replace(/(selo|sela|selos|selas|melo|mela)$/, '')
  if (w.length > 4) w = w.replace(/(lo|la|los|las|le|les)$/, (m) => (w.length - m.length >= 3 ? '' : m))
  if (w.length > 4 && w.endsWith('s')) w = w.slice(0, -1)
  return SINONIMOS[w] || w
}
/** Números de la frase (en orden). */
export function numerosDe(frase: string): number[] {
  const t = sin(frase).replace(/(\d+) (?:punto|coma) (\d+)/g, '$1.$2')
  return (t.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
}
function huella(frase: string): { claves: Set<string>; nums: number } {
  const t = sin(frase).replace(/(\d+) (?:punto|coma) (\d+)/g, '$1.$2')
  const nums = (t.match(/-?\d+(?:\.\d+)?/g) || []).length
  const claves = new Set(
    t
      .replace(/-?\d+(?:\.\d+)?/g, ' ')
      .split(' ')
      .filter((w) => w && !VACIAS.has(w))
      .map(raiz)
      .filter((w) => w && !VACIAS.has(w)),
  )
  return { claves, nums }
}
function parecido(a: ReturnType<typeof huella>, b: ReturnType<typeof huella>) {
  if (a.nums !== b.nums || !a.claves.size || !b.claves.size) return 0
  let comunes = 0
  for (const w of a.claves) if (b.claves.has(w)) comunes++
  return comunes / Math.max(a.claves.size, b.claves.size)
}
const UMBRAL = 0.75

/** Busca una orden aprendida parecida. Devuelve los pasos ya rellenados, o null. */
export function buscarEnMemoria(frase: string): { pasos: Paso[]; receta: Receta } | null {
  const h = huella(frase)
  if (h.claves.size < 1) return null
  let mejor: { r: Receta; s: number } | null = null
  for (const r of leerMemoria())
    for (const f of r.frases) {
      const s = parecido(h, huella(f))
      if (s >= UMBRAL && (!mejor || s > mejor.s)) mejor = { r, s }
    }
  if (!mejor) return null
  const nums = numerosDe(frase)
  const json = mejor.r.pasos.replace(/§(\d+)§/g, (_, i) => String(nums[+i] ?? 0))
  try {
    return { pasos: JSON.parse(json), receta: mejor.r }
  } catch {
    return null
  }
}
export function anotarUso(r: Receta, frase: string) {
  const m = leerMemoria()
  const x = m.find((y) => y.pasos === r.pasos)
  if (!x) return
  x.usos++
  x.ult = Date.now()
  if (!x.frases.some((f) => sin(f) === sin(frase))) x.frases.push(frase)
  guardar(m)
}
export function olvidarFrase(frase: string) {
  const m = leerMemoria()
  const h = sin(frase)
  // si fue un error, la receta entera está mal: se borra con todas sus formas de decirla
  guardar(m.filter((r) => !r.frases.some((f) => sin(f) === h)))
}

/* ---------- convertir lo que hizo la IA en algo reutilizable ---------- */
const COMPARA = /\b(mas|menos|doble|mitad|triple|poco|poquito|sube|subelo|baja|bajalo|aumenta|reduce|agranda|achica|rapid|lent|grande|pequen|chic)/
const SUMA = ['x', 'y', 'ts', 'te', 'ls', 'shx', 'shy', 'ga', 'hue', 'tmp']
function filtroGeneral(f: any): any | null {
  if (!f) return f
  const st = useEditor.getState()
  if (f.ids?.length) return f.ids.length === 1 && f.ids[0] === st.selId ? {} : null
  if (f.seleccionada) return {}
  return f
}
/** Antes de ejecutar un paso de la IA: lo pasa a «general». null = este paso no se puede aprender. */
export function generalizar(herramienta: string, args: any, frase: string): Paso | null {
  const st = useEditor.getState()
  const P = st.P
  const t = sin(frase)
  const nums = numerosDe(frase)
  const comparativa = COMPARA.test(t)
  const a = structuredClone(args || {})
  switch (herramienta) {
    case 'cambiar_ajustes': {
      const f = filtroGeneral(a.filtro)
      if (f === null) return null
      let cambios: Record<string, any>
      try {
        cambios = JSON.parse(a.cambios_json || '{}')
      } catch {
        return null
      }
      if (comparativa) {
        const ref = elegir(P, a.filtro).find((c) => c.id === st.selId) || elegir(P, a.filtro)[0]
        for (const [k, v] of Object.entries(cambios)) {
          const act = ref?.[k]
          if (typeof v !== 'number' || typeof act !== 'number' || nums.includes(v) || v === act) continue
          cambios[k] = SUMA.includes(k) ? { sumar: +(v - act).toFixed(3) } : act ? { multiplicar: +(v / act).toFixed(4) } : v
        }
      }
      return { herramienta, args: { ...(f ? { filtro: f } : {}), cambios_json: JSON.stringify(cambios) } }
    }
    case 'copiar_ajustes': {
      if (a.desde_id && a.desde_id !== st.selId) return null
      delete a.desde_id
      const f = filtroGeneral(a.a)
      if (f === null) return null
      return { herramienta, args: { ...a, a: f } }
    }
    case 'crear_pieza':
      if (a.en != null && !nums.includes(a.en)) delete a.en
      return { herramienta, args: a }
    case 'ajustar_animacion_biblioteca': {
      const sel = P.clips.find((c) => c.id === st.selId)
      const lista = sel && LISTA_DE[sel.lane]
      const enUso = sel && lista ? sel[CAMPO_LIB[sel.lane]!] : ''
      if (a.id && a.id !== enUso) return null
      delete a.id
      delete a.lista
      if (comparativa && lista) {
        const act = paramsLib((P.lib[lista] || []).find((e: any) => e.id === enUso))
        if (typeof a.duracion === 'number' && !nums.includes(a.duracion) && act.duracion) {
          a.duracion_factor = +(a.duracion / act.duracion).toFixed(4)
          delete a.duracion
        }
        if (typeof a.entre === 'number' && !nums.includes(a.entre) && act.entre) {
          a.entre_factor = +(a.entre / act.entre).toFixed(4)
          delete a.entre
        }
      }
      return { herramienta, args: a }
    }
    case 'borrar_piezas':
    case 'duplicar_piezas': {
      const f = filtroGeneral(a.filtro)
      if (f === null) return null
      return { herramienta, args: { filtro: Object.keys(f || {}).length ? f : { seleccionada: true } } }
    }
    case 'ir_a':
    case 'reproducir':
    case 'ajustar_proyecto':
    case 'pulsar_boton':
    case 'tocar':
    case 'escribir_campo':
    case 'ir_a_seccion':
      return { herramienta, args: a }
    case 'abrir': {
      if (a.objeto && !/seleccionad|abiert|este|esta|actual/i.test(String(a.objeto))) return null // cada objeto tiene su nombre: no se aprende
      const { pieza_id: _p, ...resto } = a // la pieza la elige la app cada vez
      void _p
      return { herramienta, args: resto }
    }
    default:
      return null
  }
}

/** Guarda lo que hizo la IA para esta frase (o la añade como otra forma de decir una receta que ya existe). */
export function aprender(frase: string, pasos: Paso[]) {
  if (!pasos.length || frase.length > 160) return
  let json = JSON.stringify(pasos)
  // los números que dijo el usuario pasan a ser huecos (así sirve para «zoom de 1.2 en el segundo 3» también)
  numerosDe(frase).forEach((n, i) => {
    if (n === 0 || n === 1) return
    const s = String(n).replace('.', '\\.')
    json = json.replace(new RegExp(`(?<![\\d.§])${s}(?![\\d.§])`, 'g'), `§${i}§`)
  })
  const m = leerMemoria()
  const igual = m.find((r) => r.pasos === json)
  if (igual) {
    if (!igual.frases.some((f) => sin(f) === sin(frase))) igual.frases.push(frase)
    igual.ult = Date.now()
  } else m.push({ frases: [frase], pasos: json, usos: 0, ult: Date.now() })
  guardar(m)
}
