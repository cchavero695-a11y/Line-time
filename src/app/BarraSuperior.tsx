import { Boton, Segmentado } from '../components/ui'
import { FORMATOS, FPS_OPCIONES } from '../model/proyecto'
import { formatoTiempo } from '../lib/tiempo'
import { useEditor } from '../store/editorStore'

const claseSelect =
  'h-8 rounded-md border border-line bg-panel px-2 text-xs text-fg outline-none hover:border-white/25 focus:border-white/40'

export function BarraSuperior() {
  const modo = useEditor((s) => s.modo)
  const tiempo = useEditor((s) => s.tiempo)
  const reproduciendo = useEditor((s) => s.reproduciendo)
  const proyecto = useEditor((s) => s.proyecto)
  const { setModo, alternarReproduccion, setFormato, setFps, setDuracion, acercarLinea } = useEditor.getState()

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <div className="flex items-center gap-2 pr-2">
        <span className="grid size-6 place-items-center rounded-md bg-fg text-[11px] font-black text-bg">L</span>
        <span className="text-sm font-semibold tracking-tight">Line-time</span>
      </div>

      <Segmentado
        className="w-72"
        valor={modo}
        onCambio={setModo}
        opciones={[
          { id: 'editor', nombre: 'Editor' },
          { id: 'frames', nombre: 'Creador de frames' },
        ]}
      />

      <div className="flex items-center gap-0.5">
        <Boton disabled title="Deshacer (fase 2)" aria-label="Deshacer">↶</Boton>
        <Boton disabled title="Rehacer (fase 2)" aria-label="Rehacer">↷</Boton>
      </div>

      {modo === 'editor' ? (
        <>
          <div className="mx-auto flex items-center gap-2">
            <Boton
              onClick={alternarReproduccion}
              aria-label={reproduciendo ? 'Pausar' : 'Reproducir'}
              className="w-9 bg-white/8"
            >
              {reproduciendo ? '❚❚' : '▶'}
            </Boton>
            <span className="w-28 text-xs tabular-nums text-mut">
              <span className="text-fg">{formatoTiempo(tiempo)}</span> / {formatoTiempo(proyecto.duracion)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              className={claseSelect}
              aria-label="Formato"
              value={proyecto.formato.id}
              onChange={(e) => setFormato(FORMATOS.find((f) => f.id === e.currentTarget.value)!)}
            >
              {FORMATOS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id}
                </option>
              ))}
            </select>
            <select
              className={claseSelect}
              aria-label="Fotogramas por segundo"
              value={proyecto.fps}
              onChange={(e) => setFps(Number(e.currentTarget.value))}
            >
              {FPS_OPCIONES.map((f) => (
                <option key={f} value={f}>
                  {f} fps
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-xs text-mut">
              Dura
              <input
                type="number"
                className={`${claseSelect} w-16 tabular-nums`}
                value={proyecto.duracion}
                min={1}
                step={1}
                onChange={(e) => {
                  const v = e.currentTarget.valueAsNumber
                  if (!Number.isNaN(v)) setDuracion(v)
                }}
              />
              s
            </label>
            <div className="flex items-center">
              <Boton onClick={() => acercarLinea(1 / 1.25)} aria-label="Alejar línea de tiempo">−</Boton>
              <Boton onClick={() => acercarLinea(1.25)} aria-label="Acercar línea de tiempo">+</Boton>
            </div>
            <Boton disabled className="bg-white/8" title="Exportar a Remotion (fase 5)">
              Exportar
            </Boton>
          </div>
        </>
      ) : (
        <div className="ml-auto" />
      )}
    </header>
  )
}
