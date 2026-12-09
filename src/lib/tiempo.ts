/** 0:03.2 */
export function formatoTiempo(seg: number): string {
  const s = Math.max(0, seg)
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`
}

export const aFotogramas = (seg: number, fps: number) => Math.round(seg * fps)
export const aSegundos = (fotograma: number, fps: number) => fotograma / fps

export const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export const redondear = (v: number, dec = 2) => Math.round(v * 10 ** dec) / 10 ** dec

export const nuevoId = () => Math.random().toString(36).slice(2, 9)
