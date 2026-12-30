// Modelo del proyecto: el MISMO formato que el artefacto «Línea de tiempo» (variable P).
// Así el motor copiado (src/engine/motor.js) funciona igual y se pueden importar proyectos del artefacto.

export type Lane = 'txt' | 'frm' | 'zoom' | 'trn' | 'efx' | 'brl' | 'vid' | 'sfx' | 'mus'

export const LANES: { k: Lane; n: string; g: string }[] = [
  { k: 'txt', n: 'TEXTO', g: 'T' },
  { k: 'frm', n: 'FRAME', g: '▭' },
  { k: 'zoom', n: 'ZOOM', g: '⌕' },
  { k: 'trn', n: 'TRANSICIÓN', g: '⇆' },
  { k: 'efx', n: 'EFECTOS', g: '✦' },
  { k: 'brl', n: 'B-ROLL', g: '🎞' },
  { k: 'vid', n: 'VIDEO', g: '🎬' },
  { k: 'sfx', n: 'SFX', g: '♪' },
  { k: 'mus', n: 'MÚSICA', g: '♫' },
]
/** Color de cada carril: todo blanco, como el diseño en blanco y negro. */
export const COLOR_CARRIL: Record<Lane, string> = {
  txt: '#ffffff',
  frm: '#ffffff',
  zoom: '#ffffff',
  trn: '#ffffff',
  efx: '#ffffff',
  brl: '#ffffff',
  vid: '#ffffff',
  sfx: '#ffffff',
  mus: '#ffffff',
}
export const LN = Object.fromEntries(LANES.map((l) => [l.k, l.n])) as Record<Lane, string>

/** Un clip. Campos según carril (ver `mk` del artefacto). Se deja abierto porque el motor lee muchos campos. */
export interface Clip {
  id: string
  lane: Lane
  ts: number
  te: number
  // texto
  /** tiempos por palabra de un subtítulo: [palabra, ini, fin] */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  wt?: any[]
  sub?: number
  text?: string
  font?: string
  weight?: number
  size?: number
  color?: string
  ls?: number
  lh?: number
  shadow?: number
  shadowColor?: string
  align?: string
  // texto y frame
  x?: number
  y?: number
  s?: number
  o?: number
  ai?: string
  ad?: number
  ao?: string
  od?: number
  ez?: string
  bz?: number[]
  ds?: number
  anim?: string
  // frame
  a?: string
  w?: number
  pcs?: Pieza[]
  // zoom
  z0?: number
  z1?: number
  fx?: number | string
  fy?: number
  /** paneo: foco final; si está, la cámara se mueve de fx,fy a fx2,fy2 */
  fx2?: number
  fy2?: number
  hold?: boolean
  zt?: 'cut'
  // transición
  type?: string
  dir?: string
  style?: string
  // efectos
  nm?: string
  ly?: CapaEfecto[]
  fi?: number
  fo?: number
  // audio
  vol?: number
  from?: number
  [k: string]: unknown
}

export interface Pieza {
  id: string
  nm: string
  tp?: string
  anim?: string
  dl?: number
  ad?: number
  a?: string
  [k: string]: unknown
}

export interface CapaEfecto {
  t: string
  a?: number
  [k: string]: unknown
}

export interface EntradaBiblioteca {
  id: string
  name: string
  note?: string
  sample?: string
  fx?: Record<string, unknown>
  ed?: boolean
  line?: number
  thumb?: string
  ly?: CapaEfecto[]
  fi?: number
  fo?: number
}

export interface Biblioteca {
  frmAnim: EntradaBiblioteca[]
  trn: EntradaBiblioteca[]
  txtAnim: EntradaBiblioteca[]
  efx: EntradaBiblioteca[]
}

export interface Proyecto {
  v: number
  w: number
  h: number
  fps: number
  dur: number
  lanes: Partial<Record<Lane, { off?: boolean }>>
  video: { name: string; w: number; h: number; a?: string; dur?: number }
  /** todas las palabras de un archivo con tiempos por palabra: [palabra, ini, fin] */
  words?: [string, number, number][]
  lib: Biblioteca
  libDel?: string[]
  clips: Clip[]
}

export const FORMATOS = [
  { id: '16:9', w: 1920, h: 1080 },
  { id: '9:16', w: 1080, h: 1920 },
  { id: '1:1', w: 1080, h: 1080 },
  { id: '4:5', w: 1080, h: 1350 },
] as const
export const FPS_OPCIONES = [24, 25, 30, 50, 60] as const

export const defLib = (): Biblioteca => ({ frmAnim: [], trn: [], txtAnim: [], efx: [] })
export const defP = (): Proyecto => ({
  v: 3,
  w: 1920,
  h: 1080,
  fps: 30,
  dur: 30,
  lanes: {},
  video: { name: '', w: 0, h: 0 },
  lib: defLib(),
  clips: [],
})

/** Valores por defecto de cada carril (función `mk` del artefacto). */
export function porDefecto(lane: Lane, P: Proyecto): Partial<Clip> {
  switch (lane) {
    case 'txt':
      return { text: 'Tu texto', font: 'Helvetica Neue', weight: 700, size: Math.round(P.h * 0.05), color: '#ffffff', ls: -1, lh: 1.1, shadow: 0, shadowColor: '#000000', align: 'center', x: 0, y: Math.round(P.h * 0.3), s: 1, o: 1, ai: 'none', ad: 0.25, ao: 'none', od: 0.2, ez: 'out', ds: 80 }
    case 'frm':
      return { a: '', w: P.w, x: 0, y: 0, s: 1, o: 1, ai: 'none', ad: 0.3, ao: 'none', od: 0.3, ez: 'out', ds: 80 }
    case 'zoom':
      return { z0: 1, z1: 1.3, fx: 0, fy: 0, ez: 'out', hold: true }
    case 'trn':
      return { type: 'dip', color: '#000000', dir: 'r' }
    case 'efx':
      return { fx: '', nm: '', ly: [], fi: 0, fo: 0 }
    case 'brl':
      return { a: '', s: 1, x: 0, y: 0, vol: 1, from: 0 }
    case 'sfx':
      return { a: '', vol: 1, from: 0 }
    case 'mus':
      return { a: '', vol: 0.6, fi: 1, fo: 1, from: 0 }
    default:
      return {}
  }
}
export const LARGO: Record<Lane, number> = { txt: 2, frm: 2, zoom: 1.2, trn: 0.6, efx: 2, brl: 3, vid: 0, sfx: 1, mus: 10 }

/** Estilo del texto: claves y valores por defecto (TXSK / TXD del artefacto). */
export const TXSK = ['fill', 'g2', 'ga', 'tex', 'stw', 'stc', 'shx', 'shy', 'sho', 'bxon', 'bg', 'bga', 'bgp', 'bgr', 'it', 'up'] as const
export const TXD: Record<string, string | number> = { fill: 'solid', g2: '#888888', ga: 180, tex: 'none', stw: 0, stc: '#000000', shx: 0, shy: 0, sho: 1, shadow: 0, shadowColor: '#000000', bxon: '0', bg: '#000000', bga: 0.85, bgp: 0.25, bgr: 0, it: '0', up: '0' }

/** Claves que deben ser número (fixNums del artefacto). */
const NUMK = ['x', 'y', 's', 'o', 'size', 'ls', 'lh', 'shadow', 'w', 'ts', 'te', 'ad', 'od', 'ds', 'z0', 'z1', 'fx', 'fy', 'ga', 'stw', 'shx', 'shy', 'sho', 'bga', 'bgp', 'bgr', 'vol', 'fi', 'fo', 'br', 'ct', 'sat', 'hue', 'tmp', 'amt']
export function fixNums(c: Clip) {
  for (const k of NUMK) {
    const v = c[k]
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)) c[k] = +v
  }
  if (Array.isArray(c.ln))
    for (const q of c.ln as Record<string, unknown>[])
      for (const k of ['n', 'x', 'y', 'size', 'weight']) {
        const v = q[k]
        if (typeof v === 'string' && Number.isFinite(+v)) q[k] = +v
      }
}
