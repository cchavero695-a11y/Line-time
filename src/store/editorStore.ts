import type { PlayerRef } from '@remotion/player'
import { create } from 'zustand'
import { addObjPresets, addPresets, addTrnPresets, clamp, uid } from '../engine/motor.js'
import type { Clip, Lane, Proyecto } from '../model/proyecto'
import { LARGO, defLib, defP, fixNums, porDefecto } from '../model/proyecto'
import { encuadrarFrame, encuadrarTodo } from '../model/encuadre'

export type Modo = 'editor' | 'frames'

/** Una pantalla del panel lateral (NAV del artefacto). */
export interface Pantalla {
  t: string
  pid?: string
  edit?: string | null
  sel?: string[]
  mode?: string
  open?: string | null
  cut?: number | null
  max?: number
  min?: number
  txt?: string
}

const CLAVE = 'linetime_v1'

function cargar(): Proyecto {
  for (const k of [CLAVE, 'tline_v1']) {
    try {
      const s = JSON.parse(localStorage.getItem(k) || 'null')
      if (s && Array.isArray(s.clips)) {
        const p: Proyecto = Object.assign(defP(), s)
        p.lib = Object.assign(defLib(), s.lib || {})
        for (const c of p.clips) fixNums(c)
        return p
      }
    } catch {
      /* sigue */
    }
  }
  return defP()
}
const conPresets = (p: Proyecto): Proyecto => addTrnPresets(addObjPresets(addPresets(p)))

interface Estado {
  P: Proyecto
  selId: string | null
  NAV: Pantalla[]
  /** tiempo del cabezal en segundos */
  T: number
  playing: boolean
  /** píxeles por segundo de la línea de tiempo */
  pps: number
  OPEN: Partial<Record<Lane, boolean>>
  modo: Modo
  player: PlayerRef | null
  hist: string[]
  hi: number
  aviso: string

  setPlayer: (p: PlayerRef | null) => void
  setModo: (m: Modo) => void
  /** Cambia el proyecto. `fn` recibe una copia que se puede modificar. */
  cambiar: (fn: (P: Proyecto) => void, opciones?: { ya?: boolean }) => void
  /** Cambia un clip (o varios) por id. */
  cambiarClip: (id: string, fn: (c: Clip, P: Proyecto) => void) => void
  /** Cambio rápido de un clip sin copiar todo el proyecto (para arrastrar). */
  tocarClip: (id: string, cambios: Partial<Clip>) => void
  deshacer: () => void
  rehacer: () => void
  guardarYa: () => void
  seleccionar: (id: string | null, nav?: Pantalla[]) => void
  setNAV: (nav: Pantalla[]) => void
  irA: (seg: number, ajustarFotograma?: boolean) => void
  alAvanzar: (seg: number) => void
  setPlaying: (v: boolean) => void
  play: () => void
  pause: () => void
  setPps: (v: number) => void
  abrirCarril: (l: Lane) => void
  nuevoClip: (lane: Lane, o?: Partial<Clip>, en?: number) => Clip
  avisar: (m: string) => void
}

let guardadoT: ReturnType<typeof setTimeout> | undefined
/** Mientras la voz hace una orden, todo queda como UN solo paso de deshacer. */
let historialPausado = false
export function pausarHistorial(v: boolean) {
  historialPausado = v
}
let avisoT: ReturnType<typeof setTimeout> | undefined

export const useEditor = create<Estado>()((set, get) => {
  const P0 = conPresets(cargar())
  const snap0 = JSON.stringify(P0)

  function persistir() {
    if (historialPausado) return
    const { P } = get()
    const js = JSON.stringify(P)
    try {
      localStorage.setItem(CLAVE, js)
    } catch {
      /* sin espacio */
    }
    const { hist, hi } = get()
    if (hist[hi] === js) return
    const h = hist.slice(0, hi + 1)
    h.push(js)
    if (h.length > 80) h.shift()
    set({ hist: h, hi: h.length - 1 })
  }
  function aplicar(js: string) {
    const o = JSON.parse(js)
    const P: Proyecto = Object.assign(defP(), o)
    P.lib = Object.assign(defLib(), o.lib || {})
    const sel = get().selId
    const sigue = sel && P.clips.some((c) => c.id === sel)
    set({ P, ...(sigue ? {} : { selId: null, NAV: [] }) })
    try {
      localStorage.setItem(CLAVE, js)
    } catch {
      /* sin espacio */
    }
  }

  return {
    P: P0,
    selId: null,
    NAV: [],
    T: 0,
    playing: false,
    pps: 60,
    OPEN: {},
    modo: 'editor',
    player: null,
    hist: [snap0],
    hi: 0,
    aviso: '',

    setPlayer: (player) => set({ player }),
    setModo: (modo) => {
      get().player?.pause()
      set({ modo })
    },

    cambiar: (fn, op) => {
      const P = structuredClone(get().P)
      fn(P)
      encuadrarTodo(P) // los frames nunca quedan más chicos que el cuadro ni dejan huecos de más
      set({ P })
      clearTimeout(guardadoT)
      if (op?.ya) persistir()
      else guardadoT = setTimeout(persistir, 250)
    },
    cambiarClip: (id, fn) =>
      get().cambiar((P) => {
        const c = P.clips.find((x) => x.id === id)
        if (c) fn(c, P)
      }),
    tocarClip: (id, cambios) => {
      const P = get().P
      set({
        P: {
          ...P,
          clips: P.clips.map((c) => {
            if (c.id !== id) return c
            const n = { ...c, ...cambios }
            encuadrarFrame(P, n)
            return n
          }),
        },
      })
      clearTimeout(guardadoT)
      guardadoT = setTimeout(persistir, 250)
    },
    guardarYa: () => {
      clearTimeout(guardadoT)
      persistir()
    },
    deshacer: () => {
      get().guardarYa()
      const { hi, hist } = get()
      if (hi > 0) {
        set({ hi: hi - 1 })
        aplicar(hist[hi - 1]!)
      }
    },
    rehacer: () => {
      get().guardarYa()
      const { hi, hist } = get()
      if (hi < hist.length - 1) {
        set({ hi: hi + 1 })
        aplicar(hist[hi + 1]!)
      }
    },

    seleccionar: (selId, nav) => set({ selId, NAV: selId ? (nav ?? [{ t: 'cfg' }]) : [] }),
    setNAV: (NAV) => set({ NAV }),

    irA: (seg, ajustar) => {
      const { P, player } = get()
      const f = P.fps || 30
      const t = clamp(ajustar ? Math.round(seg * f) / f : seg, 0, P.dur)
      set({ T: t })
      player?.seekTo(Math.min(Math.round(t * f), Math.max(0, Math.round(P.dur * f) - 1)))
    },
    alAvanzar: (T) => set({ T }),
    setPlaying: (playing) => set({ playing }),
    play: () => {
      const { playing, T, P, player } = get()
      if (playing) return get().pause()
      if (T >= P.dur - 0.05) get().irA(0)
      player?.play()
    },
    pause: () => get().player?.pause(),
    setPps: (v) => set({ pps: clamp(Math.round(v), 8, 400) }),
    abrirCarril: (l) => set((s) => ({ OPEN: { ...s.OPEN, [l]: !s.OPEN[l] } })),

    nuevoClip: (lane, o, en) => {
      const { P, T } = get()
      const ts = +(en ?? T).toFixed(2)
      const c: Clip = Object.assign({ id: uid(), lane, ts, te: NaN }, porDefecto(lane, P), o || {}) as Clip
      if (!Number.isFinite(c.te)) c.te = +(c.ts + LARGO[lane]).toFixed(2)
      get().cambiar(
        (p) => {
          if (c.te > p.dur) p.dur = Math.ceil(c.te)
          p.clips.push(c)
        },
        { ya: true },
      )
      return c
    },
    avisar: (aviso) => {
      set({ aviso })
      clearTimeout(avisoT)
      avisoT = setTimeout(() => set({ aviso: '' }), Math.max(3500, aviso.length * 70)) // los avisos largos se quedan más
    },
  }
})

export const clipActual = (s: { P: Proyecto; selId: string | null }) => s.P.clips.find((c) => c.id === s.selId) ?? null
export const carrilEncendido = (P: Proyecto, k: Lane) => !P.lanes[k]?.off
