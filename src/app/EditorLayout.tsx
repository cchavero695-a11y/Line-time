import { useEffect, useState } from 'react'
import '../estilos/artefacto.css'
import { CreadorFramesPendiente } from '../features/frames/CreadorFramesPendiente'
import { PanelLateral, borrar } from '../features/panel/PanelLateral'
import { LineaDeTiempo } from '../features/timeline/LineaDeTiempo'
import { ModalExportar } from '../features/exportar/ModalExportar'
import { ModalSubtitulos } from '../features/subtitulos/ModalSubtitulos'
import { restaurarArchivos } from '../store/archivos'
import { useEditor } from '../store/editorStore'
import { BarraSuperior } from './BarraSuperior'

// Teclas del artefacto: espacio, Z / Shift+Z, Ctrl+Z, X (volver a Configuración), Supr/Borrar.
function usarTeclas(hayModal: boolean) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement).tagName
      if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || hayModal) return
      const st = useEditor.getState()
      if (st.modo !== 'editor') return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.altKey) {
        e.preventDefault()
        return e.shiftKey ? st.rehacer() : st.deshacer()
      }
      if (!e.ctrlKey && !e.metaKey && k === 'x') {
        if (st.selId && st.NAV.length > 1) st.setNAV([{ t: 'cfg' }])
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selId) {
          e.preventDefault()
          borrar()
        }
      } else if (e.key === ' ') {
        e.preventDefault()
        st.play()
      }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [hayModal])
}

export function EditorLayout() {
  const modo = useEditor((s) => s.modo)
  const aviso = useEditor((s) => s.aviso)
  const [subs, setSubs] = useState(false)
  const [exp, setExp] = useState(false)
  usarTeclas(subs || exp)
  useEffect(() => void restaurarArchivos(), [])

  return (
    <div className="ltapp flex h-full flex-col overflow-hidden">
      <BarraSuperior
        exportar={() => {
          useEditor.getState().pause()
          setExp(true)
        }}
      />
      {modo === 'frames' ? (
        <main className="min-h-0 flex-1">
          <CreadorFramesPendiente />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 max-[900px]:flex-col">
          <PanelLateral abrirSubs={() => setSubs(true)} />
          <section className="flex min-h-0 min-w-0 flex-1 bg-[#050505] max-[900px]:min-h-[320px]">
            <LineaDeTiempo />
          </section>
        </main>
      )}
      {subs ? <ModalSubtitulos cerrar={() => setSubs(false)} /> : null}
      {exp ? <ModalExportar cerrar={() => setExp(false)} /> : null}
      {aviso ? <div className="toast">{aviso}</div> : null}
    </div>
  )
}
