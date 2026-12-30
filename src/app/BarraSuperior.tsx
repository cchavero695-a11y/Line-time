import { FORMATOS, FPS_OPCIONES } from '../model/proyecto'
import { fmt } from '../lib/nombres'
import { useEditor } from '../store/editorStore'
import { Logo } from '../components/Logo'
import { BotonVoz } from '../features/voz/BotonVoz'

// Barra superior del artefacto + el cambio de modo Editor / Creador de frames.
export function BarraSuperior({ exportar }: { exportar: () => void }) {
  const modo = useEditor((s) => s.modo)
  const T = useEditor((s) => s.T)
  const playing = useEditor((s) => s.playing)
  const P = useEditor((s) => s.P)
  const hi = useEditor((s) => s.hi)
  const n = useEditor((s) => s.hist.length)
  const pps = useEditor((s) => s.pps)
  const st = useEditor.getState()

  return (
    <header className="ltcard flex flex-none flex-wrap items-center gap-2 px-3 py-2" style={{ overflow: 'visible' }}>
      <span className="mr-1 flex items-center gap-2 text-sm font-semibold">
        <Logo size={24} />
        Line-time
      </span>
      <div className="mr-1 inline-flex rounded-none border border-[#2a2a2e] bg-[#111113] p-0.5">
        {(
          [
            ['editor', 'Editor'],
            ['frames', 'Creador de frames'],
          ] as const
        ).map(([id, nm]) => (
          <button
            key={id}
            onClick={() => st.setModo(id)}
            style={{ border: 0, padding: '5px 12px', borderRadius: 0, whiteSpace: 'nowrap', background: modo === id ? '#ffffff' : 'transparent', color: modo === id ? '#0b0b0c' : '#8e8e8e', boxShadow: modo === id ? '0 0 14px rgba(255,255,255,.25)' : 'none', fontWeight: modo === id ? 600 : 500 }}
          >
            {nm}
          </button>
        ))}
      </div>
      {/* la voz va fuera del cambio de pestaña: así funciona en las dos y no se apaga al cambiar */}
      <BotonVoz />
      {modo === 'editor' ? (
        <>
          <button title="Deshacer" disabled={hi <= 0} onClick={st.deshacer}>
            ↶
          </button>
          <button title="Rehacer" disabled={hi >= n - 1} onClick={st.rehacer}>
            ↷
          </button>
          <button className="primary" title="Reproducir" onClick={st.play}>
            {playing ? '⏸' : '▶'}
          </button>
          <span className="min-w-[118px] font-mono text-[13px] text-white">
            {fmt(T)} / {fmt(P.dur)}
          </span>
          <span className="flex-1" />
          <label className="flex items-center gap-1 text-xs text-[#8e8e8e]">
            Dura
            <input
              type="number"
              min={1}
              max={3600}
              step={0.5}
              style={{ width: 62 }}
              value={P.dur}
              onChange={(e) => {
                const v = parseFloat(e.currentTarget.value)
                if (!Number.isFinite(v)) return
                st.cambiar((p) => void (p.dur = Math.min(3600, Math.max(1, v))), { ya: true })
                if (useEditor.getState().T > v) st.irA(v)
              }}
            />
            s
          </label>
          <select value={P.fps} onChange={(e) => st.cambiar((p) => void (p.fps = parseInt(e.currentTarget.value) || 30), { ya: true })}>
            {FPS_OPCIONES.map((f) => (
              <option key={f} value={f}>
                {f} fps
              </option>
            ))}
          </select>
          <select
            value={`${P.w}x${P.h}`}
            onChange={(e) => {
              const [w, h] = e.currentTarget.value.split('x').map(Number)
              st.cambiar((p) => ((p.w = w!), (p.h = h!)), { ya: true })
            }}
          >
            {FORMATOS.map((f) => (
              <option key={f.id} value={`${f.w}x${f.h}`}>
                {f.id}
              </option>
            ))}
          </select>
          <button onClick={() => st.setPps(Math.max(8, Math.round(pps / 1.4)))}>−</button>
          <button onClick={() => st.setPps(Math.min(400, Math.round(pps * 1.4)))}>＋</button>
          <button className="primary" onClick={exportar}>
            ⬇ Exportar
          </button>
        </>
      ) : null}
    </header>
  )
}
