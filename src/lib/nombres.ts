// clipLabel del artefacto: el nombre que se ve en cada clip.
import { EFXN } from '../engine/motor.js'
import type { Clip } from '../model/proyecto'
import { ASSET } from '../store/archivos'

const TRN: Record<string, string> = { dip: 'Fundido a color', flash: 'Flash blanco', fadeIn: 'Aparece desde color', fadeOut: 'Se va a color', wipe: 'Cortina' }

export function nombreClip(c: Clip): string {
  if (c.lane === 'txt') return String(c.text).replace(/\s+/g, ' ').trim() || 'Texto'
  if (c.lane === 'frm' || c.lane === 'sfx' || c.lane === 'mus') return (c.a && ASSET[c.a]?.name) || '(sin archivo)'
  if (c.lane === 'brl') return c.a && ASSET[c.a] ? (ASSET[c.a]!.kind === 'video' ? '🎬 ' : '🖼 ') + ASSET[c.a]!.name : '(sin archivo)'
  if (c.lane === 'zoom') return c.zt === 'cut' ? 'Corte ×' + c.z1 : '×' + c.z0 + ' → ×' + c.z1
  if (c.lane === 'efx') return c.nm || EFXN[c.type as string] || 'Efecto (elige uno)'
  return TRN[c.type as string] || 'Transición'
}

/** 0:03.2 */
export const fmt = (t: number) => {
  const m = Math.floor(t / 60),
    s = t - m * 60
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1)
}
