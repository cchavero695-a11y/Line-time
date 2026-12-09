import type { PlayerRef } from '@remotion/player'
import { create } from 'zustand'
import type { Clip, Formato, Proyecto } from '../model/proyecto'
import { DURACION_MINIMA_CLIP } from '../model/proyecto'
import { aFotogramas, limitar, redondear } from '../lib/tiempo'
import { proyectoEjemplo } from './proyectoEjemplo'

export type Modo = 'editor' | 'frames'
export type Pestana = 'propiedades' | 'bibliotecas'

interface EditorState {
  proyecto: Proyecto
  /** clip elegido */
  seleccion: string | null
  /** tiempo del cabezal, en segundos */
  tiempo: number
  reproduciendo: boolean
  /** píxeles por segundo en la línea de tiempo */
  zoomLinea: number
  modo: Modo
  pestana: Pestana
  /** referencia al reproductor de Remotion (la registra PlayerPanel) */
  player: PlayerRef | null

  setPlayer: (p: PlayerRef | null) => void
  setModo: (m: Modo) => void
  setPestana: (p: Pestana) => void
  seleccionar: (id: string | null) => void
  /** lo llama el reproductor mientras avanza */
  alAvanzar: (seg: number) => void
  setReproduciendo: (v: boolean) => void
  /** mover el cabezal desde la interfaz (regla, teclado…) */
  irA: (seg: number) => void
  alternarReproduccion: () => void
  actualizarClip: (id: string, cambios: Partial<Clip>) => void
  moverClip: (id: string, ts: number, te: number) => void
  setFormato: (f: Formato) => void
  setFps: (fps: number) => void
  setDuracion: (seg: number) => void
  acercarLinea: (factor: number) => void
}

export const useEditor = create<EditorState>()((set, get) => ({
  proyecto: proyectoEjemplo,
  seleccion: 't1',
  tiempo: 0,
  reproduciendo: false,
  zoomLinea: 60,
  modo: 'editor',
  pestana: 'propiedades',
  player: null,

  setPlayer: (player) => set({ player }),
  setModo: (modo) => {
    get().player?.pause()
    set({ modo })
  },
  setPestana: (pestana) => set({ pestana }),
  seleccionar: (seleccion) => set(seleccion ? { seleccion, pestana: 'propiedades' } : { seleccion }),
  alAvanzar: (tiempo) => set({ tiempo }),
  setReproduciendo: (reproduciendo) => set({ reproduciendo }),
  irA: (seg) => {
    const { proyecto, player } = get()
    const t = limitar(seg, 0, proyecto.duracion)
    set({ tiempo: t })
    player?.seekTo(Math.min(aFotogramas(t, proyecto.fps), aFotogramas(proyecto.duracion, proyecto.fps) - 1))
  },
  alternarReproduccion: () => get().player?.toggle(),

  actualizarClip: (id, cambios) =>
    set((s) => ({
      proyecto: {
        ...s.proyecto,
        clips: s.proyecto.clips.map((c) => (c.id === id ? ({ ...c, ...cambios } as Clip) : c)),
      },
    })),

  moverClip: (id, ts, te) => {
    const dur = get().proyecto.duracion
    const a = redondear(limitar(ts, 0, dur - DURACION_MINIMA_CLIP))
    const b = redondear(limitar(te, a + DURACION_MINIMA_CLIP, dur))
    get().actualizarClip(id, { ts: a, te: b })
  },

  setFormato: (formato) => set((s) => ({ proyecto: { ...s.proyecto, formato } })),
  setFps: (fps) => set((s) => ({ proyecto: { ...s.proyecto, fps } })),
  setDuracion: (seg) =>
    set((s) => {
      const duracion = redondear(limitar(seg, 1, 3600), 1)
      return {
        proyecto: { ...s.proyecto, duracion },
        tiempo: Math.min(s.tiempo, duracion),
      }
    }),
  acercarLinea: (factor) => set((s) => ({ zoomLinea: limitar(s.zoomLinea * factor, 10, 400) })),
}))

export const useClipSeleccionado = () =>
  useEditor((s) => s.proyecto.clips.find((c) => c.id === s.seleccion) ?? null)
