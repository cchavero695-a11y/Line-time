import { Player, type PlayerRef } from '@remotion/player'
import { useEffect, useMemo, useRef } from 'react'
import { aFotogramas } from '../../lib/tiempo'
import { ProjectComposition } from '../../remotion/ProjectComposition'
import { useEditor } from '../../store/editorStore'

export function PlayerPanel() {
  const proyecto = useEditor((s) => s.proyecto)
  const setPlayer = useEditor((s) => s.setPlayer)
  const alAvanzar = useEditor((s) => s.alAvanzar)
  const setReproduciendo = useEditor((s) => s.setReproduciendo)
  const ref = useRef<PlayerRef>(null)

  useEffect(() => {
    const p = ref.current
    if (!p) return
    setPlayer(p)
    const fps = proyecto.fps
    const onFrame = (e: { detail: { frame: number } }) => alAvanzar(e.detail.frame / fps)
    const onPlay = () => setReproduciendo(true)
    const onPause = () => setReproduciendo(false)
    p.addEventListener('frameupdate', onFrame)
    p.addEventListener('seeked', onFrame)
    p.addEventListener('play', onPlay)
    p.addEventListener('pause', onPause)
    p.addEventListener('ended', onPause)
    return () => {
      p.removeEventListener('frameupdate', onFrame)
      p.removeEventListener('seeked', onFrame)
      p.removeEventListener('play', onPlay)
      p.removeEventListener('pause', onPause)
      p.removeEventListener('ended', onPause)
      setPlayer(null)
    }
  }, [proyecto.fps, setPlayer, alAvanzar, setReproduciendo])

  const inputProps = useMemo(() => ({ proyecto }), [proyecto])
  const { w, h } = proyecto.formato

  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center p-4">
      <div
        className="relative h-full max-w-full overflow-hidden rounded-lg shadow-[0_20px_60px_rgba(0,0,0,.5)] ring-1 ring-line"
        style={{ aspectRatio: `${w} / ${h}` }}
      >
        <Player
          ref={ref}
          component={ProjectComposition}
          inputProps={inputProps}
          durationInFrames={Math.max(1, aFotogramas(proyecto.duracion, proyecto.fps))}
          fps={proyecto.fps}
          compositionWidth={w}
          compositionHeight={h}
          style={{ width: '100%', height: '100%' }}
          clickToPlay
          doubleClickToFullscreen
          acknowledgeRemotionLicense
        />
      </div>
    </div>
  )
}
