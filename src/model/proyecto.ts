// Modelo del proyecto: la "fuente de la verdad". Todo (línea de tiempo, reproductor,
// propiedades y exportación) lee y escribe estos datos. Tiempos siempre en segundos.

export const CARRILES = [
  { id: 'txt', nombre: 'TEXTO', color: '#e0a43a' },
  { id: 'frm', nombre: 'FRAME', color: '#4fb3a9' },
  { id: 'zoom', nombre: 'ZOOM', color: '#6f9be0' },
  { id: 'trn', nombre: 'TRANSICIÓN', color: '#d9677a' },
  { id: 'efx', nombre: 'EFECTOS', color: '#a07be0' },
  { id: 'vid', nombre: 'VIDEO', color: '#7d8794' },
  { id: 'sfx', nombre: 'SFX', color: '#5fbf7f' },
  { id: 'mus', nombre: 'MÚSICA', color: '#c99a5b' },
] as const

export type CarrilId = (typeof CARRILES)[number]['id']

interface ClipBase {
  id: string
  nombre: string
  /** segundo en que entra */
  ts: number
  /** segundo en que sale */
  te: number
}

export interface ClipTexto extends ClipBase {
  carril: 'txt'
  texto: string
  tamano: number
  color: string
}
export interface ClipFrame extends ClipBase {
  carril: 'frm'
}
export interface ClipZoom extends ClipBase {
  carril: 'zoom'
  /** escala al empezar y al terminar (1 = sin zoom) */
  z0: number
  z1: number
}
export interface ClipTransicion extends ClipBase {
  carril: 'trn'
  tipo: 'flash' | 'fundido'
}
export interface ClipEfecto extends ClipBase {
  carril: 'efx'
  tipo: 'vineta'
}
export interface ClipVideo extends ClipBase {
  carril: 'vid'
}
export interface ClipAudio extends ClipBase {
  carril: 'sfx' | 'mus'
  volumen: number
}

export type Clip = ClipTexto | ClipFrame | ClipZoom | ClipTransicion | ClipEfecto | ClipVideo | ClipAudio

export interface Formato {
  id: '9:16' | '16:9' | '1:1' | '4:5'
  w: number
  h: number
}
export const FORMATOS: Formato[] = [
  { id: '9:16', w: 1080, h: 1920 },
  { id: '16:9', w: 1920, h: 1080 },
  { id: '1:1', w: 1080, h: 1080 },
  { id: '4:5', w: 1080, h: 1350 },
]
export const FPS_OPCIONES = [24, 25, 30, 50, 60] as const

export interface Proyecto {
  formato: Formato
  fps: number
  /** duración total en segundos */
  duracion: number
  clips: Clip[]
}

export const DURACION_MINIMA_CLIP = 0.1
