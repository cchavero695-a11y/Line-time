// Vista previa y exportación: pinta un instante igual que `renderAt` + `paintClip` del artefacto.
import { useEffect, useRef } from 'react'
import { AbsoluteFill, Html5Audio, Html5Video, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import {
  animState,
  audVol,
  cutIndex,
  efxAt,
  efxCss,
  ensureFont,
  fam,
  revealMode,
  trfxBlend,
  trfxBlur,
  trfxBright,
  trfxPaint,
  trnState,
  txCont,
  txCss,
  txFillP,
  txLayers,
  txLayoutHtml,
  txLeaf,
  txObj,
  txPlainHtml,
  txfxHtml,
  zoomAt,
} from '../engine/motor.js'
import type { Clip, Lane, Proyecto } from '../model/proyecto'
import type { Archivo } from '../store/archivos'

export type CompositionProps = { P: Proyecto; assets: Record<string, Archivo> }

const on = (P: Proyecto, k: Lane) => !P.lanes[k]?.off
const libFx = (P: Proyecto, lista: keyof Proyecto['lib'], id?: unknown) =>
  id ? (P.lib[lista] || []).find((x) => x.id === id && x.fx) ?? null : null

function Texto({ c, t, P }: { c: Clip; t: number; P: Proyecto }) {
  const fe = libFx(P, 'txtAnim', c.anim)
  const st = animState(fe ? { ...c, ai: 'none' } : c, t, P.dur)
  if (!st.vis) return null
  const col = c.color || '#ffffff'
  const lay = Array.isArray(c.ln) && c.ln.length > 1
  ensureFont(c.font)
  const estiloCont = txObj(txCont(c, col, lay ? 2 : fe ? 1 : 0))
  let html: string | null = null
  if (lay) html = txLayoutHtml(c, fe ? fe.fx : null, t)
  else if (fe) {
    const fh = txfxHtml(fe.fx, c.text, t, c.ts, c.te, c.lh || 1.1)
    html = txLayers(c, col) ? txLeaf(fh, txCss(txFillP(c, col))) : fh
  } else if (txLayers(c, col)) {
    const tx = String(c.text)
    html = txPlainHtml(c, st.rv >= 1 ? tx.length : cutIndex(tx, st.rv, revealMode(c)))
  }
  let contenido: React.ReactNode = null
  if (html == null) {
    const tx = String(c.text ?? '')
    const i = st.rv >= 1 ? tx.length : cutIndex(tx, st.rv, revealMode(c))
    contenido =
      i >= tx.length ? (
        tx
      ) : (
        <>
          {tx.slice(0, i)}
          <span style={{ opacity: 0 }}>{tx.slice(i)}</span>
        </>
      )
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transformOrigin: '0 0',
        width: 'max-content',
        whiteSpace: 'pre',
        transform: `translate(${(c.x ?? 0) + st.dx}px,${(c.y ?? 0) + st.dy}px) scale(${(c.s ?? 1) * st.sc}) translate(-50%,-50%)`,
        opacity: Math.min(1, Math.max(0, (c.o ?? 1) * st.o)),
        fontFamily: fam(c.font),
        fontSize: c.size,
        fontWeight: c.weight,
        color: col,
        textAlign: (c.align as 'center') || 'center',
        letterSpacing: `${c.ls ?? 0}px`,
        lineHeight: c.lh || 1.1,
        ...estiloCont,
      }}
      {...(html != null ? { dangerouslySetInnerHTML: { __html: html } } : {})}
    >
      {contenido}
    </div>
  )
}

function Frame({ c, t, P, assets }: { c: Clip; t: number; P: Proyecto; assets: Record<string, Archivo> }) {
  const st = animState(c, t, P.dur)
  const a = c.a ? assets[c.a] : undefined
  if (!st.vis || !a) return null
  const w = c.w ?? P.w
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transformOrigin: '0 0',
        width: w,
        height: a.w && a.h ? Math.round((w * a.h) / a.w) : undefined,
        transform: `translate(${(c.x ?? 0) + st.dx}px,${(c.y ?? 0) + st.dy}px) scale(${(c.s ?? 1) * st.sc}) translate(-50%,-50%)`,
        opacity: Math.min(1, Math.max(0, (c.o ?? 1) * st.o)),
      }}
    >
      {/* TODO piezas del frame (pcStates / frmFill) */}
      <img src={a.url} draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
    </div>
  )
}

function LienzoTransicion({ fx, p, el }: { fx: unknown; p: number; el: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const r = cv.getBoundingClientRect()
    const k = Math.min(1, 720 / Math.max(1, r.width, r.height))
    const cw = Math.max(2, Math.round(r.width * k)),
      ch = Math.max(2, Math.round(r.height * k))
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    const ctx = cv.getContext('2d')
    if (ctx) trfxPaint(ctx, cw, ch, fx, p, el)
  })
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', mixBlendMode: trfxBlend(fx) }} />
}

export function ProjectComposition({ P, assets }: CompositionProps) {
  const frame = useCurrentFrame()
  const { fps, width } = useVideoConfig()
  const t = frame / fps

  const zs = on(P, 'zoom') ? P.clips.filter((c) => c.lane === 'zoom') : []
  const z = zoomAt(zs, t)
  const origen = `${50 + z.fx}% ${50 + z.fy}%`
  const zoom = { transformOrigin: origen, transform: `scale(${z.z})` }

  const es = on(P, 'efx') ? P.clips.filter((c) => c.lane === 'efx') : []
  let o: Record<string, any> | null = null
  if (on(P, 'trn'))
    for (const c of P.clips)
      if (c.lane === 'trn') {
        const tf = libFx(P, 'trn', c.style)?.fx
        const r = trnState(tf ? { ...c, trfx: tf } : c, t)
        if (r) {
          o = r
          break
        }
      }
  const tbl = o?.fx ? trfxBlur(o.fx, o.p) * width : 0
  const fx = efxAt(es, t)
  const ec = efxCss(fx, t)
  const tbr = o?.fx ? trfxBright(o.fx, o.p) : 1
  const vf = ((fx.f || '') + (tbr !== 1 ? ` brightness(${tbr.toFixed(3)})` : '') + (tbl > 0.3 ? ` blur(${tbl.toFixed(1)}px)` : '')).trim()

  const video = assets.video
  const capas = P.clips.filter((c) => c.lane === 'frm').concat(P.clips.filter((c) => c.lane === 'txt'))

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      {/* VIDEO */}
      <AbsoluteFill style={zoom}>
        {video && P.video.name ? (
          <Html5Video
            src={video.url}
            muted={!on(P, 'vid')}
            style={{ width: '100%', height: '100%', objectFit: 'cover', filter: vf || 'none', transform: fx.sc > 1 ? `scale(${fx.sc})` : undefined }}
          />
        ) : (
          <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', color: '#444', fontSize: 46, textAlign: 'center', padding: 60, fontFamily: 'Inter, system-ui, sans-serif' }}>
            Carga tu video
            <br />
            en el carril VIDEO
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      {/* EFECTOS encima del video */}
      <AbsoluteFill style={{ pointerEvents: 'none', ...ec.vig }} />
      <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay', ...ec.tmp }} />
      <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay', ...ec.grain }} />
      {ec.ov.map((s: React.CSSProperties, i: number) => (
        <div key={i} style={s} />
      ))}

      {/* FRAMES debajo, TEXTOS encima */}
      <AbsoluteFill style={zoom}>
        {capas.map((c) =>
          !on(P, c.lane) ? null : c.lane === 'txt' ? (
            <Texto key={c.id} c={c} t={t} P={P} />
          ) : (
            <Frame key={c.id} c={c} t={t} P={P} assets={assets} />
          ),
        )}
      </AbsoluteFill>

      {/* TRANSICIÓN */}
      {o?.fx ? (
        <LienzoTransicion fx={o.fx} p={o.p} el={o.el} />
      ) : o ? (
        <div
          style={{
            position: 'absolute',
            background: o.color,
            opacity: o.op,
            left: `${(o.l || 0) * 100}%`,
            top: `${(o.t || 0) * 100}%`,
            width: `${(o.w == null ? 1 : o.w) * 100}%`,
            height: `${(o.h == null ? 1 : o.h) * 100}%`,
          }}
        />
      ) : null}

      {/* AUDIO: SFX y MÚSICA */}
      {P.clips
        .filter((c) => (c.lane === 'sfx' || c.lane === 'mus') && on(P, c.lane) && c.a && assets[c.a])
        .map((c) => (
          <Sequence key={c.id} from={Math.round(c.ts * fps)} durationInFrames={Math.max(1, Math.round((c.te - c.ts) * fps))}>
            <Html5Audio
              src={assets[c.a!]!.url}
              trimBefore={Math.round((c.from || 0) * fps)}
              volume={(f) => Math.max(0, Math.min(1, audVol(c, c.ts + f / fps)))}
            />
          </Sequence>
        ))}
    </AbsoluteFill>
  )
}
