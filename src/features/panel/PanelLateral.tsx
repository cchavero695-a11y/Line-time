// Panel lateral único (como el artefacto): tabla de carriles, vista previa y pantallas de configuración.
import { useSyncExternalStore } from 'react'
import { sn } from '../../engine/motor.js'
import type { Lane } from '../../model/proyecto'
import { COLOR_CARRIL, LANES, LN } from '../../model/proyecto'
import { ASSET, alCambiarArchivos, leerAudio, leerBroll, leerPng, quitarArchivo, versionArchivos } from '../../store/archivos'
import { recortar } from '../broll/Recortador'
import { CONSEJO_CALIDAD, medidasBroll } from '../../model/encuadre'
import { carrilEncendido, clipActual, useEditor } from '../../store/editorStore'
import { nombreClip } from '../../lib/nombres'
import { ajustarALaVoz } from '../subtitulos/subtitulos'
import { asegurarDentro } from './campos'
import { PantallaActual, TITLES, hasSubs } from './Pantallas'

export function PanelLateral({ abrirSubs }: { abrirSubs: () => void }) {
  const c = useEditor(clipActual)
  const NAV = useEditor((s) => s.NAV)
  const enCfg = !!c && NAV.length > 0
  const s = NAV[NAV.length - 1]
  const st = useEditor.getState()

  return (
    <aside className="flex min-h-0 w-[360px] flex-1 flex-col overscroll-contain pb-10 gap-2.5 overflow-y-auto bg-transparent p-2.5 max-[700px]:w-auto">
      {enCfg && c && s ? (
        <>
          <div>
            <div className="navbar">
              <button onClick={() => st.setNAV(NAV.slice(0, -1))}>← Atrás</button>
              {NAV.length > 2 ? (
                <button title="Volver al inicio de este elemento (tecla X)" onClick={() => st.setNAV([{ t: 'cfg' }])}>
                  ⌂ Inicio
                </button>
              ) : null}
              <span className="ttl">{s.t === 'cfg' ? '' : TITLES[s.t]}</span>
              {s.t === 'cfg' ? (
                <>
                  <span className="tag" style={{ ['--lc' as string]: COLOR_CARRIL[c.lane] }}>{LN[c.lane]}</span>
                  <button title="Duplicar" onClick={() => duplicar()}>
                    ⧉
                  </button>
                  <button title="Eliminar" onClick={() => borrar()}>
                    🗑
                  </button>
                </>
              ) : null}
            </div>
            {s.t === 'cfg' ? (
              <div className="msg mut" style={{ margin: '-4px 0 8px' }}>
                {nombreClip(c)}
              </div>
            ) : null}
            <PantallaActual c={c} s={s} />
          </div>
        </>
      ) : (
        <>
          <TablaCarriles abrirSubs={abrirSubs} />
        </>
      )}
    </aside>
  )
}

export function duplicar() {
  const st = useEditor.getState()
  const c = clipActual(st)
  if (!c) return
  const n = { ...structuredClone(c), id: Math.random().toString(36).slice(2, 8) }
  const len = c.te - c.ts
  n.ts = +c.te.toFixed(2)
  n.te = +(n.ts + len).toFixed(2)
  st.cambiar(
    (P) => {
      if (n.te > P.dur) P.dur = Math.ceil(n.te)
      P.clips.push(n)
    },
    { ya: true },
  )
  st.seleccionar(n.id)
}
export function borrar() {
  const st = useEditor.getState()
  const id = st.selId
  if (!id) return
  st.cambiar((P) => void (P.clips = P.clips.filter((x) => x.id !== id)), { ya: true })
  st.seleccionar(null)
}

/* ---------- tabla de carriles (renderCats) ---------- */
function TablaCarriles({ abrirSubs }: { abrirSubs: () => void }) {
  const P = useEditor((s) => s.P)
  const OPEN = useEditor((s) => s.OPEN)
  const selId = useEditor((s) => s.selId)
  const c0 = useEditor(clipActual)
  useSyncExternalStore(alCambiarArchivos, versionArchivos)
  const st = useEditor.getState()
  void ASSET

  const menu = (lane: Lane) => {
    const subir = (accept: string, multi: boolean, fn: (fs: File[]) => Promise<void>, txt: string) => (
      <label className="fbtn">
        {txt}
        <input
          type="file"
          accept={accept}
          multiple={multi}
          onChange={(e) => {
            const fs = [...(e.currentTarget.files || [])]
            e.currentTarget.value = ''
            if (fs.length) void fn(fs)
          }}
        />
      </label>
    )
    switch (lane) {
      case 'txt':
        return (
          <>
            <button onClick={abrirSubs}>📝 Generar subtítulos</button>
            <button onClick={() => st.nuevoClip('txt') && st.seleccionar(useEditor.getState().P.clips.at(-1)!.id)}>＋ Texto en el cursor</button>
            {hasSubs(P) ? (
              <>
                <button onClick={() => void ajustarALaVoz()}>🎯 Ajustar a la voz del video</button>
                <button onClick={() => irA('split')}>✂ Dividir subtítulos</button>
                <button onClick={() => irA('multi')}>☑ Configurar varios</button>
              </>
            ) : null}
          </>
        )
      case 'frm':
        return subir('image/*,.png,.jpg,.jpeg,.webp', true, añadirPngs, '🖼 Subir PNG (uno o varios)')
      case 'zoom':
        return (
          <>
            <button onClick={() => nuevo('zoom')}>＋ Zoom en el cursor</button>
            <button
              onClick={() => {
                const z = st.nuevoClip('zoom', { zt: 'cut', z0: 1, z1: 1.35, hold: false })
                st.cambiarClip(z.id, (x, p) => void (x.te = +Math.min(p.dur, x.ts + 1.5).toFixed(2)))
                st.seleccionar(z.id)
              }}
            >
              ✂ Corte (plano) en el cursor
            </button>
          </>
        )
      case 'trn':
        return <button onClick={() => nuevo('trn')}>＋ Transición en el cursor</button>
      case 'efx':
        return (
          <button
            onClick={() => {
              const n = nuevo('efx')
              asegurarDentro(n)
            }}
          >
            ＋ Efecto en el cursor
          </button>
        )
      case 'brl':
        return subir('image/*,video/*,.png,.jpg,.jpeg,.webp,.mp4,.mov,.m4v,.webm', true, añadirBrolls, '🎞 Subir imagen o video (uno o varios)')
      case 'sfx':
        return subir('audio/*,.mp3,.wav,.m4a,.aac', true, (fs) => añadirAudios(fs, 'sfx'), '🔊 Subir sonido (uno o varios)')
      case 'mus':
        return subir('audio/*,.mp3,.wav,.m4a,.aac', false, (fs) => añadirAudios(fs, 'mus'), '🎵 Subir música')
      default:
        return null
    }
  }
  const nuevo = (lane: Lane) => {
    const n = st.nuevoClip(lane)
    st.seleccionar(n.id)
    return n
  }
  const irA = (go: 'split' | 'multi') => {
    const tx = P.clips.filter((x) => x.lane === 'txt').sort((a, b) => a.ts - b.ts)
    if (!tx.length) return st.avisar('Primero genera los subtítulos')
    const c = c0 && c0.lane === 'txt' ? c0 : tx[0]!
    st.pause()
    st.seleccionar(c.id, go === 'split' ? [{ t: 'cfg' }, { t: 'split', mode: 'manual', open: c.id }] : [{ t: 'cfg' }, { t: 'multi', sel: [c.id] }])
    st.irA(c.ts)
  }

  return (
    <div>
      <div className="tblhd">
        <span />
        <span>CARRIL</span>
        <span className="c2">TIME</span>
        <span />
      </div>
      {LANES.filter((l) => l.k !== 'vid').map((ln) => {
        const on = carrilEncendido(P, ln.k),
          list = P.clips.filter((c) => c.lane === ln.k).sort((a, b) => a.ts - b.ts),
          open = !!OPEN[ln.k],
          isSel = c0 && c0.lane === ln.k
        return (
          <div key={ln.k} className={`cat ${open ? 'open' : ''} ${isSel ? 'sel' : ''}`} style={{ borderLeft: `4px solid ${COLOR_CARRIL[ln.k]}` }}>
            <div className="cathd" onClick={() => st.abrirCarril(ln.k)}>
              <button
                className={`sq ${on ? '' : 'off'}`}
                title="Activar / desactivar el carril"
                onClick={(e) => {
                  e.stopPropagation()
                  st.cambiar((p) => void (p.lanes[ln.k] = { ...p.lanes[ln.k], off: on }), { ya: true })
                }}
              />
              <span className="nm">
                {ln.n}
                <span className="cnt">{list.length}</span>
              </span>
              <span className="rg">{isSel ? sn(c0!.ts) + '-' + sn(c0!.te) : '0-0'}</span>
              <button className="dv" title="Ver las piezas">
                {open ? '^' : 'v'}
              </button>
            </div>
            {open ? (
              <div className="body">
                {menu(ln.k)}
                <button
                  onClick={() => {
                    st.cambiar((p) => void (p.clips = p.clips.filter((c) => c.lane !== ln.k)), { ya: true })
                    if (c0 && c0.lane === ln.k) st.seleccionar(null)
                  }}
                >
                  Vaciar este carril
                </button>
                <div className="itlist">
                  {list.length ? (
                    list.map((c, i) => (
                      <div
                        key={c.id}
                        className={`it ${c.id === selId ? 'sel' : ''}`}
                        onClick={() => {
                          st.pause()
                          st.seleccionar(c.id)
                          st.irA(c.ts)
                        }}
                      >
                        <span className="n">{i + 1}</span>
                        <span className="t">
                          {sn(c.ts)}–{sn(c.te)}
                        </span>
                        <span className="l">{nombreClip(c)}</span>
                      </div>
                    ))
                  ) : (
                    <div className="msg mut" style={{ padding: 4 }}>
                      Aún no hay piezas.
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

/** addPngs del artefacto: cada PNG es un clip de 2 s, uno detrás de otro. */
async function añadirPngs(files: File[]) {
  const st = useEditor.getState()
  const chicas: string[] = []
  let t = st.T,
    last = ''
  for (const f of files) {
    const id = await leerPng(f)
    if (!id) continue
    const A = ASSET[id]!,
      P = useEditor.getState().P
    // entra ENTERA en el cuadro, tocando los bordes (no se recorta ni queda chica)
    const w = Math.round(Math.min(P.w, (P.h * A.w!) / A.h!))
    last = st.nuevoClip('frm', { a: id, w, s: 1, x: 0, y: 0 }, t).id
    const fac = w / A.w!
    if (fac > 1.15) chicas.push(`«${A.name}» llegó con ${A.w} × ${A.h} px y se agranda ×${fac.toFixed(1)}: se verá borrosa.`)
    t += 2
  }
  if (last) st.seleccionar(last)
  if (chicas.length) st.avisar(`${chicas.join(' ')} ${CONSEJO_CALIDAD}`)
}
/** B-rolls: cada imagen o video va uno detrás de otro desde el cursor, llenando el cuadro. */
async function añadirBrolls(files: File[]) {
  const st = useEditor.getState()
  const chicas: string[] = []
  let fotos = false
  let t = st.T,
    last = ''
  for (const f of files) {
    const id = await leerBroll(f)
    if (!id) {
      st.avisar(`No pude abrir «${f.name}». Prueba con un JPG, PNG o un video MP4/MOV.`)
      continue
    }
    const A = ASSET[id]!,
      P = useEditor.getState().P
    const prueba = { id: '', lane: 'brl' as const, ts: 0, te: 0, a: id, s: 1 }
    const m = medidasBroll(P, prueba)
    // llega ENTERA dentro del cuadro, sin recortar nada (desde ahí se puede agrandar, nunca achicar)
    const s = 1
    // videos: primero se recortan (uno o varios fragmentos); si se cancela, no se agrega
    const frs = A.kind === 'video' ? await recortar(id) : [{ desde: 0, hasta: 3 }]
    if (!frs.length) {
      quitarArchivo(id)
      continue
    }
    for (const fr of frs) {
      const d = +(fr.hasta - fr.desde).toFixed(2)
      last = st.nuevoClip('brl', { a: id, s, x: 0, y: 0, vol: 1, from: A.kind === 'video' ? fr.desde : 0, te: +(t + d).toFixed(2) }, t).id
      t += d
    }
    if (m) {
      const fac = (m.base * s) / A.w!
      if (fac > 1.15) {
        chicas.push(A.kind === 'video' ? `«${A.name}» mide ${A.w} × ${A.h} px y se agranda ×${fac.toFixed(1)}: puede verse borroso.` : `«${A.name}» llegó con ${A.w} × ${A.h} px y se agranda ×${fac.toFixed(1)}: se verá borrosa.`)
        if (A.kind !== 'video') fotos = true
      }
    }
  }
  if (last) st.seleccionar(last)
  if (chicas.length) st.avisar(`${chicas.join(' ')}${fotos ? ' ' + CONSEJO_CALIDAD : ''}`)
}
/** addAudios del artefacto. */
async function añadirAudios(files: File[], lane: 'sfx' | 'mus') {
  const st = useEditor.getState()
  let t = st.T,
    last = ''
  for (const f of files) {
    const id = await leerAudio(f, lane)
    if (!id) continue
    const d = ASSET[id]!.dur || (lane === 'sfx' ? 1 : 10)
    last = st.nuevoClip(lane, { a: id, te: +(t + d).toFixed(2) }, t).id
    t += d
  }
  if (last) st.seleccionar(last)
}
