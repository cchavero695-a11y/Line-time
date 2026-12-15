// Ventana «⬇ Exportar para Remotion», como la del artefacto.
import { useRef, useState } from 'react'
import { useEditor } from '../../store/editorStore'
import { buildRemotion, estilo, prepararExport, remotionDoc, saveBlob, zipBlob } from './exportar.js'
import { promptCompleto, zipPrompt } from './prompt.js'
import { describirEscenas, faltanEscenas } from '../ia/describir'

export function ModalExportar({ cerrar }: { cerrar: () => void }) {
  const [msg, setMsg] = useState('')
  const [ta, setTa] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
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
  /** Antes de armar la guía: Gemini describe los gráficos que todavía no tienen su descripción completa. */
  const describir = async () => {
    if (!faltanEscenas(useEditor.getState().P)) return ''
    const r = await describirEscenas((t) => setMsg(t))
    return r.error ? `Aviso: ${r.error} Los gráficos sin descripción van con «recréalo igual a su referencia».` : ''
  }
  const hayBrolls = useEditor((st) => st.P.clips.some((c) => c.lane === 'brl'))
  const encargo = async (sinBrolls = false) => {
    if (ocupado) return
    setOcupado(true)
    try {
      setMsg('Armando la guía…')
      const aviso = await describir()
      setMsg('Armando la guía…')
      const r = await zipPrompt(useEditor.getState().P, sinBrolls)
      await saveBlob(r.zip, sinBrolls ? 'guia-de-edicion-sin-brolls.zip' : 'guia-de-edicion.zip')
      setMsg(`Descarga lista: la guía + ${r.n} ${r.n === 1 ? 'referencia' : 'referencias'}${r.na ? ` + ${r.na} ${r.na === 1 ? 'archivo de audio o B-roll' : 'archivos de audio y B-roll'}` : ''}${sinBrolls ? '. Sin los B-rolls: pásale los tuyos a la IA, los reconoce por su ficha (nombre, peso y huella)' : ''}. ${aviso}`.trim())
    } catch {
      setMsg('No se pudo crear la guía.')
    } finally {
      setOcupado(false)
    }
  }
  const soloPrompt = async () => {
    if (ocupado) return
    setOcupado(true)
    try {
      const aviso = await describir()
      await saveBlob(new Blob([promptCompleto(useEditor.getState().P)], { type: 'text/markdown' }), 'GUIA-DE-EDICION.md')
      setMsg(aviso || 'Descarga lista.')
    } catch {
      setMsg('No se pudo crear la guía.')
    } finally {
      setOcupado(false)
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
    if (cual === 'prompt') {
      if (ocupado) return
      setOcupado(true)
      try {
        await describir()
      } finally {
        setOcupado(false)
      }
    } else await listo()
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
        <div className="grp" {...(ocupado ? { 'data-ocupado': '1' } : {})}>
          <b>🎬 Guía de edición del video final</b>
          <div className="msg" style={{ color: 'var(--mut)', margin: '6px 0' }}>
            Un documento para Remotion con todo lo que hay que hacer: cada gráfico descrito entero (fondo, elementos, diseño y qué va encima de qué), lo que se anima con sus tiempos y curvas, textos, cámara, transiciones, efectos y audio. Sirve para editar un video, para motion graphics sobre una voz en off o para motion graphics puros. La primera vez Gemini describe cada gráfico (unos segundos).
          </div>
          <button className="primary" style={{ width: '100%', marginBottom: 6 }} disabled={ocupado} onClick={() => void encargo()}>
            ⬇ Guía completa (.zip: guía + referencias + audios + B-rolls)
          </button>
          {hayBrolls && (
            <button style={{ width: '100%', marginBottom: 6 }} disabled={ocupado} onClick={() => void encargo(true)}>
              ⬇ Guía sin los B-rolls (.zip liviano)
            </button>
          )}
          <div className="bt">
            <button style={{ flex: 1 }} disabled={ocupado} onClick={() => void copiar('prompt')}>
              Copiar la guía
            </button>
            <button style={{ flex: 1 }} disabled={ocupado} onClick={() => void soloPrompt()}>
              ⬇ Solo la guía (.md)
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
        <div className="msg" data-informe="1">{msg}</div>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          Tu video no va dentro del .zip (pesa mucho): cópialo después a la carpeta <b>public</b> con el nombre <b>video.mp4</b>.
        </div>
      </div>
    </div>
  )
}
