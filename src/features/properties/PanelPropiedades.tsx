import { Campo, Deslizador, Grupo, Numero, Texto } from '../../components/ui'
import { CARRILES } from '../../model/proyecto'
import { redondear } from '../../lib/tiempo'
import { useClipSeleccionado, useEditor } from '../../store/editorStore'

export function PanelPropiedades() {
  const clip = useClipSeleccionado()
  const { actualizarClip, moverClip, setModo } = useEditor.getState()

  if (!clip) {
    return (
      <div className="px-5 py-10 text-center text-xs leading-relaxed text-mut">
        Toca un clip en la línea de tiempo
        <br />
        para ver y cambiar sus ajustes.
      </div>
    )
  }

  const carril = CARRILES.find((c) => c.id === clip.carril)!

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span
          className="rounded px-1.5 py-0.5 text-[9px] font-bold tracking-[.12em] text-bg"
          style={{ background: carril.color }}
        >
          {carril.nombre}
        </span>
        <input
          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-fg outline-none"
          value={clip.nombre}
          onChange={(e) => actualizarClip(clip.id, { nombre: e.currentTarget.value })}
        />
      </div>

      <Grupo titulo="TIEMPO">
        <Campo etiqueta="Entra">
          <Numero valor={clip.ts} sufijo="s" onCambio={(v) => moverClip(clip.id, v, clip.te)} />
        </Campo>
        <Campo etiqueta="Sale">
          <Numero valor={clip.te} sufijo="s" onCambio={(v) => moverClip(clip.id, clip.ts, v)} />
        </Campo>
        <Campo etiqueta="Dura">
          <span className="text-xs tabular-nums text-mut">{redondear(clip.te - clip.ts)} s</span>
        </Campo>
      </Grupo>

      {clip.carril === 'txt' ? (
        <Grupo titulo="TEXTO">
          <Campo etiqueta="Dice">
            <Texto valor={clip.texto} onCambio={(v) => actualizarClip(clip.id, { texto: v, nombre: v })} />
          </Campo>
          <Campo etiqueta="Tamaño">
            <Deslizador valor={clip.tamano} min={24} max={260} paso={2} onCambio={(v) => actualizarClip(clip.id, { tamano: v })} />
          </Campo>
          <Campo etiqueta="Color">
            <input
              type="color"
              className="h-7 w-full cursor-pointer rounded-md border border-line bg-bg"
              value={clip.color}
              onChange={(e) => actualizarClip(clip.id, { color: e.currentTarget.value })}
            />
          </Campo>
        </Grupo>
      ) : null}

      {clip.carril === 'zoom' ? (
        <Grupo titulo="ZOOM">
          <Campo etiqueta="Empieza">
            <Deslizador valor={clip.z0} min={0.5} max={3} paso={0.05} onCambio={(v) => actualizarClip(clip.id, { z0: v })} />
          </Campo>
          <Campo etiqueta="Termina">
            <Deslizador valor={clip.z1} min={0.5} max={3} paso={0.05} onCambio={(v) => actualizarClip(clip.id, { z1: v })} />
          </Campo>
        </Grupo>
      ) : null}

      {clip.carril === 'sfx' || clip.carril === 'mus' ? (
        <Grupo titulo="AUDIO">
          <Campo etiqueta="Volumen">
            <Deslizador valor={clip.volumen} min={0} max={1} paso={0.05} onCambio={(v) => actualizarClip(clip.id, { volumen: v })} />
          </Campo>
        </Grupo>
      ) : null}

      {clip.carril === 'frm' ? (
        <Grupo titulo="CONTENIDO DEL FRAME">
          <button
            onClick={() => setModo('frames')}
            className="h-8 rounded-md border border-line text-xs text-fg transition-colors hover:bg-white/6"
          >
            Abrir en el creador de frames →
          </button>
        </Grupo>
      ) : null}

      <p className="px-4 py-4 text-[11px] leading-relaxed text-mut">
        Animaciones, curvas y efectos llegan en la fase 2.
      </p>
    </div>
  )
}
