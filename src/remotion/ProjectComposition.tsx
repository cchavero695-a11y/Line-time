/* eslint-disable @typescript-eslint/no-explicit-any */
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
  lineTip,
} from '../engine/motor.js'
import { pcStates, pcZ } from '../features/frames/piezas.js'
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

/** Una línea o flecha separada: se dibuja de a poco si la animación lo pide (pcExtras del artefacto). */
function svgPieza(p: any, dr: number, dot: boolean) {
  if (dr == null || dr < 0) return p.svg as string
  let s = String(p.svg).replace('<path ', `<path pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - dr).toFixed(4)}" `)
  if (dr < 0.98) s = s.split('<polygon ').join('<polygon opacity="0" ')
  if (dot && dr < 1) {
    const tip = lineTip(p.lp, dr)
    const m = /stroke="([^"]+)" stroke-width="([0-9.]+)"/.exec(p.svg)
    if (tip) s += `<circle cx="${tip[0]}" cy="${tip[1]}" r="${((m ? +m[2]! : 3) * 1.7).toFixed(1)}" fill="${m ? m[1] : '#888'}"/>`
  }
  return s
}

function Frame({ c, t, P, assets }: { c: Clip; t: number; P: Proyecto; assets: Record<string, Archivo> }) {
  const st = animState(c, t, P.dur)
  const a = c.a ? assets[c.a] : undefined
  if (!st.vis || !a) return null
  const w = c.w ?? P.w
  const ps = (c.pcs && c.pcs.length ? pcStates({ ...c, w }, t, P, assets) : []) as [any, any][]
  const solo = ps.length > 0 && c.pm === 'only'
  const fondo = ps.length && c.pm !== 'only' && c.ab && assets[c.ab as string] ? assets[c.ab as string]! : a
  const sc = (c.s as number) || 1
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transformOrigin: '0 0',
        // se dibuja a su tamaño FINAL (ancho × escala): agrandar con transform hace que Safari la vea borrosa
        width: w * sc,
        height: a.w && a.h ? (w * sc * a.h) / a.w : undefined,
        transform: `translate(${(c.x ?? 0) + st.dx}px,${(c.y ?? 0) + st.dy}px) scale(${st.sc}) translate(-50%,-50%)`,
        opacity: Math.min(1, Math.max(0, (c.o ?? 1) * st.o)),
      }}
    >
      {solo ? null : <img src={fondo.url} draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />}
      {/* piezas del frame (pcStates + frmFill del artefacto) */}
      {ps.map(([p, s]) => {
        if (!s.vis) return null
        const caja: React.CSSProperties = {
          position: 'absolute',
          zIndex: pcZ(p),
          left: `${p.bb[0] * 100}%`,
          top: `${p.bb[1] * 100}%`,
          width: `${p.bb[2] * 100}%`,
          height: `${p.bb[3] * 100}%`,
          transformOrigin: `${s.ox == null ? 50 : s.ox * 100}% ${s.oy == null ? 50 : s.oy * 100}%`,
          transform: `translate(${s.dx}px,${s.dy}px) scale(${s.sx == null ? s.sc : s.sx},${s.sy == null ? s.sc : s.sy})`,
          opacity: Math.min(1, Math.max(0, (p.o == null ? 1 : p.o) * s.o)),
          filter: s.bl > 0.3 ? `blur(${s.bl.toFixed(1)}px)` : undefined,
          pointerEvents: 'none',
        }
        if (p.kind !== 'img')
          return (
            <div key={p.id} style={caja}>
              <svg
                viewBox={p.vb.join(' ')}
                preserveAspectRatio="none"
                style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                dangerouslySetInnerHTML={{ __html: svgPieza(p, s.dr, !!s.dot) }}
              />
            </div>
          )
        const im = p.a ? assets[p.a] : undefined
        if (!im) return null
        if (s.dr >= 0 && s.dr < 1) caja.clipPath = `inset(0 ${((1 - s.dr) * 100).toFixed(2)}% 0 0)`
        return (
          <div key={p.id} style={caja}>
            <img src={im.url} draggable={false} style={{ display: 'block', width: '100%', height: '100%' }} />
            {s.w > 0.002 && s.wf ? (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  opacity: +s.w.toFixed(3),
                  background: s.wf.c === 'avg' ? p.avg || '#888' : `linear-gradient(135deg,${s.wf.c1},${s.wf.c2})`,
                  WebkitMaskImage: `url(${im.url})`,
                  maskImage: `url(${im.url})`,
                  WebkitMaskSize: '100% 100%',
                  maskSize: '100% 100%',
                }}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

/** B-roll: imagen o video encima del video principal, centrado; escala 1 = entero dentro del cuadro. */
function Broll({ c, t, P, assets, filtro }: { c: Clip; t: number; P: Proyecto; assets: Record<string, Archivo>; filtro: string }) {
  const { fps } = useVideoConfig()
  const a = c.a ? assets[c.a] : undefined
  if (!a || !a.w || !a.h) return null
  const base = Math.min(P.w, (P.h * a.w) / a.h)
  const W = base * ((c.s as number) || 1),
    H = (W * a.h) / a.w
  const caja: React.CSSProperties = {
    position: 'absolute',
    left: P.w / 2 - W / 2 + ((c.x as number) || 0),
    top: P.h / 2 - H / 2 + ((c.y as number) || 0),
    width: W,
    height: H,
    display: 'block',
    filter: filtro || undefined,
    maxWidth: 'none',
  }
  if (a.kind !== 'video') return t >= c.ts && t < c.te ? <img src={a.url} draggable={false} style={caja} /> : null
  // el video se prepara 1 s antes para que no aparezca en negro
  return (
    <Sequence from={Math.round(c.ts * fps)} durationInFrames={Math.max(1, Math.round((c.te - c.ts) * fps))} premountFor={fps}>
      <Html5Video src={a.url} trimBefore={Math.round(((c.from as number) || 0) * fps)} volume={Math.max(0, Math.min(1, (c.vol as number) ?? 1))} style={caja} />
    </Sequence>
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
        {/* B-ROLL encima del video principal (con su mismo zoom y color) */}
        {on(P, 'brl')
          ? P.clips
              .filter((c) => c.lane === 'brl')
              .map((c) => <Broll key={c.id} c={c} t={t} P={P} assets={assets} filtro={vf} />)
          : null}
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
