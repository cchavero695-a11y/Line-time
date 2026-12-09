import { useEditor } from '../../store/editorStore'

export function CreadorFramesPendiente() {
  const setModo = useEditor((s) => s.setModo)
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl border border-line bg-panel text-2xl">◱</div>
        <h2 className="text-lg font-semibold tracking-tight">Creador de frames</h2>
        <p className="mt-2 text-sm leading-relaxed text-mut">
          Aquí vivirá la versión mejorada de tu artefacto «Previz 3D»: capas en 3D, piezas, referencias con IA y
          guardar el frame en la biblioteca. Se construye en la fase 3.
        </p>
        <button
          onClick={() => setModo('editor')}
          className="mt-6 h-9 rounded-md bg-fg px-4 text-xs font-medium text-bg transition-transform active:scale-[.97]"
        >
          Volver al editor
        </button>
      </div>
    </div>
  )
}
