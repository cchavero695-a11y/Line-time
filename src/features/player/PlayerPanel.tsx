import { Player, type PlayerRef } from '@remotion/player'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { ProjectComposition } from '../../remotion/ProjectComposition'
import { ASSET, alCambiarArchivos, versionArchivos } from '../../store/archivos'
import { useEditor } from '../../store/editorStore'

export function PlayerPanel({ compacto }: { compacto?: boolean }) {
  const P = useEditor((s) => s.P)
  const { setPlayer, alAvanzar, setPlaying } = useEditor.getState()
  const ref = useRef<PlayerRef>(null)
  const vArch = useSyncExternalStore(alCambiarArchivos, versionArchivos)

  useEffect(() => {
    const p = ref.current
    if (!p) return
    setPlayer(p)
    const fps = P.fps
    const onFrame = (e: { detail: { frame: number } }) => alAvanzar(e.detail.frame / fps)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    p.addEventListener('frameupdate', onFrame)
    p.addEventListener('seeked', onFrame)
    p.addEventListener('play', onPlay)
    p.addEventListener('pause', onPause)
    p.addEventListener('ended', onPause)
    const t = useEditor.getState().T
    p.seekTo(Math.round(t * fps))
    return () => {
      p.removeEventListener('frameupdate', onFrame)
      p.removeEventListener('seeked', onFrame)
      p.removeEventListener('play', onPlay)
      p.removeEventListener('pause', onPause)
      p.removeEventListener('ended', onPause)
      setPlayer(null)
    }
  }, [P.fps, setPlayer, alAvanzar, setPlaying])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inputProps = useMemo(() => ({ P, assets: { ...ASSET } }), [P, vArch])

  return (
    <div
      className={`flex w-full items-center justify-center ${compacto ? 'h-[300px] p-2' : 'min-h-0 flex-1 p-4'}`}
      style={{ containerType: 'size' }}
    >
      <div
        className="relative overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,.55)] ring-1 ring-black/60"
        style={{ aspectRatio: `${P.w} / ${P.h}`, width: `min(100cqw, calc(100cqh * ${P.w / P.h}))` }}
      >
        <Player
          ref={ref}
          component={ProjectComposition}
          inputProps={inputProps}
          durationInFrames={Math.max(1, Math.round(P.dur * P.fps))}
          fps={P.fps}
          compositionWidth={P.w}
          compositionHeight={P.h}
          style={{ width: '100%', height: '100%' }}
          acknowledgeRemotionLicense
        />
      </div>
    </div>
  )
}
