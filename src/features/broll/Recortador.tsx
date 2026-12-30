// Recortador de videos de B-roll: antes de agregarlos (uno o varios fragmentos del mismo video)
// o después, desde la pieza. No corta el archivo: solo guarda «del segundo X al Y» (campo `from` y el largo del clip).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ASSET } from '../../store/archivos'

export type Fragmento = { desde: number; hasta: number }
type Pedido = { id: string; ini?: Fragmento; editar: boolean; listo: (f: Fragmento[]) => void }

let pedido: Pedido | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())
const suscribir = (f: () => void) => (oyentes.add(f), () => void oyentes.delete(f))

/** Abre el recortador y devuelve los fragmentos elegidos ([] si se cancela). */
export function recortar(id: string, ini?: Fragmento, editar = false): Promise<Fragmento[]> {
  return new Promise((listo) => {
    pedido?.listo([])
    pedido = { id, ini, editar, listo }
    avisar()
  })
}
function cerrar(f: Fragmento[]) {
  const p = pedido
  pedido = null
  avisar()
  p?.listo(f)
}

const r2 = (x: number) => Math.round(x * 100) / 100
const fmt = (x: number) => {
  const m = Math.floor(x / 60),
    s = x - m * 60
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`
}

export function Recortador() {
  const p = useSyncExternalStore(suscribir, () => pedido)
  if (!p) return null
  return <Ventana key={p.id + (p.ini ? p.ini.desde : '')} p={p} />
}

function Ventana({ p }: { p: Pedido }) {
  const A = ASSET[p.id]
  const dur = r2(A?.dur || 0)
  const [desde, setDesde] = useState(p.ini ? r2(p.ini.desde) : 0)
  const [hasta, setHasta] = useState(p.ini ? r2(Math.min(dur, p.ini.hasta)) : dur)
  const [hechos, setHechos] = useState<Fragmento[]>([])
  const [t, setT] = useState(0)
  const [suena, setSuena] = useState(false)
  const v = useRef<HTMLVideoElement>(null)

  // la vista previa sigue a la barra que se mueve
  const ver = (x: number) => {
    const el = v.current
    if (!el) return
    el.pause()
    setSuena(false)
    el.currentTime = Math.max(0, Math.min(dur, x))
  }
  useEffect(() => {
    const el = v.current
    if (!el) return
    const tick = () => {
      setT(el.currentTime)
      if (!el.paused && el.currentTime >= hasta - 0.02) {
        el.pause()
        setSuena(false)
      }
    }
    el.addEventListener('timeupdate', tick)
    return () => el.removeEventListener('timeupdate', tick)
  }, [hasta])
  useEffect(() => ver(desde), []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!A) return null
  const ok = hasta - desde >= 0.1
  const fijarDesde = (x: number) => {
    const n = r2(Math.max(0, Math.min(x, dur - 0.1)))
    // si el inicio pasa al fin, el fin se corre hasta el final del video
    if (n > hasta - 0.1) setHasta(dur)
    setDesde(n)
    ver(n)
  }
  const otro = () => {
    setHechos([...hechos, { desde, hasta }])
    // el siguiente fragmento empieza donde terminó este
    if (hasta < dur - 0.1) {
      setDesde(hasta)
      setHasta(dur)
      ver(hasta)
    }
  }
  const fijarHasta = (x: number) => {
    const n = r2(Math.min(dur, Math.max(x, desde + 0.1)))
    setHasta(n)
    ver(n)
  }
  const reproducir = () => {
    const el = v.current
    if (!el) return
    if (!el.paused) {
      el.pause()
      return setSuena(false)
    }
    if (el.currentTime < desde || el.currentTime >= hasta - 0.05) el.currentTime = desde
    void el.play().catch(() => {})
    setSuena(true)
  }
  const fila = (l: string, val: number, set: (x: number) => void) => (
    <div className="row rn">
      <label>{l}</label>
      <input type="range" min={0} max={dur} step={0.05} value={val} onChange={(e) => set(+e.currentTarget.value)} />
      <input
        type="number"
        min={0}
        max={dur}
        step={0.05}
        value={val}
        onChange={(e) => set(+e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  )
  const izq = dur ? (desde / dur) * 100 : 0,
    ancho = dur ? ((hasta - desde) / dur) * 100 : 100,
    cab = dur ? (t / dur) * 100 : 0

  return (
    <div className="modal recortador" onPointerDown={(e) => e.target === e.currentTarget && cerrar([])}>
      <div className="box" style={{ width: 'min(620px, 100%)' }}>
        <div className="bar">
          <b>✂ Recortar video</b>
          <span className="sp" />
          <button onClick={() => cerrar([])}>{p.editar ? 'Cancelar' : hechos.length ? 'Cerrar' : 'Cancelar'}</button>
        </div>
        <div className="msg mut" style={{ fontSize: 12 }}>
          {A.name} · dura {fmt(dur)} · {A.w}×{A.h} px. Elija el fragmento con las barras: el archivo no se corta, solo se guarda qué parte se usa.
        </div>
        <video ref={v} src={A.url} playsInline preload="auto" style={{ width: '100%', maxHeight: '42vh', background: '#000', borderRadius: 0, objectFit: 'contain' }} onClick={reproducir} />
        {/* la parte elegida del video */}
        <div style={{ position: 'relative', height: 14, background: '#111113', borderRadius: 0, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: izq + '%', width: ancho + '%', background: 'rgba(255,255,255,.35)' }} />
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: cab + '%', width: 2, background: '#fff' }} />
        </div>
        <div className="grp">
          <b>Fragmento</b>
          {fila('Inicio (s)', desde, fijarDesde)}
          {fila('Fin (s)', hasta, fijarHasta)}
          <div className="bt">
            <button onClick={() => fijarDesde(v.current?.currentTime || 0)}>Inicio = aquí</button>
            <button onClick={() => fijarHasta(v.current?.currentTime || dur)}>Fin = aquí</button>
            <button onClick={reproducir}>{suena ? '⏸ Pausa' : '▶ Ver el fragmento'}</button>
          </div>
          <div className="msg mut" style={{ fontSize: 12 }}>
            Del {fmt(desde)} al {fmt(hasta)} · dura {r2(hasta - desde)} s
          </div>
        </div>
        {p.editar ? (
          <button className="primary" disabled={!ok} onClick={() => cerrar([{ desde, hasta }])}>
            Guardar el recorte
          </button>
        ) : (
          <>
            <div className="bt">
              <button className="primary" disabled={!ok} style={{ flex: 1 }} onClick={() => cerrar([...hechos, { desde, hasta }])}>
                {hechos.length ? `Agregar este y terminar (${hechos.length + 1})` : 'Agregar a la línea de tiempo'}
              </button>
              <button disabled={!ok} onClick={otro} title="Guarda este fragmento y elija otro del mismo video">
                ＋ Otro fragmento
              </button>
            </div>
            {hechos.length ? (
              <div className="msg" style={{ fontSize: 12 }}>
                Fragmentos guardados: {hechos.map((h, i) => `${i + 1}) ${fmt(h.desde)}–${fmt(h.hasta)}`).join(' · ')}.{' '}
                <button onClick={() => cerrar(hechos)}>Agregar solo estos</button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
