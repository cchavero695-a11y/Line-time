// Ventana «⬇ Exportar para Remotion», como la del artefacto.
import { useRef, useState } from 'react'
import { useEditor } from '../../store/editorStore'
import { buildRemotion, estilo, prepararExport, remotionDoc, saveBlob, zipBlob } from './exportar.js'

export function ModalExportar({ cerrar }: { cerrar: () => void }) {
  const [msg, setMsg] = useState('')
  const [ta, setTa] = useState<string | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const listo = async () => prepararExport(useEditor.getState().P)

  const zip = async () => {
    try {
      setMsg('Armando el .zip…')
      await listo()
      await saveBlob(await zipBlob(), 'linea-de-tiempo-remotion.zip')
      setMsg('Descarga lista')
    } catch {
      setMsg('No se pudo crear el .zip.')
    }
  }
  const md = async () => {
    try {
      await listo()
      await saveBlob(new Blob([remotionDoc()], { type: 'text/markdown' }), 'linea-de-tiempo-remotion.md')
    } catch {
      setMsg('No se pudo crear el documento.')
    }
  }
  const sty = async () => {
    try {
      await listo()
      await saveBlob(new Blob([estilo(buildRemotion(true).proj)], { type: 'text/markdown' }), 'ESTILO.md')
    } catch {
      setMsg('No se pudo crear ESTILO.md.')
    }
  }
  const copiar = async () => {
    await listo()
    const t = remotionDoc()
    let ok = false
    try {
      await navigator.clipboard.writeText(t)
      ok = true
    } catch {
      setTa(t)
      setTimeout(() => {
        const el = taRef.current
        if (!el) return
        el.focus()
        el.select()
        try {
          ok = document.execCommand('copy')
        } catch {
          /* nada */
        }
        setMsg(ok ? '¡Copiado!' : 'No se pudo copiar solo: selecciona el texto de abajo y cópialo.')
      }, 0)
      return
    }
    setMsg(ok ? '¡Copiado!' : 'No se pudo copiar solo: selecciona el texto de abajo y cópialo.')
  }

  return (
    <div className="modal">
      <div className="box">
        <div className="bar">
          <b>⬇ Exportar para Remotion</b>
          <span className="sp" />
          <button onClick={cerrar}>Cerrar</button>
        </div>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          Lleva TODO: cada pieza de cada carril con sus tiempos, textos, tipografías, tamaños y animaciones, más el proyecto listo para abrir en Remotion.
        </div>
        <button className="primary" onClick={() => void zip()}>
          ⬇ Proyecto completo (.zip)
        </button>
        <button onClick={() => void md()}>⬇ Documento con todo el código (.md)</button>
        <button onClick={() => void sty()}>⬇ Solo la lista de estilo y tiempos (ESTILO.md)</button>
        <button onClick={() => void copiar()}>Copiar el documento</button>
        {ta != null ? (
          <textarea ref={taRef} readOnly value={ta} style={{ width: '100%', minHeight: 120, whiteSpace: 'pre', font: '11px monospace' }} />
        ) : null}
        <div className="msg">{msg}</div>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          Tu video no va dentro del .zip (pesa mucho): cópialo después a la carpeta <b>public</b> con el nombre <b>video.mp4</b>.
        </div>
      </div>
    </div>
  )
}
