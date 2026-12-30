// Línea de tiempo como la del artefacto (renderTL): carriles que apilan clips que se solapan,
// rayas de entrada/salida, marcas de las piezas del frame, regla para mover el cabezal.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { clamp, sn } from '../../engine/motor.js'
import type { Clip, Lane } from '../../model/proyecto'
import { COLOR_CARRIL, LANES } from '../../model/proyecto'
import { ASSET, alCambiarArchivos, leerVideo, quitarArchivo, versionArchivos } from '../../store/archivos'
import { carrilEncendido, useEditor } from '../../store/editorStore'
import { fmt, nombreClip } from '../../lib/nombres'

const LBL = 210

function apilar(list: Clip[]) {
  const sorted = list.slice().sort((a, b) => a.ts - b.ts),
    ends: number[] = [],
    map: Record<string, number> = {}
  for (const c of sorted) {
    let i = 0
    while (i < ends.length && ends[i]! > c.ts + 1e-6) i++
    ends[i] = c.te
    map[c.id] = i
  }
  return { map, n: Math.max(1, ends.length) }
}

export function LineaDeTiempo() {
  const P = useEditor((s) => s.P)
  const T = useEditor((s) => s.T)
  const pps = useEditor((s) => s.pps)
  const selId = useEditor((s) => s.selId)
  const NAV = useEditor((s) => s.NAV)
  const playing = useEditor((s) => s.playing)
  useSyncExternalStore(alCambiarArchivos, versionArchivos)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inRef = useRef<HTMLDivElement>(null)

  const D = P.dur,
    W = Math.round(D * pps)
  const step = pps >= 120 ? 0.5 : pps >= 50 ? 1 : pps >= 25 ? 2 : pps >= 12 ? 5 : 10

  // ajustar el zoom de la línea al ancho la primera vez y al cambiar la duración
  useEffect(() => {
    const w = (scrollRef.current?.clientWidth ?? 0) - LBL - 24
    if (w > 100) useEditor.getState().setPps(clamp(Math.round((w / P.dur) * 10) / 10, 8, 400))
  }, [P.dur])

  // al reproducir, la línea sigue al cabezal
  useEffect(() => {
    const sc = scrollRef.current
    if (!sc || !playing) return
    const x = LBL + T * pps
    if (x > sc.scrollLeft + sc.clientWidth - 30 || x < sc.scrollLeft + LBL) sc.scrollLeft = Math.max(0, x - LBL - 40)
  }, [T, pps, playing])

  const tiempoDe = (clientX: number) => {
    const r = inRef.current!.getBoundingClientRect()
    return (clientX - r.left - LBL) / pps
  }
  function arrastrarCabezal(e: React.PointerEvent) {
    const st = useEditor.getState()
    st.pause()
    st.irA(tiempoDe(e.clientX), true)
    const mv = (ev: PointerEvent) => useEditor.getState().irA(tiempoDe(ev.clientX), true)
    const up = () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  function arrastrarClip(e: React.PointerEvent, c: Clip, hd: 'l' | 'r' | 'm') {
    e.stopPropagation()
    const st = useEditor.getState()
    if (st.selId !== c.id) st.seleccionar(c.id)
    else if (!st.NAV.length) st.setNAV([{ t: 'cfg' }])
    st.guardarYa()
    const ts0 = c.ts,
      te0 = c.te,
      x0 = e.clientX,
      Dur = P.dur
    // B-roll de video: recortar por los bordes mueve también qué parte del archivo se ve (como en un editor de video)
    const fuente = c.lane === 'brl' && c.a && ASSET[c.a]?.kind === 'video' ? ASSET[c.a]!.dur || 0 : 0
    const from0 = +(c.from ?? 0) || 0
    let moved = false
    const mv = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 3) moved = true
      if (!moved) return
      const dx = (ev.clientX - x0) / pps
      let a = ts0,
        b = te0
      if (hd === 'm') {
        const len = te0 - ts0
        a = clamp(sn(ts0 + dx), 0, Math.max(0, Dur - len))
        b = a + len
      } else if (hd === 'l') a = clamp(sn(ts0 + dx), fuente ? Math.max(0, ts0 - from0) : 0, te0 - 0.1)
      else b = clamp(sn(te0 + dx), ts0 + 0.1, fuente ? Math.min(Dur, ts0 + fuente - from0) : Dur)
      const cambios: Partial<Clip> = { ts: +a.toFixed(2), te: +b.toFixed(2) }
      if (fuente && hd === 'l') cambios.from = +Math.max(0, from0 + (a - ts0)).toFixed(2)
      useEditor.getState().tocarClip(c.id, cambios)
    }
    const up = () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (moved) useEditor.getState().guardarYa()
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  function arrastrarPieza(e: React.PointerEvent, c: Clip, pid: string) {
    e.stopPropagation()
    const st = useEditor.getState()
    st.pause()
    st.guardarYa()
    const p = (c.pcs || []).find((q) => q.id === pid)
    if (!p) return
    const x0 = e.clientX,
      dl0 = p.dl || 0,
      span = c.te - c.ts
    let moved = false,
      dl = dl0
    const mv = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 3) moved = true
      if (!moved) return
      dl = +clamp(sn(dl0 + (ev.clientX - x0) / pps), 0, Math.max(0, span - 0.1)).toFixed(2)
      useEditor.getState().tocarClip(c.id, { pcs: (c.pcs || []).map((q) => (q.id === pid ? { ...q, dl } : q)) })
    }
    const up = () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      const s2 = useEditor.getState()
      s2.seleccionar(c.id, [{ t: 'cfg' }, { t: 'pcs' }, { t: 'pc', pid }])
      s2.irA(c.ts + dl + Math.min(p.ad || 0.4, 0.4))
      if (moved) s2.guardarYa()
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const piezaAbierta = NAV.length && NAV[NAV.length - 1]!.t === 'pc' ? NAV[NAV.length - 1]!.pid : ''
  const ticks: number[] = []
  for (let t = 0; t <= D + 1e-6; t += step) ticks.push(t)

  return (
    <div ref={scrollRef} className="lt-scroll relative min-h-0 flex-1 overflow-auto bg-[#141416]">
      <div ref={inRef} className="relative min-h-full" style={{ width: LBL + W }}>
        {/* regla */}
        <div className="sticky top-0 z-[8] flex h-[30px] border-b border-[#0e0e10] bg-[#19191c]">
          <div className="sticky left-0 z-[6] flex shrink-0 items-center gap-2 border-r border-[#0e0e10] bg-[#141416] px-2.5" style={{ width: LBL }}>
            <span className="font-mono text-[15px] font-semibold tracking-wide text-[#ffffff]">{fmt(T)}</span>
            <span className="text-[10px] text-[#8c8c8c]">{P.fps} fps</span>
          </div>
          <div
            className="relative shrink-0 cursor-col-resize touch-none"
            style={{
              width: W,
              backgroundImage: `repeating-linear-gradient(90deg,#4a4a4a 0 1px,transparent 1px ${(step * pps) / 5}px)`,
              backgroundSize: `100% 6px`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'bottom',
            }}
            onPointerDown={arrastrarCabezal}
          >
            {ticks.map((t) => (
              <span
                key={t}
                className="pointer-events-none absolute top-0 bottom-0 border-l border-[#5a5a5a] pt-[3px] pl-[4px] text-[10px] text-[#a0a0a0]"
                style={{ left: Math.round(t * pps) }}
              >
                {+t.toFixed(1)}s
              </span>
            ))}
            {/* cabeza del cabezal, como la de After Effects */}
            <svg className="pointer-events-none absolute bottom-0 -ml-[6px]" width="13" height="16" viewBox="0 0 13 16" style={{ left: Math.round(T * pps) }}>
              <path d="M1 1h11v8l-5.5 6L1 9z" fill="#ffffff" stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        {LANES.map((ln, i) => (
          <Carril
            key={ln.k}
            num={i + 1}
            lane={ln.k}
            glifo={ln.g}
            nombre={ln.n}
            W={W}
            pps={pps}
            selId={selId}
            piezaAbierta={piezaAbierta || ''}
            onFondo={arrastrarCabezal}
            onClip={arrastrarClip}
            onPieza={arrastrarPieza}
          />
        ))}

        {/* cabezal */}
        <div className="pointer-events-none absolute top-[30px] bottom-0 z-[5] w-px bg-[#ffffff]" style={{ left: LBL + Math.round(T * pps) }} />
      </div>
    </div>
  )
}

function Carril(props: {
  num: number
  lane: Lane
  glifo: string
  nombre: string
  W: number
  pps: number
  selId: string | null
  piezaAbierta: string
  onFondo: (e: React.PointerEvent) => void
  onClip: (e: React.PointerEvent, c: Clip, hd: 'l' | 'r' | 'm') => void
  onPieza: (e: React.PointerEvent, c: Clip, pid: string) => void
}) {
  const { lane, W, pps, selId } = props
  const P = useEditor((s) => s.P)
  const on = carrilEncendido(P, lane)
  let alto = 36
  let cuerpo: React.ReactNode

  if (lane === 'vid') {
    alto = 40
    const v = ASSET.video
    cuerpo = P.video.name ? (
      <>
        <div
          className="absolute top-1 bottom-1 flex items-center overflow-hidden rounded-none border border-[#8e8e8e] px-2.5 text-xs whitespace-nowrap text-[#d0d0d0]"
          style={{ left: 0, width: Math.min(W, Math.round(((v?.dur as number) || P.dur) * pps)), background: 'rgba(255,255,255,.07)', borderColor: 'rgba(255,255,255,.25)', borderRadius: 0, color: '#fff' }}
        >
          🎬 {P.video.name}
          {v ? '' : ' (cárgalo otra vez)'}
        </div>
        <div className="sticky top-1/2 left-[calc(100%-90px)] z-[3] flex w-fit -translate-y-1/2 gap-1" style={{ position: 'absolute', right: 6 }}>
          <button
            className="rounded-none border border-line bg-panel2 px-2 py-0.5 text-[13px]"
            title="Sonido del video"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => useEditor.getState().cambiar((p) => (p.lanes.vid = { ...p.lanes.vid, off: on }), { ya: true })}
          >
            {on ? '🔊' : '🔇'}
          </button>
          <button
            className="rounded-none border border-line bg-panel2 px-2 py-0.5 text-[13px]"
            title="Quitar el video"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              const st = useEditor.getState()
              st.pause()
              quitarArchivo('video')
              st.cambiar((p) => (p.video = { name: '', w: 0, h: 0 }), { ya: true })
            }}
          >
            ✕
          </button>
        </div>
      </>
    ) : (
      <label className="fbtn m-[3px_8px] !py-1 !text-[12px]" onPointerDown={(e) => e.stopPropagation()}>
        🎬 Cargar video
        <input type="file" accept="video/*" onChange={(e) => void cargarVideo(e)} />
      </label>
    )
  } else {
    const list = P.clips.filter((c) => c.lane === lane),
      sk = apilar(list)
    const ch = (c: Clip) => 24 + (c.lane === 'frm' && c.pcs ? Math.min(c.pcs.length, 10) * 17 : 0)
    const rowH: number[] = []
    for (const c of list) {
      const r = sk.map[c.id]!
      rowH[r] = Math.max(rowH[r] || 0, ch(c))
    }
    const rowTop: number[] = []
    let acc = 5
    for (let r = 0; r < sk.n; r++) {
      rowTop[r] = acc
      acc += (rowH[r] || 24) + 4
    }
    alto = Math.max(36, acc + 3)
    cuerpo = list.map((c) => {
      const span = Math.max(0.05, c.te - c.ts)
      const hp = c.lane === 'frm' && c.pcs && c.pcs.length
      return (
        <div
          key={c.id}
          className={`lt-clip ${c.id === selId ? 'sel' : ''} ${hp ? 'hasp' : ''}`}
          style={{ ['--lc' as string]: COLOR_CARRIL[lane], left: Math.round(c.ts * pps), top: rowTop[sk.map[c.id]!], width: Math.max(10, Math.round(span * pps)), height: hp ? ch(c) : undefined }}
          onPointerDown={(e) => props.onClip(e, c, 'm')}
        >
          {c.ai && c.ai !== 'none' ? <i className="ai" style={{ width: Math.min(c.ad || 0.5, span) * pps }} /> : null}
          {c.ao && c.ao !== 'none' ? <i className="ao" style={{ width: Math.min(c.od || 0.4, span) * pps }} /> : null}
          <span className="cl">{nombreClip(c)}</span>
          {hp
            ? c.pcs!.slice(0, 10).map((q, i) => (
                <u
                  key={q.id}
                  className={`pm ${q.id === props.piezaAbierta && c.id === selId ? 'on' : ''}`}
                  title={q.nm}
                  style={{ left: Math.round(clamp(q.dl || 0, 0, span) * pps), top: 25 + i * 17, width: Math.max(44, Math.round((q.ad || 0.4) * pps)), background: i % 2 ? '#2a2a2e' : '#000' }}
                  onPointerDown={(e) => props.onPieza(e, c, q.id)}
                >
                  {i + 1} {q.nm}
                </u>
              ))
            : null}
          <b data-h="l" onPointerDown={(e) => props.onClip(e, c, 'l')} />
          <b data-h="r" onPointerDown={(e) => props.onClip(e, c, 'r')} />
        </div>
      )
    })
  }

  return (
    <div className={`flex w-full border-b border-[#1f1f23] ${props.num % 2 ? 'bg-[#141416]' : 'bg-[#111113]'}`} style={{ height: alto }}>
      <div className="aelbl sticky left-0 z-[6] shrink-0 border-r border-[#0e0e10] bg-inherit" style={{ width: LBL }}>
        <button
          className={`eye ${on ? '' : 'off'}`}
          title={on ? 'Apagar este carril' : 'Encender este carril'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => useEditor.getState().cambiar((p) => void (p.lanes[lane] = { ...p.lanes[lane], off: on }), { ya: true })}
        >
          <svg width="15" height="10" viewBox="0 0 15 10">
            <path d="M1 5c2-3 4-4 6.5-4S12 2 14 5c-2 3-4 4-6.5 4S3 8 1 5z" fill="none" stroke="currentColor" strokeWidth="1.3" />
            {on ? <circle cx="7.5" cy="5" r="2" fill="currentColor" /> : <path d="M2 9L13 1" stroke="currentColor" strokeWidth="1.3" />}
          </svg>
        </button>
        <span className="num">{props.num}</span>
        <i className="chip" style={{ background: COLOR_CARRIL[lane] }} />
        <span className="gl">{props.glifo}</span>
        <span className="nmc">{props.nombre.charAt(0) + props.nombre.slice(1).toLowerCase()}</span>
        {lane !== 'vid' ? <span className="cnt">{P.clips.filter((c) => c.lane === lane).length}</span> : null}
      </div>
      <div className={`relative shrink-0 ${on ? '' : 'opacity-40'}`} style={{ width: W }} onPointerDown={lane === 'vid' ? undefined : props.onFondo}>
        {cuerpo}
      </div>
    </div>
  )
}

/** loadVideo del artefacto: toma la duración y el formato del video. */
export async function cargarVideo(e: React.ChangeEvent<HTMLInputElement>) {
  const f = e.currentTarget.files?.[0]
  e.currentTarget.value = ''
  if (!f) return
  const st = useEditor.getState()
  st.pause()
  const r = await leerVideo(f)
  if (!r) return st.avisar('Este video no se puede abrir aquí. Prueba con un MP4.')
  const ratio = r.w / r.h
  const m = [
    [1920, 1080],
    [1080, 1920],
    [1080, 1080],
    [1080, 1350],
  ].find(([w, h]) => Math.abs(w! / h! - ratio) < 0.03)
  st.cambiar(
    (p) => {
      p.video = { name: f.name, w: r.w, h: r.h, dur: r.dur }
      if (Number.isFinite(r.dur)) p.dur = r.dur
      if (m) {
        p.w = m[0]!
        p.h = m[1]!
      }
    },
    { ya: true },
  )
  st.irA(0)
  st.avisar(m ? 'Video cargado. El cuadro tomó su formato.' : 'Video cargado (su formato no coincide con ningún cuadro).')
}
