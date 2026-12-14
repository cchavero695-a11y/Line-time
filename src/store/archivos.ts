// Archivos del proyecto (PNG, audios, video): como ASSET del artefacto.
// Se guardan en IndexedDB para que sigan ahí al volver a abrir la página.
import { uid } from '../engine/motor.js'

export interface Archivo {
  kind: 'png' | 'audio' | 'video'
  name: string
  url: string
  blob?: Blob
  w?: number
  h?: number
  dur?: number
  lane?: 'sfx' | 'mus'
}

export const ASSET: Record<string, Archivo> = {}

const oyentes = new Set<() => void>()
let version = 0
export const versionArchivos = () => version
export function alCambiarArchivos(f: () => void) {
  oyentes.add(f)
  return () => oyentes.delete(f)
}
function avisar() {
  version++
  for (const f of oyentes) f()
}

let IDBP: Promise<IDBDatabase> | null = null
function idb() {
  if (!IDBP)
    IDBP = new Promise((res, rej) => {
      const r = indexedDB.open('linetime_archivos', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('a', { keyPath: 'id' })
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
  return IDBP
}
async function idbPut(rec: Record<string, unknown>) {
  try {
    const db = await idb()
    db.transaction('a', 'readwrite').objectStore('a').put(rec)
  } catch {
    /* sin almacenamiento: sigue funcionando en memoria */
  }
}
export async function idbDel(id: string) {
  try {
    const db = await idb()
    db.transaction('a', 'readwrite').objectStore('a').delete(id)
  } catch {
    /* nada */
  }
}

export async function restaurarArchivos() {
  try {
    const db = await idb()
    const list: Record<string, unknown>[] = await new Promise((res, rej) => {
      const q = db.transaction('a').objectStore('a').getAll()
      q.onsuccess = () => res(q.result || [])
      q.onerror = () => rej(q.error)
    })
    for (const r of list) {
      const id = String(r.id)
      if (ASSET[id] || !(r.blob instanceof Blob)) continue
      ASSET[id] = {
        kind: r.kind as Archivo['kind'],
        name: String(r.name),
        url: URL.createObjectURL(r.blob),
        blob: r.blob,
        w: r.w as number,
        h: r.h as number,
        dur: r.dur as number,
        lane: r.lane as Archivo['lane'],
      }
    }
    avisar()
  } catch {
    /* nada */
  }
}

export function leerPng(f: File): Promise<string> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f)
    const im = new Image()
    im.onload = () => {
      const id = uid()
      ASSET[id] = { kind: 'png', name: f.name, url, blob: f, w: im.naturalWidth, h: im.naturalHeight }
      void idbPut({ id, kind: 'png', name: f.name, blob: f, w: im.naturalWidth, h: im.naturalHeight })
      avisar()
      res(id)
    }
    im.onerror = () => res('')
    im.src = url
  })
}

export function leerAudio(f: File, lane: 'sfx' | 'mus'): Promise<string> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f)
    const a = new Audio()
    a.preload = 'metadata'
    a.onloadedmetadata = () => {
      const id = uid()
      const dur = Number.isFinite(a.duration) ? Math.round(a.duration * 100) / 100 : 0
      ASSET[id] = { kind: 'audio', name: f.name, url, blob: f, dur, lane }
      void idbPut({ id, kind: 'audio', name: f.name, lane, dur, blob: f })
      avisar()
      res(id)
    }
    a.onerror = () => res('')
    a.src = url
  })
}

/** Un video de B-roll (cada uno con su id). */
export function leerVideoBroll(f: File): Promise<string> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    v.playsInline = true
    v.onloadedmetadata = () => {
      const id = uid()
      const dur = Number.isFinite(v.duration) ? Math.round(v.duration * 100) / 100 : 0
      ASSET[id] = { kind: 'video', name: f.name, url, blob: f, w: v.videoWidth, h: v.videoHeight, dur }
      void idbPut({ id, kind: 'video', name: f.name, blob: f, w: v.videoWidth, h: v.videoHeight, dur })
      avisar()
      res(id)
    }
    v.onerror = () => res('')
    v.src = url
  })
}
/** B-roll: imagen o video, según el archivo. */
export const leerBroll = (f: File): Promise<string> => (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name) ? leerVideoBroll(f) : leerPng(f))

/** El video de fondo se guarda con id fijo 'video'. */
export function leerVideo(f: File): Promise<{ w: number; h: number; dur: number } | null> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      const old = ASSET.video
      if (old) URL.revokeObjectURL(old.url)
      const dur = Math.max(1, Math.round(v.duration * 10) / 10)
      ASSET.video = { kind: 'video', name: f.name, url, blob: f, w: v.videoWidth, h: v.videoHeight, dur }
      void idbPut({ id: 'video', kind: 'video', name: f.name, blob: f, w: v.videoWidth, h: v.videoHeight, dur })
      avisar()
      res({ w: v.videoWidth, h: v.videoHeight, dur })
    }
    v.onerror = () => res(null)
    v.src = url
  })
}

export function quitarArchivo(id: string) {
  const a = ASSET[id]
  if (a) URL.revokeObjectURL(a.url)
  delete ASSET[id]
  void idbDel(id)
  avisar()
}

/** Guarda una imagen creada por la app (recortes de las piezas de un frame). Si se da `id`, reemplaza esa. */
export function guardarImagen(blob: Blob, name: string, w: number, h: number, id?: string): string {
  const k = id || uid()
  const old = ASSET[k]
  if (old) URL.revokeObjectURL(old.url)
  ASSET[k] = { kind: 'png', name, url: URL.createObjectURL(blob), blob, w, h }
  void idbPut({ id: k, kind: 'png', name, blob, w, h })
  avisar()
  return k
}
