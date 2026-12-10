// Campos del panel (N, S_, C_, RN_, R_, G_, goRow del artefacto) y cómo leen y escriben el valor
// (syncPropsVals + el manejador 'input' del artefacto).
import type { ReactNode } from 'react'
import { clamp, esc as _esc } from '../../engine/motor.js'
import type { Clip, Pieza } from '../../model/proyecto'
import { TXD } from '../../model/proyecto'
import { useEditor, type Pantalla } from '../../store/editorStore'

void _esc

/** Clips a los que se aplica un cambio (targets del artefacto). */
export function objetivos(): Clip[] {
  const { P, NAV, selId } = useEditor.getState()
  const m = NAV.find((n) => n.t === 'multi')
  if (m) return (m.sel || []).map((id) => P.clips.find((c) => c.id === id)).filter(Boolean) as Clip[]
  const c = P.clips.find((x) => x.id === selId)
  return c ? [c] : []
}
export const piezaDe = (c: Clip | null, s?: Pantalla) => (c && s?.pid ? (c.pcs || []).find((p) => p.id === s.pid) : undefined)

/** Si el cabezal no está dentro del clip, lo lleva al medio (ensureInClip). */
export function asegurarDentro(c: Clip) {
  const st = useEditor.getState()
  const T = st.T
  if (c.lane === 'zoom' && (T < c.ts || T >= c.te)) {
    st.pause()
    st.irA((c.ts + c.te) / 2)
  } else if (c.lane === 'efx') {
    const lo = c.ts + (c.fi || 0),
      hi = c.te - (c.fo || 0)
    if (!(T >= lo && T <= hi)) {
      st.pause()
      st.irA((c.ts + c.te) / 2)
    }
  }
}
/** previewAnim del artefacto: reproduce la entrada o la salida. */
export function verAnimacion(c: Clip, salida: boolean) {
  const st = useEditor.getState()
  st.pause()
  st.irA(salida ? Math.max(0, c.te - (c.od || 0.4) - 0.3) : Math.max(0, c.ts - 0.15))
  setTimeout(() => useEditor.getState().player?.play(), 30)
}

export function leer(k: string): unknown {
  const st = useEditor.getState()
  const c = objetivos()[0]
  if (!c) return undefined
  let v: unknown
  if (k.startsWith('pc.')) v = piezaDe(c, st.NAV[st.NAV.length - 1])?.[k.slice(3)]
  else if (k.startsWith('ln.')) {
    const [, a, b] = k.split('.')
    const q = (c.ln as Record<string, unknown>[] | undefined)?.[+a!]
    v = q ? q[b!] : undefined
    if (b === 'color' && v == null) v = c.color || '#ffffff'
  } else if (k.startsWith('bz.')) v = (c.bz || [0.25, 0.1, 0.25, 1])[+k.slice(3)]
  else if (k === 'hold') v = c.hold === false ? '0' : '1'
  else v = c[k]
  if (v === undefined && c.lane === 'txt' && TXD[k] != null) v = TXD[k]
  return v
}

export function escribir(k: string, raw: string, esNumero: boolean) {
  const st = useEditor.getState()
  const c0 = st.P.clips.find((x) => x.id === st.selId)
  if (!c0) return
  const s = st.NAV[st.NAV.length - 1]
  if (k.startsWith('pc.')) {
    const f = k.slice(3)
    let v: unknown = raw
    if (esNumero) {
      v = parseFloat(raw)
      if (!Number.isFinite(v)) return
    }
    st.cambiarClip(c0.id, (c) => {
      const p = (c.pcs || []).find((q: Pieza) => q.id === s?.pid)
      if (!p) return
      p[f] = v
      if (f === 'tp') p.anim = ''
    })
    return
  }
  if (k.startsWith('ln.')) {
    const [, a, b] = k.split('.')
    st.cambiarClip(c0.id, (c) => {
      const q = (c.ln as Record<string, unknown>[] | undefined)?.[+a!]
      if (!q) return
      if (b === 'color') q.color = raw
      else {
        const v = parseFloat(raw)
        if (!Number.isFinite(v)) return
        q[b!] = b === 'n' ? Math.max(1, Math.round(v)) : v
      }
    })
    return
  }
  let v: unknown = raw
  if (esNumero) {
    v = parseFloat(raw)
    if (!Number.isFinite(v as number)) return
  }
  if (c0.lane === 'zoom' && (k === 'z0' || k === 'z1')) v = Math.max(1, v as number)
  else if (k === 'weight') v = parseInt(raw)
  else if (k === 'hold') v = raw === '1'
  const multi = st.NAV.some((n) => n.t === 'multi')
  const ids = multi ? objetivos().map((x) => x.id) : [c0.id]
  if (!ids.length) return
  st.cambiar((P) => {
    for (const t of P.clips) {
      if (!ids.includes(t.id)) continue
      if (k.startsWith('bz.')) {
        t.bz = (t.bz || [0.25, 0.1, 0.25, 1]).slice()
        t.bz[+k.slice(3)] = v as number
      } else t[k] = v
      if (t.id !== c0.id) continue
      if (k === 'ts' || k === 'te') {
        if (t.te <= t.ts + 0.05) t.te = +(t.ts + 0.1).toFixed(2)
        if (t.te > P.dur) P.dur = Math.ceil(t.te)
      }
      if (t.lane === 'efx' && k === 'type' && v === 'color' && !t.br && !t.ct && !t.sat && !t.hue && !t.tmp) {
        t.ct = 0.25
        t.sat = 0.3
        t.tmp = 0.2
      }
    }
  })
  const c = useEditor.getState().P.clips.find((x) => x.id === c0.id)!
  if (multi) {
    const tg = objetivos()
    const T = useEditor.getState().T
    if (tg.length && !tg.some((x) => T >= x.ts && T < x.te)) {
      st.pause()
      st.irA((tg[0]!.ts + tg[0]!.te) / 2)
    }
  }
  if (k.startsWith('bz.') || c.lane === 'efx' || (c.lane === 'zoom' && (k.startsWith('z') || k === 'fx' || k === 'fy'))) asegurarDentro(c)
}

/** Al soltar una barra o elegir en una lista: si cambió la entrada/salida, mostrarla (PENDPV del artefacto). */
export function alSoltar(k: string) {
  const c = objetivos()[0]
  if (!c) return
  if (['ai', 'ad', 'ds'].includes(k)) verAnimacion(c, false)
  else if (['ao', 'od'].includes(k)) verAnimacion(c, true)
}

function useValor(k: string) {
  useEditor((s) => s.P)
  useEditor((s) => s.NAV)
  const v = leer(k)
  return v == null ? '' : String(v)
}

export function G({ t, children }: { t: ReactNode; children: ReactNode }) {
  return (
    <div className="grp">
      <b>{t}</b>
      {children}
    </div>
  )
}

export function N({ l, k, st, min, max }: { l: string; k: string; st: number; min?: number; max?: number }) {
  const v = useValor(k)
  return (
    <div className="row">
      <label>{l}</label>
      <input type="number" step={st} min={min} max={max} value={v} onChange={(e) => escribir(k, e.currentTarget.value, true)} onBlur={() => alSoltar(k)} />
    </div>
  )
}

export function S({ l, k, o }: { l: string; k: string; o: [string | number, string][] }) {
  const v = useValor(k)
  return (
    <div className="row">
      <label>{l}</label>
      <select
        value={v}
        onChange={(e) => {
          escribir(k, e.currentTarget.value, false)
          alSoltar(k)
        }}
      >
        {o.map(([a, b]) => (
          <option key={a} value={a}>
            {b}
          </option>
        ))}
      </select>
    </div>
  )
}

export function C({ l, k }: { l: string; k: string }) {
  const v = useValor(k)
  return (
    <div className="row">
      <label>{l}</label>
      <div>
        <input type="color" value={v || '#ffffff'} onChange={(e) => escribir(k, e.currentTarget.value, false)} />
      </div>
    </div>
  )
}

export function R({ l, k, min, max, st }: { l: string; k: string; min: number; max: number; st: number }) {
  const v = useValor(k)
  return (
    <div className="row">
      <label>{l}</label>
      <input type="range" min={min} max={max} step={st} value={v} onChange={(e) => escribir(k, e.currentTarget.value, true)} onPointerUp={() => alSoltar(k)} />
    </div>
  )
}

export function RN({ l, k, min, max, st }: { l: string; k: string; min: number; max: number; st: number }) {
  const v = useValor(k)
  return (
    <div className="row rn">
      <label>{l}</label>
      <input type="range" min={min} max={max} step={st} value={v} onChange={(e) => escribir(k, e.currentTarget.value, true)} onPointerUp={() => alSoltar(k)} />
      <input type="number" min={min} max={max} step={st} value={v} onChange={(e) => escribir(k, e.currentTarget.value, true)} />
    </div>
  )
}

export function Ir({ l, go, v, onClick }: { l: ReactNode; go?: string; v?: string; onClick?: () => void }) {
  return (
    <button
      className="gorow"
      onClick={
        onClick ??
        (() => {
          const st = useEditor.getState()
          const c = st.P.clips.find((x) => x.id === st.selId)
          if (!c || !go) return
          st.setNAV([...st.NAV, go === 'split' ? { t: 'split', mode: 'manual', open: c.id } : go === 'multi' ? { t: 'multi', sel: [c.id] } : { t: go }])
        })
      }
    >
      <span>{l}</span>
      {v != null ? <span className="v">{v}</span> : null}
      {go ? <span>›</span> : null}
    </button>
  )
}

export const GRUESOS: [number, string][] = [
  [300, 'Fina'],
  [400, 'Normal'],
  [500, 'Media'],
  [700, 'Negrita'],
  [800, 'Extra'],
  [900, 'Black'],
]
export { clamp }
