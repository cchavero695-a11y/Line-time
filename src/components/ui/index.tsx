import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Boton({ className = '', activo, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { activo?: boolean }) {
  return (
    <button
      {...p}
      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-none px-3 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[.97] disabled:pointer-events-none disabled:opacity-35 ${
        activo ? 'bg-fg text-bg' : 'text-fg hover:bg-white/8'
      } ${className}`}
    />
  )
}

export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  className = '',
}: {
  opciones: { id: T; nombre: string }[]
  valor: T
  onCambio: (v: T) => void
  className?: string
}) {
  return (
    <div className={`inline-flex rounded-none bg-white/6 p-0.5 ${className}`} role="tablist">
      {opciones.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={o.id === valor}
          onClick={() => onCambio(o.id)}
          className={`h-7 flex-1 whitespace-nowrap rounded-none px-3 text-xs font-medium transition-colors duration-150 ${
            o.id === valor ? 'bg-white/14 text-fg shadow-sm' : 'text-mut hover:text-fg'
          }`}
        >
          {o.nombre}
        </button>
      ))}
    </div>
  )
}

export function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3.5">
      <h3 className="mb-2.5 text-[10px] font-semibold tracking-[.14em] text-mut">{titulo}</h3>
      <div className="grid gap-2.5">{children}</div>
    </section>
  )
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[72px_1fr] items-center gap-2 text-xs">
      <span className="text-mut">{etiqueta}</span>
      {children}
    </label>
  )
}

const claseEntrada =
  'h-7 w-full min-w-0 rounded-none border border-line bg-bg px-2 text-xs text-fg outline-none focus:border-white/40'

export function Numero({
  valor,
  onCambio,
  paso = 0.1,
  min,
  max,
  sufijo,
}: {
  valor: number
  onCambio: (v: number) => void
  paso?: number
  min?: number
  max?: number
  sufijo?: string
}) {
  return (
    <div className="relative">
      <input
        type="number"
        className={`${claseEntrada} tabular-nums ${sufijo ? 'pr-6' : ''}`}
        value={valor}
        step={paso}
        min={min}
        max={max}
        onChange={(e) => {
          const v = e.currentTarget.valueAsNumber
          if (!Number.isNaN(v)) onCambio(v)
        }}
      />
      {sufijo ? <span className="pointer-events-none absolute top-1.5 right-2 text-[11px] text-mut">{sufijo}</span> : null}
    </div>
  )
}

export function Texto({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return <input className={claseEntrada} value={valor} onChange={(e) => onCambio(e.currentTarget.value)} />
}

export function Deslizador({
  valor,
  onCambio,
  min,
  max,
  paso,
}: {
  valor: number
  onCambio: (v: number) => void
  min: number
  max: number
  paso: number
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        className="w-full accent-fg"
        min={min}
        max={max}
        step={paso}
        value={valor}
        onChange={(e) => onCambio(e.currentTarget.valueAsNumber)}
      />
      <span className="w-10 text-right text-[11px] tabular-nums text-mut">{valor}</span>
    </div>
  )
}
