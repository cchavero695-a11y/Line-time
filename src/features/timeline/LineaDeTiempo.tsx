import { Timeline, type TimelineState } from '@xzdarcy/react-timeline-editor'
import type { TimelineRow } from '@xzdarcy/timeline-engine'
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css'
import { useEffect, useMemo, useRef } from 'react'
import { CARRILES } from '../../model/proyecto'
import { useEditor } from '../../store/editorStore'
import './lineaDeTiempo.css'

const ALTO_FILA = 34
const ALTO_REGLA = 32 + 10 // regla de la librería + su margen

const colorDe = Object.fromEntries(CARRILES.map((c) => [c.id, c.color])) as Record<string, string>
const efectos = Object.fromEntries(CARRILES.map((c) => [c.id, { id: c.id, name: c.nombre }]))

export function LineaDeTiempo() {
  const clips = useEditor((s) => s.proyecto.clips)
  const duracion = useEditor((s) => s.proyecto.duracion)
  const seleccion = useEditor((s) => s.seleccion)
  const tiempo = useEditor((s) => s.tiempo)
  const zoomLinea = useEditor((s) => s.zoomLinea)
  const { seleccionar, moverClip, irA } = useEditor.getState()
  const ref = useRef<TimelineState>(null)

  const filas: TimelineRow[] = useMemo(
    () =>
      CARRILES.map((carril) => ({
        id: carril.id,
        actions: clips
          .filter((c) => c.carril === carril.id)
          .map((c) => ({
            id: c.id,
            start: c.ts,
            end: c.te,
            effectId: carril.id,
            selected: c.id === seleccion,
            maxEnd: duracion,
          })),
      })),
    [clips, seleccion, duracion],
  )

  const nombres = useMemo(() => Object.fromEntries(clips.map((c) => [c.id, c.nombre])), [clips])

  // el cabezal de la librería sigue al reproductor
  useEffect(() => {
    ref.current?.setTime(tiempo)
  }, [tiempo])

  return (
    <div className="lt-linea flex min-h-0 border-t border-line bg-panel">
      {/* columna de nombres de carril (la librería no la trae) */}
      <div className="w-28 shrink-0 border-r border-line">
        <div style={{ height: ALTO_REGLA }} />
        {CARRILES.map((c) => (
          <div
            key={c.id}
            className="flex items-center gap-2 px-3 text-[10px] font-semibold tracking-[.12em] text-mut"
            style={{ height: ALTO_FILA }}
          >
            <span className="size-2 rounded-full" style={{ background: c.color }} />
            {c.nombre}
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <Timeline
          ref={ref}
          editorData={filas}
          effects={efectos}
          scale={1}
          scaleSplitCount={10}
          scaleWidth={zoomLinea}
          startLeft={12}
          rowHeight={ALTO_FILA}
          minScaleCount={Math.ceil(duracion)}
          maxScaleCount={Math.ceil(duracion)}
          autoScroll
          dragLine
          gridSnap
          style={{ width: '100%', height: ALTO_REGLA + ALTO_FILA * CARRILES.length + 14 }}
          onChange={(datos) => {
            for (const fila of datos)
              for (const a of fila.actions) {
                const c = clips.find((x) => x.id === a.id)
                if (c && (c.ts !== a.start || c.te !== a.end)) moverClip(a.id, a.start, a.end)
              }
            return false
          }}
          onClickActionOnly={(_e, { action }) => seleccionar(action.id)}
          onActionMoveStart={({ action }) => seleccionar(action.id)}
          onActionResizeStart={({ action }) => seleccionar(action.id)}
          onClickTimeArea={(t) => {
            irA(t)
            return undefined
          }}
          onCursorDrag={(t) => irA(t)}
          getScaleRender={(s) => <span>{s}s</span>}
          getActionRender={(action) => (
            <div
              className="lt-clip"
              data-sel={action.selected ? '' : undefined}
              style={{ '--c': colorDe[action.effectId] } as React.CSSProperties}
            >
              <span className="truncate">{nombres[action.id]}</span>
            </div>
          )}
        />
      </div>
    </div>
  )
}
