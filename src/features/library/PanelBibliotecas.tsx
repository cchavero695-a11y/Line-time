import { useState } from 'react'

const SECCIONES = ['Texto', 'Animaciones', 'Objetos', 'Transiciones', 'Efectos', 'Curvas', 'Presets'] as const

export function PanelBibliotecas() {
  const [abierta, setAbierta] = useState<(typeof SECCIONES)[number]>('Texto')
  return (
    <div>
      <div className="flex flex-wrap gap-1 border-b border-line p-3">
        {SECCIONES.map((s) => (
          <button
            key={s}
            onClick={() => setAbierta(s)}
            className={`h-7 rounded-full px-3 text-[11px] font-medium transition-colors ${
              s === abierta ? 'bg-fg text-bg' : 'bg-white/6 text-mut hover:text-fg'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-video rounded-md border border-dashed border-line" />
        ))}
      </div>
      <p className="px-4 pb-4 text-[11px] leading-relaxed text-mut">
        La biblioteca de «{abierta}» se llena en la fase 5, con los presets de tus artefactos.
      </p>
    </div>
  )
}
