import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Clip, ClipTexto, ClipZoom, Proyecto } from '../model/proyecto'

// La misma composición sirve de vista previa (Player) y, más adelante, de exportación.
// Fase 1: piezas de muestra para ver la línea de tiempo moviendo cosas de verdad.

export type CompositionProps = { proyecto: Proyecto }

const activos = (clips: Clip[], t: number) => clips.filter((c) => t >= c.ts && t < c.te)

function progreso(c: Clip, t: number) {
  return Math.min(1, Math.max(0, (t - c.ts) / Math.max(0.0001, c.te - c.ts)))
}

/** entrada y salida suaves de 0.35 s */
function opacidadEntradaSalida(c: Clip, t: number) {
  const d = Math.min(0.35, (c.te - c.ts) / 2)
  return interpolate(t, [c.ts, c.ts + d, c.te - d, c.te], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
}

function Texto({ c, t }: { c: ClipTexto; t: number }) {
  const op = opacidadEntradaSalida(c, t)
  const entra = interpolate(t, [c.ts, c.ts + 0.5], [40, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  })
  const desenfoque = interpolate(t, [c.ts, c.ts + 0.4], [12, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 8%' }}>
      <div
        style={{
          opacity: op,
          transform: `translateY(${entra}px)`,
          filter: `blur(${desenfoque}px)`,
          color: c.color,
          fontSize: c.tamano,
          fontWeight: 700,
          letterSpacing: '-0.03em',
          lineHeight: 1.05,
          textAlign: 'center',
          fontFamily: 'Inter, system-ui, sans-serif',
          textShadow: '0 8px 40px rgba(0,0,0,.45)',
        }}
      >
        {c.texto}
      </div>
    </AbsoluteFill>
  )
}

function FrameMuestra({ c, t }: { c: Clip; t: number }) {
  const op = opacidadEntradaSalida(c, t)
  const esc = interpolate(t, [c.ts, c.ts + 0.5], [0.85, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
  })
  const n = Math.round(interpolate(t, [c.ts + 0.3, c.te - 0.5], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: '18%' }}>
      <div
        style={{
          opacity: op,
          transform: `scale(${esc})`,
          width: '62%',
          borderRadius: 48,
          padding: '44px 52px',
          background: 'rgba(255,255,255,.14)',
          border: '1.5px solid rgba(255,255,255,.35)',
          backdropFilter: 'blur(24px)',
          boxShadow: '0 30px 80px rgba(0,0,0,.35)',
          color: '#fff',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div style={{ fontSize: 40, opacity: 0.75 }}>Analysis</div>
        <div style={{ fontSize: 150, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1 }}>{n}</div>
        <div style={{ height: 14, borderRadius: 7, background: 'rgba(255,255,255,.2)', marginTop: 24 }}>
          <div style={{ width: `${n}%`, height: '100%', borderRadius: 7, background: '#fff' }} />
        </div>
      </div>
    </AbsoluteFill>
  )
}

function escalaZoom(clips: ClipZoom[], t: number) {
  let esc = 1
  for (const z of clips) {
    if (t < z.ts) continue
    const p = t >= z.te ? 1 : Easing.bezier(0.65, 0, 0.35, 1)(progreso(z, t))
    // el zoom se queda aplicado hasta el siguiente cambio (como en el artefacto)
    esc = z.z0 + (z.z1 - z.z0) * p
  }
  return esc
}

export function ProjectComposition({ proyecto }: CompositionProps) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const clips = proyecto.clips
  const ahora = activos(clips, t)

  const zooms = clips.filter((c): c is ClipZoom => c.carril === 'zoom').sort((a, b) => a.ts - b.ts)
  const escala = escalaZoom(zooms, t)
  const hayVideo = ahora.some((c) => c.carril === 'vid')
  const vineta = ahora.some((c) => c.carril === 'efx')
  const flash = ahora.find((c) => c.carril === 'trn')
  const opFlash = flash ? interpolate(progreso(flash, t), [0, 0.3, 1], [0, 1, 0]) : 0

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      {/* VIDEO: fondo de muestra hasta que se suba un video real (fase 2) */}
      <AbsoluteFill style={{ transform: `scale(${escala})` }}>
        {hayVideo ? (
          <AbsoluteFill
            style={{
              background: `radial-gradient(120% 80% at ${30 + 20 * Math.sin(t / 3)}% 20%, #5b6f86 0%, #2a3442 45%, #101418 100%)`,
            }}
          >
            <AbsoluteFill
              style={{
                justifyContent: 'center',
                alignItems: 'center',
                color: 'rgba(255,255,255,.12)',
                fontSize: 48,
                fontFamily: 'Inter, system-ui, sans-serif',
                letterSpacing: '.2em',
              }}
            >
              TU VIDEO AQUÍ
            </AbsoluteFill>
          </AbsoluteFill>
        ) : null}
        {ahora.filter((c) => c.carril === 'frm').map((c) => <FrameMuestra key={c.id} c={c} t={t} />)}
        {ahora
          .filter((c): c is ClipTexto => c.carril === 'txt')
          .map((c) => <Texto key={c.id} c={c} t={t} />)}
      </AbsoluteFill>
      {vineta ? (
        <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.7) 100%)' }} />
      ) : null}
      {opFlash > 0 ? <AbsoluteFill style={{ background: '#fff', opacity: opFlash }} /> : null}
    </AbsoluteFill>
  )
}
