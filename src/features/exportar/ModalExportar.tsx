// Ventana «⬇ Exportar para Remotion», como la del artefacto.
import { useRef, useState } from 'react'
import { useEditor } from '../../store/editorStore'
import { buildRemotion, estilo, prepararExport, remotionDoc, saveBlob, zipBlob } from './exportar.js'
import { promptCompleto, zipPrompt } from './prompt.js'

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
  const encargo = async () => {
    try {
      setMsg('Armando el encargo…')
      const r = await zipPrompt(useEditor.getState().P)
      await saveBlob(r.zip, 'encargo-video.zip')
      setMsg(`Descarga lista: PROMPT.md + ${r.n} ${r.n === 1 ? 'imagen' : 'imágenes'} de referencia.`)
    } catch {
      setMsg('No se pudo crear el encargo.')
    }
  }
  const soloPrompt = async () => {
    try {
      await saveBlob(new Blob([promptCompleto(useEditor.getState().P)], { type: 'text/markdown' }), 'PROMPT.md')
    } catch {
      setMsg('No se pudo crear el prompt.')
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
  const copiar = async (cual: 'prompt' | 'remotion' = 'remotion') => {
    await listo()
    const t = cual === 'prompt' ? promptCompleto(useEditor.getState().P) : remotionDoc()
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
          <b>⬇ Exportar</b>
          <span className="sp" />
          <button onClick={cerrar}>Cerrar</button>
        </div>
        <div className="grp">
          <b>🎬 Encargo para el video final</b>
          <div className="msg" style={{ color: 'var(--mut)', margin: '6px 0' }}>
            La línea de tiempo es el plano. Esto la convierte en una orden completa y exacta (cada tiempo, curva, animación, posición y estilo) para que una IA haga el video profesional desde cero. Las imágenes van solo como referencia.
          </div>
          <button className="primary" style={{ width: '100%', marginBottom: 6 }} onClick={() => void encargo()}>
            ⬇ Encargo completo (.zip: prompt + referencias)
          </button>
          <div className="bt">
            <button style={{ flex: 1 }} onClick={() => void copiar('prompt')}>
              Copiar el prompt
            </button>
            <button style={{ flex: 1 }} onClick={() => void soloPrompt()}>
              ⬇ Solo el prompt (.md)
            </button>
          </div>
        </div>
        <div className="grp">
          <b>Borrador en Remotion (lo que se ve en la línea, tal cual)</b>
          <button style={{ width: '100%', margin: '6px 0' }} onClick={() => void zip()}>
            ⬇ Proyecto borrador (.zip)
          </button>
          <button style={{ width: '100%', marginBottom: 6 }} onClick={() => void md()}>⬇ Documento con todo el código (.md)</button>
          <button style={{ width: '100%', marginBottom: 6 }} onClick={() => void sty()}>⬇ Solo la lista de estilo y tiempos (ESTILO.md)</button>
          <button style={{ width: '100%' }} onClick={() => void copiar()}>Copiar el documento</button>
        </div>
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
