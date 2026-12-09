import { useEffect } from 'react'
import { Segmentado } from '../components/ui'
import { CreadorFramesPendiente } from '../features/frames/CreadorFramesPendiente'
import { PanelBibliotecas } from '../features/library/PanelBibliotecas'
import { PlayerPanel } from '../features/player/PlayerPanel'
import { PanelPropiedades } from '../features/properties/PanelPropiedades'
import { LineaDeTiempo } from '../features/timeline/LineaDeTiempo'
import { useEditor } from '../store/editorStore'
import { BarraSuperior } from './BarraSuperior'

function usarAtajos() {
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select')) return
      if (e.code === 'Space') {
        e.preventDefault()
        useEditor.getState().alternarReproduccion()
      }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [])
}

export function EditorLayout() {
  const modo = useEditor((s) => s.modo)
  const pestana = useEditor((s) => s.pestana)
  const setPestana = useEditor((s) => s.setPestana)
  usarAtajos()

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <BarraSuperior />
      {modo === 'frames' ? (
        <main className="min-h-0 flex-1">
          <CreadorFramesPendiente />
        </main>
      ) : (
        <>
          <div className="flex min-h-0 flex-1">
            {/* UN solo panel lateral, como en el artefacto */}
            <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-panel">
              <div className="border-b border-line p-3">
                <Segmentado
                  className="w-full"
                  valor={pestana}
                  onCambio={setPestana}
                  opciones={[
                    { id: 'propiedades', nombre: 'Propiedades' },
                    { id: 'bibliotecas', nombre: 'Bibliotecas' },
                  ]}
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {pestana === 'propiedades' ? <PanelPropiedades /> : <PanelBibliotecas />}
              </div>
            </aside>
            <main className="min-w-0 flex-1">
              <PlayerPanel />
            </main>
          </div>
          <LineaDeTiempo />
        </>
      )}
    </div>
  )
}
