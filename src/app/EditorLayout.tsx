import { useEffect, useState } from 'react'
import '../estilos/artefacto.css'
import { CreadorFramesPendiente } from '../features/frames/CreadorFramesPendiente'
import { PanelLateral, borrar } from '../features/panel/PanelLateral'
import { LineaDeTiempo } from '../features/timeline/LineaDeTiempo'
import { ModalExportar } from '../features/exportar/ModalExportar'
import { Recortador } from '../features/broll/Recortador'
import { ModalSubtitulos } from '../features/subtitulos/ModalSubtitulos'
import { restaurarArchivos } from '../store/archivos'
import { useEditor } from '../store/editorStore'
import { BarraSuperior } from './BarraSuperior'
import { PlayerPanel } from '../features/player/PlayerPanel'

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
  const [altoTL, setAltoTL] = useState(() => {
    let v = NaN
    try {
      v = +(localStorage.getItem('linetime_altoTL') || '')
    } catch {
      /* sin guardado */
    }
    return Number.isFinite(v) && v > 0 ? v : Math.round(window.innerHeight * 0.38)
  })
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
        <main className="flex min-h-0 flex-1 flex-col">
          {/* arriba: ajustes a la izquierda y vista previa a la derecha */}
          <div className="flex min-h-0 flex-1 max-[700px]:flex-col">
            <section className="flex min-h-0 shrink-0 flex-col border-r border-[#161616] max-[700px]:max-h-[45vh] max-[700px]:border-r-0">
              <div className="aehd">
                <b>Ajustes</b>
              </div>
              <PanelLateral abrirSubs={() => setSubs(true)} />
            </section>
            <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#1b1b1b] max-[700px]:min-h-[260px]">
              <div className="aehd">
                <b>Composición</b>
                <span className="text-[#8c8c8c]">Principal</span>
              </div>
              <PlayerPanel />
            </section>
          </div>
          <Divisor alto={altoTL} setAlto={setAltoTL} />
          {/* abajo: la línea de tiempo a todo lo ancho */}
          <section className="flex min-h-0 flex-none flex-col bg-[#232323]" style={{ height: altoTL }}>
            <LineaDeTiempo />
          </section>
        </main>
      )}
      {subs ? <ModalSubtitulos cerrar={() => setSubs(false)} /> : null}
      {exp ? <ModalExportar cerrar={() => setExp(false)} /> : null}
      <Recortador />
      {aviso ? <div className="toast">{aviso}</div> : null}
    </div>
  )
}

/** Barra para cambiar la altura de la línea de tiempo arrastrando. */
function Divisor({ alto, setAlto }: { alto: number; setAlto: (v: number) => void }) {
  return (
    <div
      className="divisor"
      title="Arrastra para cambiar el alto de la línea de tiempo"
      onPointerDown={(e) => {
        const y0 = e.clientY,
          h0 = alto
        let h = h0
        const mv = (ev: PointerEvent) => {
          h = Math.round(Math.min(window.innerHeight - 220, Math.max(150, h0 - (ev.clientY - y0))))
          setAlto(h)
        }
        const up = () => {
          window.removeEventListener('pointermove', mv)
          window.removeEventListener('pointerup', up)
          try {
            localStorage.setItem('linetime_altoTL', String(h))
          } catch {
            /* sin guardado */
          }
        }
        window.addEventListener('pointermove', mv)
        window.addEventListener('pointerup', up)
      }}
    />
  )
}
