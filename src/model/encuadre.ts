// Regla del encuadre de los frames (como en Alight Motion): un frame nunca queda más chico que «entero dentro
// del cuadro» (toca los dos bordes de su lado más largo) y nunca se mueve dejando más hueco que el necesario.
// Se puede agrandar (y entonces se puede mover sin dejar bordes vacíos), pero no achicar más.
import { ASSET } from '../store/archivos'
import type { Clip, Proyecto } from './proyecto'

/** Tamaño real de la imagen del frame (px), si ya está cargada. */
export function tamReal(c: Clip): { w: number; h: number } | null {
  const a = c.a ? ASSET[c.a] : undefined
  return a && a.w && a.h ? { w: a.w, h: a.h } : null
}

/** Ancho mínimo en el video: la imagen entera dentro del cuadro, tocando los bordes. */
export function anchoMinimo(P: Proyecto, c: Clip): number | null {
  const r = tamReal(c)
  if (!r) return null
  return Math.min(P.w, (P.h * r.w) / r.h)
}

/** Aplica la regla a un frame (lo cambia en el lugar). Devuelve true si tuvo que corregir algo. */
export function encuadrarFrame(P: Proyecto, c: Clip): boolean {
  if (c.lane !== 'frm') return false
  const r = tamReal(c),
    min = anchoMinimo(P, c)
  if (!r || !min) return false
  let cambio = false
  let w = +(c.w ?? P.w) || P.w,
    s = +(c.s ?? 1) || 1
  if (w * s < min - 0.5) {
    // más chico no se puede: queda en el mínimo («entera dentro del cuadro») con escala 1
    w = Math.ceil(min)
    s = 1
    c.w = w
    c.s = 1
    cambio = true
  }
  const W = w * s,
    H = (W * r.h) / r.w
  const ax = Math.abs(P.w - W) / 2,
    ay = Math.abs(P.h - H) / 2
  const x = +(c.x ?? 0) || 0,
    y = +(c.y ?? 0) || 0
  const nx = Math.max(-ax, Math.min(ax, x)),
    ny = Math.max(-ay, Math.min(ay, y))
  if (Math.abs(nx - x) > 0.01) {
    c.x = Math.round(nx)
    cambio = true
  }
  if (Math.abs(ny - y) > 0.01) {
    c.y = Math.round(ny)
    cambio = true
  }
  return cambio
}

export function encuadrarTodo(P: Proyecto) {
  for (const c of P.clips) if (c.lane === 'frm') encuadrarFrame(P, c)
}

/** ¿Cuánto se agranda la imagen respecto de sus píxeles reales? (>1 = se estira) */
export function estiramiento(c: Clip, P: Proyecto): number | null {
  const r = tamReal(c)
  if (!r) return null
  return ((+(c.w ?? P.w) || P.w) * (+(c.s ?? 1) || 1)) / r.w
}

export const CONSEJO_CALIDAD =
  'Para que se vea nítida, súbela en su tamaño real: si el selector de Fotos te deja elegir el tamaño, elige «Real»; si viene de Drive, primero guárdala en Archivos («Guardar en Archivos») y súbela desde ahí.'
