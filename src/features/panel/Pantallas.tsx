// Pantallas del panel lateral: SCREENS del artefacto, una por una y con los mismos ajustes.
import { CONSEJO_CALIDAD, anchoMinimo, estiramiento, limitesBroll, medidasBroll, tamReal } from '../../model/encuadre'
import { esVoz } from '../exportar/prompt.js'
import { useEffect, useRef, useState } from 'react'
import { ANIM_LAB, OBFX_PRESETS, TRFX_PRESETS, TXFX_PRESETS, clamp, easeP, objfx, sn, trfxPaint, txLines, txfxHtml, uid } from '../../engine/motor.js'
import type { Clip, EntradaBiblioteca, Pieza, Proyecto } from '../../model/proyecto'
import { analizarReferencia, estiloDesdeImagen } from '../ia/conImagen'
import { piezasDesdeArchivo, quitarPieza, rehacerFondo, separarConIA } from '../frames/separar'
import { ASSET, leerAudio, leerBroll, leerPng, quitarArchivo } from '../../store/archivos'
import { useEditor, type Pantalla } from '../../store/editorStore'
import { nombreClip } from '../../lib/nombres'
import { recortar } from '../broll/Recortador'
import { C, G, GRUESOS, Ir, N, R, RN, S, asegurarDentro, objetivos, piezaDe, verAnimacion } from './campos'

/* ---------- datos fijos del artefacto ---------- */
export const CURVES: [string, string][] = [['out', 'Suave al final'], ['in', 'Suave al inicio'], ['inout', 'Suave en ambos'], ['linear', 'Lineal'], ['spring', 'Rebote'], ['c1', 'Suave en ambos (fuerte)'], ['c2', 'Arranque suave, frenado largo'], ['c3', 'Entra y sale lento'], ['c4', 'Disparo rápido'], ['c5', 'Acelera fuerte'], ['c6', 'Arranque suave, frenado fuerte'], ['s1', 'Resorte suave'], ['s2', 'Resorte con rebote'], ['bez', 'Personalizada']]
export const LF_CURVES: [string, string][] = [['spr', 'Rebote suave (resorte)'], ['expo', 'Frenado largo'], ['quint', 'Frenado fuerte'], ['out', 'Suave al final'], ['inout', 'Suave en ambos'], ['in', 'Suave al inicio'], ['linear', 'Lineal'], ['spring', 'Rebote'], ['c1', 'Suave en ambos (fuerte)'], ['c2', 'Arranque suave, frenado largo'], ['c3', 'Entra y sale lento'], ['c4', 'Disparo rápido'], ['c5', 'Acelera fuerte'], ['c6', 'Arranque suave, frenado fuerte'], ['s1', 'Resorte suave'], ['s2', 'Resorte con rebote']]
export const TITLES: Record<string, string> = { pcs: 'Piezas del frame', pc: 'Pieza', cfg: 'Configuración', lib: 'Biblioteca', curve: 'Curvas', split: 'Dividir subtítulos', multi: 'Configurar varios', font: 'Texto y letra', place: 'Tamaño y posición', anim: 'Animación', zbox: 'Tamaño y posición', txtref: 'Estilo desde una imagen', lines: 'Líneas y estilo' }
const LIBMAP: Record<string, [keyof Proyecto['lib'], string]> = { frm: ['frmAnim', 'anim'], trn: ['trn', 'style'], txt: ['txtAnim', 'anim'] }
const LIBTXT: Record<string, string> = { frm: 'FRAMES · animaciones', trn: 'TRANSICIÓN', txt: 'TEXTO · animaciones' }
const STYLE_TXT = ['weight', 'size', 'ls', 'x', 'y', 's', 'o', 'anim']
const ANIMS = (): [string, string][] => Object.keys(ANIM_LAB).filter((k) => k !== 'type' && k !== 'words').map((k) => [k, ANIM_LAB[k]])
const PRESETS = [...TXFX_PRESETS, ...OBFX_PRESETS, ...TRFX_PRESETS] as EntradaBiblioteca[]

const fmtS = (x: number) => (+x).toFixed(2).replace(/\.?0+$/, '') || '0'
const txtList = (P: Proyecto) => P.clips.filter((c) => c.lane === 'txt').sort((a, b) => a.ts - b.ts)
export const hasSubs = (P: Proyecto) => {
  const t = P.clips.filter((c) => c.lane === 'txt')
  return t.some((c) => c.sub) || t.length > 1
}
const curveName = (c: Clip) => (CURVES.find((x) => x[0] === (c.ez || 'out')) || CURVES[0]!)[1]
function libName(P: Proyecto, c: Clip) {
  const lm = LIBMAP[c.lane]
  if (!lm) return ''
  const e = (P.lib[lm[0]] || []).find((x) => x.id === c[lm[1]])
  return e ? e.name : '(ninguno)'
}
const trnFx = (P: Proyecto, c: Clip) => (c.style ? (P.lib.trn || []).find((x) => x.id === c.style && x.fx)?.fx : null)

/* estilo copiado de una imagen: solo se muestran los ajustes que el texto ya tiene (styOn) */
function styOn(c: Clip) {
  const y = (v: unknown) => v === '1' || v === 1 || v === true
  return {
    col: c.fill === 'grad' || String(c.color || '#ffffff').toLowerCase() !== '#ffffff',
    grad: c.fill === 'grad',
    tex: !!c.tex && c.tex !== 'none',
    stroke: +(c.stw as number) > 0,
    shadow: +(c.shadow ?? 0) > 0 || !!+(c.shx as number) || !!+(c.shy as number),
    box: y(c.bxon),
    it: y(c.it),
    up: y(c.up),
  }
}
export function hasSty(c: Clip | null) {
  if (!c || c.lane !== 'txt') return false
  return Object.values(styOn(c)).some(Boolean) || !!(Array.isArray(c.ln) && (c.ln as { color?: string }[]).some((q) => q.color))
}
function GruposEstilo({ c }: { c: Clip }) {
  const o = styOn(c)
  const SN: [string, string][] = [['1', 'Sí'], ['0', 'Quitar']]
  return (
    <>
      {o.col || o.tex ? (
        <G t={'Color' + (o.grad ? ' y degradado' : '')}>
          {o.col ? <C l={o.grad ? 'Color 1' : 'Color'} k="color" /> : null}
          {o.grad ? (
            <>
              <C l="Color 2" k="g2" />
              <RN l="Ángulo" k="ga" min={0} max={360} st={5} />
            </>
          ) : null}
          {o.tex ? <S l="Textura" k="tex" o={[['grano', 'Grano'], ['brillo', 'Brillo arriba'], ['none', 'Quitar']]} /> : null}
        </G>
      ) : null}
      {o.stroke ? (
        <G t="Contorno">
          <RN l="Grosor" k="stw" min={0} max={40} st={0.5} />
          <C l="Color" k="stc" />
        </G>
      ) : null}
      {o.shadow ? (
        <G t="Sombra">
          <RN l="Desenfoque" k="shadow" min={0} max={80} st={1} />
          <RN l="X" k="shx" min={-60} max={60} st={1} />
          <RN l="Y" k="shy" min={-60} max={60} st={1} />
          <RN l="Opacidad" k="sho" min={0} max={1} st={0.01} />
          <C l="Color" k="shadowColor" />
        </G>
      ) : null}
      {o.box ? (
        <G t="Caja de fondo">
          <C l="Color" k="bg" />
          <RN l="Opacidad" k="bga" min={0} max={1} st={0.01} />
          <RN l="Margen" k="bgp" min={0} max={1} st={0.01} />
          <RN l="Esquinas" k="bgr" min={0} max={80} st={1} />
          <S l="Caja" k="bxon" o={SN} />
        </G>
      ) : null}
      {o.it || o.up ? (
        <G t="Forma">
          {o.it ? <S l="Cursiva" k="it" o={SN} /> : null}
          {o.up ? <S l="Mayúsculas" k="up" o={SN} /> : null}
        </G>
      ) : null}
    </>
  )
}

function Tiempo() {
  const { cambiarClip, selId } = useEditor.getState()
  const marcar = (cual: 'in' | 'out') => {
    const T = useEditor.getState().T
    cambiarClip(selId!, (c, P) => {
      if (cual === 'in') c.ts = +Math.min(T, c.te - 0.1).toFixed(2)
      else c.te = +Math.max(T, c.ts + 0.1).toFixed(2)
      if (c.te > P.dur) P.dur = Math.ceil(c.te)
    })
    useEditor.getState().guardarYa()
  }
  return (
    <G t="Tiempo">
      <N l="Empieza (s)" k="ts" st={0.1} min={0} />
      <N l="Termina (s)" k="te" st={0.1} min={0} />
      <div className="bt">
        <button onClick={() => marcar('in')}>Inicio = cursor</button>
        <button onClick={() => marcar('out')}>Fin = cursor</button>
      </div>
    </G>
  )
}

/* ---------- Configuración (cfg) ---------- */
function Cfg({ c, P }: { c: Clip; P: Proyecto }) {
  const st = useEditor.getState()
  if (c.lane === 'txt') {
    const nl = Array.isArray(c.ln) && c.ln.length > 1
    return (
      <>
        <Tiempo />
        <Ir l="Texto y letra" go="font" v={String(c.text).replace(/\s+/g, ' ').slice(0, 18)} />
        <Ir l="📷 Estilo desde una imagen" go="txtref" />
        {nl || /\n/.test(String(c.text)) ? (
          <Ir l="Líneas" go="lines" v={nl ? (c.ln as unknown[]).length + ' líneas' : String(c.text).split('\n').length + ' líneas'} />
        ) : hasSty(c) ? (
          <Ir l="Estilo" go="lines" v="de la imagen" />
        ) : null}
        <Ir l="Animación (biblioteca)" go="lib" v={libName(P, c)} />
        <Ir l="Animación de entrada y salida" go="anim" v={(ANIM_LAB[c.ai || 'none'] || '') + ' → ' + (ANIM_LAB[c.ao || 'none'] || '')} />
        <Ir l="Curva" go="curve" v={curveName(c)} />
        {hasSubs(P) ? (
          <>
            <Ir l="Configurar varios subtítulos" go="multi" />
            <Ir l="Dividir subtítulos" go="split" />
          </>
        ) : null}
      </>
    )
  }
  if (c.lane === 'frm')
    return (
      <>
        <Tiempo />
        <div className="grp">
          <b>Archivo</b>
          <div className="msg" style={{ marginBottom: 6 }}>
            {nombreClip(c)}
          </div>
          <label className="fbtn">
            🖼 Cambiar PNG
            <input
              type="file"
              accept="image/*,.png,.jpg,.jpeg,.webp"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (!f) return
                const a = await leerPng(f)
                if (a)
                  st.cambiarClip(c.id, (x) => {
                    x.a = a
                    x.pcs = []
                    x.ab = ''
                  })
              }}
            />
          </label>
        </div>
        <Ir l="Tamaño y posición" go="place" v={`${c.w} px`} />
        <Ir l="Animación (biblioteca)" go="lib" v={libName(P, c)} />
        <Ir l="Animación de entrada y salida" go="anim" v={(ANIM_LAB[c.ai || 'none'] || '') + ' → ' + (ANIM_LAB[c.ao || 'none'] || '')} />
        <Ir l="Curva" go="curve" v={curveName(c)} />
        <Ir l="Piezas del frame" go="pcs" v={c.pcs && c.pcs.length ? c.pcs.length + ' separadas' : ''} />
      </>
    )
  if (c.lane === 'zoom') {
    const cut = c.zt === 'cut'
    const modo = (z: 'zoom' | 'cut') =>
      st.cambiarClip(c.id, (x) => {
        if (z === 'cut') {
          x.zt = 'cut'
          x.hold = false
        } else delete x.zt
      })
    return (
      <>
        <Tiempo />
        <div className="bt" style={{ marginBottom: 8 }}>
          <button className={cut ? '' : 'primary'} style={{ flex: 1 }} onClick={() => modo('zoom')}>
            🔍 Zoom
          </button>
          <button className={cut ? 'primary' : ''} style={{ flex: 1 }} onClick={() => modo('cut')}>
            ✂ Corte (plano)
          </button>
        </div>
        <div className="msg mut" style={{ marginBottom: 8 }}>
          {cut ? 'Corte: el plano cambia de golpe al empezar y vuelve de golpe al terminar.' : 'Zoom: se acerca o se aleja de forma suave con su curva.'}
        </div>
        <Ir l={cut ? 'Encuadre del plano' : 'Tamaño y posición'} go="zbox" v={(cut ? '×' + c.z1 : '×' + c.z0 + ' → ×' + c.z1) + ' · ' + c.fx + '% / ' + c.fy + '%' + (!cut && (c.fx2 != null || c.fy2 != null) ? ' → ' + (c.fx2 ?? c.fx) + '% / ' + (c.fy2 ?? c.fy) + '%' : '')} />
        {cut ? null : <Ir l="Curva" go="curve" v={curveName(c)} />}
      </>
    )
  }
  if (c.lane === 'trn') {
    const tf = trnFx(P, c)
    return (
      <>
        <Tiempo />
        <Ir l="Estilo (biblioteca)" go="lib" v={libName(P, c)} />
        {tf ? (
          <div className="msg mut" style={{ marginTop: 6 }}>
            El largo lo da la transición de la biblioteca. Cámbialo ahí con ✎ (Duración).
          </div>
        ) : (
          <G t="Transición básica">
            <S l="Tipo" k="type" o={[['dip', 'Fundido a color'], ['flash', 'Flash blanco'], ['fadeIn', 'Aparece desde color'], ['fadeOut', 'Se va a color'], ['wipe', 'Cortina']]} />
            {c.type !== 'flash' ? <C l="Color" k="color" /> : null}
            {c.type === 'wipe' ? <S l="Dirección" k="dir" o={[['r', 'Hacia la derecha'], ['l', 'Hacia la izquierda'], ['d', 'Hacia abajo'], ['u', 'Hacia arriba']]} /> : null}
          </G>
        )}
      </>
    )
  }
  if (c.lane === 'efx') return <Efectos c={c} P={P} />
  if (c.lane === 'brl') return <Broll c={c} P={P} />
  return (
    <>
      <Tiempo />
      <Ir l={c.lane === 'sfx' ? 'Sonido (biblioteca)' : 'Música (biblioteca)'} go="lib" v={(c.a && ASSET[c.a]?.name) || '(ninguno)'} />
      <G t="Intensidad">
        <R l="Volumen" k="vol" min={0} max={1} st={0.01} />
        {c.lane === 'mus' ? (
          <>
            <N l="Sube al empezar (s)" k="fi" st={0.1} min={0} />
            <N l="Baja al terminar (s)" k="fo" st={0.1} min={0} />
          </>
        ) : null}
        <N l="Empieza el archivo en (s)" k="from" st={0.1} min={0} />
      </G>
      {c.lane === 'mus' ? <EsVoz c={c} /> : null}
    </>
  )
}

/* ---------- B-roll: imagen o video encima del video principal. Solo escala, posición y (video) volumen ---------- */
function Broll({ c, P }: { c: Clip; P: Proyecto }) {
  const st = useEditor.getState()
  const A = c.a ? ASSET[c.a] : undefined
  const esVideo = A?.kind === 'video'
  const m = medidasBroll(P, c)
  const L = limitesBroll(P, c) || { ax: 0, ay: 0 }
  const f = estiramiento(c, P)
  const s = +(c.s ?? 1) || 1
  const desde = +(c.from ?? 0) || 0,
    hasta = +(desde + (c.te - c.ts)).toFixed(2)
  /** Abre el recortador con el fragmento actual y aplica el nuevo (el clip conserva dónde empieza). */
  const recortarEste = async (aid = c.a as string, ini = { desde, hasta }) => {
    const [fr] = await recortar(aid, ini, true)
    if (!fr) return
    st.cambiarClip(c.id, (x, p) => {
      x.a = aid
      x.from = fr.desde
      x.te = +(x.ts + fr.hasta - fr.desde).toFixed(2)
      if (x.te > p.dur) p.dur = Math.ceil(x.te)
    })
    st.guardarYa()
  }
  return (
    <>
      <Tiempo />
      <div className="grp">
        <b>Archivo</b>
        <div className="msg" style={{ marginBottom: 6 }}>
          {nombreClip(c)}
          {esVideo && A?.dur ? ` · el archivo dura ${A.dur} s · se usa del segundo ${desde} al ${hasta}` : ''}
        </div>
        {esVideo ? (
          <button style={{ width: '100%', marginBottom: 6 }} onClick={() => void recortarEste()}>
            ✂ Recortar el video
          </button>
        ) : null}
        <label className="fbtn">
          🎞 Cambiar imagen o video
          <input
            type="file"
            accept="image/*,video/*,.png,.jpg,.jpeg,.webp,.mp4,.mov,.m4v,.webm"
            onChange={async (e) => {
              const fl = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!fl) return
              const a = await leerBroll(fl)
              if (!a) return st.avisar(`No pude abrir «${fl.name}».`)
              if (ASSET[a]?.kind === 'video') return void recortarEste(a, { desde: 0, hasta: Math.min(ASSET[a]!.dur || 3, c.te - c.ts) })
              st.cambiarClip(c.id, (x, p) => {
                x.a = a
                x.x = 0
                x.y = 0
                x.s = 1
                x.from = 0
                void p
              })
              st.guardarYa()
            }}
          />
        </label>
      </div>
      <G t="Tamaño y posición">
        <R l="Escala" k="s" min={1} max={Math.max(4, Math.ceil((m?.llena || 1) * 1.5))} st={0.01} />
        <R l="X (px)" k="x" min={-L.ax} max={L.ax} st={1} />
        <R l="Y (px)" k="y" min={-L.ay} max={L.ay} st={1} />
        {m ? (
          <div className="bt" style={{ marginTop: 4 }}>
            <button onClick={() => (st.cambiarClip(c.id, (x) => void Object.assign(x, { s: 1, x: 0, y: 0 })), st.guardarYa())}>Entera en el cuadro</button>
            <button onClick={() => (st.cambiarClip(c.id, (x) => void Object.assign(x, { s: m.llena, x: 0, y: 0 })), st.guardarYa())}>Llenar el cuadro</button>
          </div>
        ) : null}
      </G>
      {esVideo ? (
        <G t="Sonido del video">
          <R l="Volumen" k="vol" min={0} max={1} st={0.01} />
        </G>
      ) : null}
      {m ? (
        <div className="msg" data-informe="1" style={{ marginTop: 8, color: f && f > 1.15 ? '#ffb020' : 'var(--mut)' }}>
          {esVideo ? 'Video' : 'Imagen'} real: {m.r.w} × {m.r.h} px · en el video mide {Math.round(m.base * s)} px de ancho
          {f && f > 1.15 ? ` (se agranda ×${f.toFixed(1)}: se verá borrosa). ${esVideo ? '' : CONSEJO_CALIDAD}` : f && f > 1.01 ? ` (×${f.toFixed(2)})` : ' (nítida)'}
          <br />
          Escala 1 = {esVideo ? 'el video entero' : 'la imagen entera'} dentro del cuadro (no se puede achicar más). Escala {m.llena} = llena todo el cuadro. Al moverla no deja bordes vacíos de más.
        </div>
      ) : null}
    </>
  )
}

/** Marca un audio como voz en off: la guía del video final se sincroniza con ella. */
function EsVoz({ c }: { c: Clip }) {
  const v = esVoz(c)
  return (
    <label className="msg" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
      <input
        type="checkbox"
        checked={v}
        onChange={(e) => {
          const on = e.currentTarget.checked
          useEditor.getState().cambiarClip(c.id, (x) => void (x.voz = on))
          useEditor.getState().guardarYa()
        }}
      />
      Es voz en off (narración): el video final se sincroniza con ella
    </label>
  )
}

/* ---------- Efectos (efxScreen) ---------- */
function Efectos({ c, P }: { c: Clip; P: Proyecto }) {
  const st = useEditor.getState()
  const [msg, setMsg] = useState('')
  const lib = P.lib.efx || []
  const aplicar = (id: string) => {
    const e = (useEditor.getState().P.lib.efx || []).find((x) => x.id === id) // del almacén: el efecto recién creado aún no está en `lib`
    if (!e) return
    st.cambiarClip(c.id, (x) => {
      x.fx = e.id
      x.nm = e.name
      x.ly = structuredClone(e.ly || [])
      x.fi = e.fi || 0
      x.fo = e.fo || 0
    })
    asegurarDentro(c)
    st.guardarYa()
  }
  return (
    <>
      <Tiempo />
      {lib.length ? (
        <div className="efxgrid">
          {lib.map((e) => (
            <div key={e.id} className={`efxcard ${c.fx === e.id ? 'on' : ''}`} onClick={() => aplicar(e.id)}>
              {e.thumb ? <img src={e.thumb} alt="" /> : <div className="ph">✦</div>}
              <span>{e.name}</span>
              <button
                title="Quitar de la biblioteca"
                onClick={(ev) => {
                  ev.stopPropagation()
                  st.cambiar(
                    (p) => {
                      p.lib.efx = p.lib.efx.filter((x) => x.id !== e.id)
                      for (const k of p.clips) if (k.lane === 'efx' && k.fx === e.id) k.fx = ''
                    },
                    { ya: true },
                  )
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="msg mut" style={{ marginBottom: 10 }}>
          Todavía no hay efectos. Cada efecto nace de una imagen o un video de referencia.
        </div>
      )}
      <label className="fbtn" style={{ width: '100%', marginBottom: 8 }}>
        ✦ Analizar una referencia (imagen o video)
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={(e) => {
            const fs = [...(e.currentTarget.files || [])]
            e.currentTarget.value = ''
            if (fs.length) void analizarReferencia(c.id, fs, setMsg, aplicar)
          }}
        />
      </label>
      <label className="fbtn" style={{ width: '100%', marginBottom: 8 }}>
        📄 Cargar archivo de efectos
        <input type="file" onChange={(e) => void cargarEfectos(e, setMsg)} />
      </label>
      <div className="msg" data-informe="1">{msg}</div>
      {c.ly && c.ly.length ? (
        <G t="Entrada y salida del efecto">
          <N l="Aparece en (s)" k="fi" st={0.05} min={0} />
          <N l="Se va en (s)" k="fo" st={0.05} min={0} />
        </G>
      ) : null}
    </>
  )
}
async function cargarEfectos(e: React.ChangeEvent<HTMLInputElement>, msg: (m: string) => void) {
  const { efxClean } = await import('../../engine/motor.js')
  const f = e.currentTarget.files?.[0]
  e.currentTarget.value = ''
  if (!f) return
  try {
    const js = JSON.parse(await f.text())
    const arr = Array.isArray(js) ? js : js.items || js.efx || []
    let n = 0
    useEditor.getState().cambiar(
      (P) => {
        for (const it of arr) {
          const ly = efxClean(it.ly || it.layers)
          if (!ly.length) continue
          const th = typeof it.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(it.thumb) && it.thumb.length < 80000 ? it.thumb : ''
          const nm = String(it.name || 'Efecto').slice(0, 40)
          const old = (P.lib.efx || []).find((x) => x.name === nm)
          const en = { id: old ? old.id : uid(), name: nm, thumb: th || old?.thumb || '', ly, fi: Math.max(0, Math.min(3, +it.fi || 0)), fo: Math.max(0, Math.min(3, +it.fo || 0)) }
          P.lib.efx = (P.lib.efx || []).filter((x) => x.id !== en.id).concat([en])
          n++
        }
      },
      { ya: true },
    )
    msg(n ? `Se cargaron ${n} efectos.` : 'Ese archivo no tiene efectos que pueda usar.')
  } catch {
    msg('No pude leer ese archivo de efectos.')
  }
}

/* ---------- Texto y letra (font) ---------- */
function Font({ P }: { P: Proyecto }) {
  const W = Math.round(P.w / 2),
    H = Math.round(P.h / 2)
  const v = useEditor((s) => String(s.P.clips.find((x) => x.id === s.selId)?.text ?? ''))
  const st = useEditor.getState()
  const fuentes = Object.keys((window as unknown as { __FONTS?: object }).__FONTS || {})
  void fuentes
  return (
    <>
      <G t="Texto">
        <div className="row">
          <textarea value={v} onChange={(e) => st.cambiarClip(st.selId!, (c) => (c.text = e.currentTarget.value))} />
        </div>
        <FuenteSelect />
        <S l="Grueso" k="weight" o={GRUESOS} />
        <RN l="Tamaño (px)" k="size" st={1} min={8} max={400} />
        <R l="Espaciado" k="ls" min={-40} max={60} st={0.5} />
        <C l="Color" k="color" />
      </G>
      <G t="Posición">
        <RN l="X" k="x" min={-W} max={W} st={1} />
        <RN l="Y" k="y" min={-H} max={H} st={1} />
        <R l="Escala" k="s" min={0.1} max={4} st={0.01} />
        <R l="Opacidad" k="o" min={0} max={1} st={0.01} />
      </G>
    </>
  )
}
function FuenteSelect() {
  const [F, setF] = useState<string[]>([])
  useEffect(() => {
    void import('../../engine/motor.js').then((m) => setF(Object.keys(m.FONTS)))
  }, [])
  return <S l="Letra" k="font" o={F.map((f) => [f, f] as [string, string])} />
}

/* ---------- Tamaño y posición del frame (place) ---------- */
// Nunca más chico que «entero dentro del cuadro» (los mínimos se ajustan solos) y sin dejar huecos de más al moverlo.
function Place({ c, P }: { c: Clip; P: Proyecto }) {
  const min = anchoMinimo(P, c),
    r = tamReal(c),
    w = +(c.w ?? P.w) || P.w,
    s = +(c.s ?? 1) || 1
  const minW = min ? Math.min(4000, Math.ceil(min / s)) : 10,
    minS = min ? Math.min(4, Math.ceil((min / w) * 100) / 100) : 0.1
  const f = estiramiento(c, P)
  return (
    <>
      <G t="Frame">
        <RN l="Ancho (px)" k="w" st={10} min={minW} max={4000} />
        <RN l="X (px)" k="x" st={1} min={-P.w} max={P.w} />
        <RN l="Y (px)" k="y" st={1} min={-P.h} max={P.h} />
        <R l="Escala" k="s" min={minS} max={4} st={0.01} />
        <R l="Opacidad" k="o" min={0} max={1} st={0.01} />
      </G>
      {r ? (
        <div className="msg" data-informe="1" style={{ marginTop: 8, color: f && f > 1.15 ? '#ffb020' : 'var(--mut)' }}>
          Imagen real: {r.w} × {r.h} px · en el video mide {Math.round(w * s)} px de ancho
          {f && f > 1.15 ? ` (se agranda ×${f.toFixed(1)}: se verá borrosa). ${CONSEJO_CALIDAD}` : f && f > 1.01 ? ` (×${f.toFixed(2)})` : ' (nítida)'}
          <br />
          No se puede achicar más que «entera dentro del cuadro»; al moverla no deja bordes vacíos de más.
        </div>
      ) : null}
    </>
  )
}

/* ---------- Animación (anim) ---------- */
function Anim({ c, P }: { c: Clip; P: Proyecto }) {
  const fe = c.lane === 'txt' && c.anim && (P.lib.txtAnim || []).some((x) => x.id === c.anim && x.fx)
  return (
    <>
      <Ir l="Estilo de la biblioteca" go="lib" v={libName(P, c)} />
      <G t="Movimiento base">
        {fe ? (
          <div className="msg mut" style={{ marginBottom: 6 }}>
            La entrada la da la animación de la biblioteca. Aquí solo cuenta la salida.
          </div>
        ) : (
          <>
            <S l="Entrada" k="ai" o={ANIMS()} />
            <N l="Dura (s)" k="ad" st={0.05} min={0.05} max={10} />
          </>
        )}
        <S l="Salida" k="ao" o={ANIMS()} />
        <N l="Dura (s)" k="od" st={0.05} min={0.05} max={10} />
        <R l="Distancia" k="ds" min={0} max={400} st={5} />
      </G>
    </>
  )
}

/* ---------- Zoom (zbox) con la almohadilla ---------- */
function Zbox({ c, P }: { c: Clip; P: Proyecto }) {
  const cut = c.zt === 'cut'
  const panea = c.fx2 != null || c.fy2 != null
  const pad = useRef<HTMLDivElement>(null)
  const mover = (e: React.PointerEvent | PointerEvent) => {
    const r = pad.current!.getBoundingClientRect()
    const fx = Math.round(clamp(((e.clientX - r.left) / r.width) * 100 - 50, -50, 50))
    const fy = Math.round(clamp(((e.clientY - r.top) / r.height) * 100 - 50, -50, 50))
    const st = useEditor.getState()
    st.tocarClip(c.id, { fx, fy })
    asegurarDentro({ ...c, fx, fy })
  }
  return (
    <>
      <G t={cut ? 'Encuadre' : 'Posición y escala'}>
        {cut ? null : <RN l="Escala inicial (×)" k="z0" min={1} max={4} st={0.05} />}
        <RN l={cut ? 'Escala (×)' : 'Escala final (×)'} k="z1" min={1} max={4} st={0.05} />
        <RN l="Horizontal (%)" k="fx" min={-50} max={50} st={1} />
        <RN l="Vertical (%)" k="fy" min={-50} max={50} st={1} />
        <div
          ref={pad}
          className="pad"
          style={{ aspectRatio: `${P.w}/${P.h}`, width: '46%', maxWidth: 190, margin: '8px auto 4px' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            mover(e)
          }}
          onPointerMove={(e) => {
            if (e.buttons) mover(e)
          }}
          onPointerUp={() => useEditor.getState().guardarYa()}
        >
          <i style={{ left: `${50 + (Number(c.fx) || 0)}%`, top: `${50 + (c.fy || 0)}%` }} />
          {panea ? <i style={{ left: `${50 + (Number(c.fx2) || 0)}%`, top: `${50 + (Number(c.fy2) || 0)}%`, background: 'transparent', borderColor: 'var(--acc2)' }} /> : null}
        </div>
        <div className="msg mut" style={{ textAlign: 'center' }}>
          Arrastra el punto o usa las barras. 0 y 0 es el centro. La escala mínima es ×1 (el encuadre completo).
        </div>
      </G>
      {cut ? null : (
        <G t="Mover la cámara (paneo)">
          <div className="row">
            <label>Mover</label>
            <select
              value={panea ? '1' : '0'}
              onChange={(e) => {
                const si = e.currentTarget.value === '1'
                const st = useEditor.getState()
                // al activarlo, por defecto va de izquierda a derecha a la misma altura y con la misma escala
                st.cambiarClip(c.id, (x) => {
                  if (si) {
                    x.fx2 = x.fx2 ?? Math.min(50, (Number(x.fx) || 0) + 40)
                    x.fy2 = x.fy2 ?? (Number(x.fy) || 0)
                    if (x.fx2 === (Number(x.fx) || 0) && x.fy2 === (Number(x.fy) || 0)) x.fx = -40
                  } else {
                    delete x.fx2
                    delete x.fy2
                  }
                })
                asegurarDentro(c)
                st.guardarYa()
              }}
            >
              <option value="0">No</option>
              <option value="1">Sí, durante la pieza</option>
            </select>
          </div>
          {panea ? (
            <>
              <RN l="Termina en horizontal (%)" k="fx2" min={-50} max={50} st={1} />
              <RN l="Termina en vertical (%)" k="fy2" min={-50} max={50} st={1} />
              <div className="msg mut" style={{ textAlign: 'center' }}>
                La cámara va del punto lleno al punto vacío. Para solo mover sin acercar, deja la misma escala al inicio y al final. Con ×1 no hay lugar para moverse, así que usa ×1,15.
              </div>
            </>
          ) : null}
        </G>
      )}
      <G t="Al terminar">
        <S l="Al terminar" k="hold" o={[['1', 'Se mantiene'], ['0', 'Vuelve al normal']]} />
      </G>
    </>
  )
}

/* ---------- Curvas ---------- */
function GraficaCurva({ name, bz, punto }: { name: string; bz?: number[]; punto?: boolean }) {
  let d = ''
  for (let i = 0; i <= 40; i++) {
    const p = i / 40,
      y = easeP(name, bz, p)
    d += (i ? 'L' : 'M') + (p * 100).toFixed(1) + ' ' + (100 - (y * 56 + 24)).toFixed(1) + ' '
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M0 76H100M0 20H100" stroke="#2c2c2c" strokeWidth={1} fill="none" />
      <path d={d} stroke="#ffffff" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" />
      {punto && name !== 'bez' ? <line data-cv={name} x1={0} y1={76} x2={0} y2={76} stroke="#fff" strokeWidth={9} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  )
}
function Curve({ c }: { c: Clip }) {
  const cur = c.ez || 'out'
  const elegir = (k: string) => {
    const st = useEditor.getState()
    st.cambiarClip(c.id, (x) => {
      x.ez = k
      if (k === 'bez' && !x.bz) x.bz = [0.25, 0.1, 0.25, 1]
    })
    st.guardarYa()
    asegurarDentro(c)
    if (c.lane === 'zoom') {
      st.pause()
      st.irA(Math.max(0, c.ts - 0.2))
      setTimeout(() => useEditor.getState().player?.play(), 30)
    } else verAnimacion(c, false)
  }
  return (
    <>
      <div className="curvegrid">
        {CURVES.map(([k, n]) => (
          <div key={k} className={`cv ${cur === k ? 'on' : ''}`} onClick={() => elegir(k)}>
            <GraficaCurva name={k} bz={c.bz || [0.25, 0.1, 0.25, 1]} punto />
            {n}
          </div>
        ))}
      </div>
      {cur === 'bez' ? (
        <G t="Curva personalizada">
          <R l="Punto 1 · X" k="bz.0" min={0} max={1} st={0.01} />
          <R l="Punto 1 · Y" k="bz.1" min={-1} max={2} st={0.01} />
          <R l="Punto 2 · X" k="bz.2" min={0} max={1} st={0.01} />
          <R l="Punto 2 · Y" k="bz.3" min={-1} max={2} st={0.01} />
        </G>
      ) : null}
      <div className="msg mut">La curva decide cómo se acelera el movimiento.</div>
    </>
  )
}

/* ---------- vistas animadas de la biblioteca (pvLoop) ---------- */
const PV_BOX =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="44"><rect width="96" height="44" rx="9" fill="#8a8a8a"/><rect x="10" y="10" width="46" height="6" rx="3" fill="#cfcfcf"/><rect x="10" y="22" width="72" height="5" rx="2.5" fill="#b4b4b4"/><rect x="10" y="31" width="58" height="5" rx="2.5" fill="#b4b4b4"/></svg>')
function pvLen(fx: Record<string, any>, txt: string) {
  const w = String(txt).split(/\s+/).filter(Boolean).length,
    c = String(txt).replace(/\s/g, '').length
  const n = fx.u === 'word' ? w : fx.u === 'char' ? c : 1
  let a = (fx.dl || 0) + Math.max(0, n - 1) * (fx.st || 0) + (fx.d || 0.3)
  if (fx.zm && fx.zd) a += (fx.zg || 0.3) + fx.zd
  if (fx.ex) a += fx.ex.d + 0.3
  return clamp(a + 0.9, 1.6, 4)
}
function VistaBiblioteca({ e, pk, P }: { e: EntradaBiblioteca; pk: string; P: Proyecto }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0,
      last = 0
    const el = ref.current!
    const fx = e.fx as Record<string, any>
    let caja: HTMLDivElement | null = null
    let cv: HTMLCanvasElement | null = null
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < 33) return
      last = now
      if (pk === 'trn') {
        if (!cv) {
          el.innerHTML = ''
          cv = document.createElement('canvas')
          cv.style.cssText = 'width:100%;height:100%;display:block'
          el.appendChild(cv)
        }
        const dpr = Math.min(2, window.devicePixelRatio || 1),
          w = Math.max(2, Math.round(el.clientWidth * dpr)),
          h = Math.max(2, Math.round(el.clientHeight * dpr))
        if (cv.width !== w || cv.height !== h) {
          cv.width = w
          cv.height = h
        }
        const d = fx.d || 1.5,
          L = d + 0.5,
          tt = ((now / 1000) % L) - 0.2
        const ctx = cv.getContext('2d')!,
          ar = (P.w || 16) / (P.h || 9)
        let vw = Math.min(w, h * ar),
          vh = vw / ar
        if (vh > h) {
          vh = h
          vw = h * ar
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, w, h)
        ctx.strokeStyle = '#2a2a2a'
        ctx.save()
        ctx.translate((w - vw) / 2, (h - vh) / 2)
        ctx.beginPath()
        ctx.rect(0, 0, vw, vh)
        ctx.clip()
        trfxPaint(ctx, vw, vh, fx, tt < 0 ? -1 : tt / d, tt)
        ctx.restore()
        ctx.strokeRect((w - vw) / 2 + 0.5, (h - vh) / 2 + 0.5, vw - 1, vh - 1)
      } else if (pk === 'frmAnim') {
        const L = clamp((fx.d || 0.4) + (fx.wash ? (fx.wash.dl || 0) + (fx.wash.d || 0.4) : 0) + (fx.ex ? fx.ex.d + 0.4 : 0) + 1, 1.6, 3.2),
          t = (now / 1000) % L
        if (!caja) {
          el.innerHTML = ''
          caja = document.createElement('div')
          caja.style.cssText = 'position:absolute;left:50%;top:50%;width:96px;height:44px;margin:-22px 0 0 -48px'
          caja.innerHTML = fx.draw
            ? '<svg viewBox="0 0 116 48" width="116" height="48" style="overflow:visible"><path d="M6 40 C30 38 40 14 70 8 S100 30 110 22" fill="none" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/></svg>'
            : `<img src="${PV_BOX}" style="display:block;width:100%;height:100%"><div style="position:absolute;inset:0;border-radius:9px"></div>`
          el.appendChild(caja)
        }
        const r = objfx(fx, t, 0.25, L - 0.15)
        if (!r.vis) {
          caja.style.opacity = '0'
          return
        }
        caja.style.transformOrigin = r.ox * 100 + '% ' + r.oy * 100 + '%'
        caja.style.transform = `translate(${(r.x * 96).toFixed(1)}px,${(r.y * 44).toFixed(1)}px) scale(${r.sx.toFixed(3)},${r.sy.toFixed(3)})`
        caja.style.opacity = String(clamp(r.o, 0, 1))
        caja.style.filter = r.bl * 44 > 0.3 ? `blur(${(r.bl * 44).toFixed(1)}px)` : ''
        if (fx.draw) {
          const pa = caja.querySelector('path')
          if (pa && r.dr >= 0) pa.setAttribute('stroke-dashoffset', (1 - r.dr).toFixed(4))
        } else {
          const w = caja.children[1] as HTMLDivElement
          w.style.background = fx.wash ? (fx.wash.c === 'avg' ? '#8a8a8a' : `linear-gradient(135deg,${fx.wash.c1},${fx.wash.c2})`) : 'none'
          w.style.opacity = fx.wash ? r.w.toFixed(3) : '0'
        }
      } else {
        const txt = e.sample || 'Tu texto',
          L = pvLen(fx, txt),
          t = (now / 1000) % L
        const h = txfxHtml(fx, txt, t, 0.15, L - 0.1, 1.1)
        if (el.innerHTML !== h) el.innerHTML = h
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [e, pk, P.w, P.h])
  return <div ref={ref} className="txpv" data-pk={pk} />
}

/* ---------- Biblioteca (lib) ---------- */
function Lib({ c, s, P }: { c: Clip; s: Pantalla; P: Proyecto }) {
  const st = useEditor.getState()
  const [nombre, setNombre] = useState('')
  const [nota, setNota] = useState('')
  const [prev, setPrev] = useState<{ id: string; el: HTMLAudioElement } | null>(null)
  useEffect(() => () => prev?.el.pause(), [prev])

  if (c.lane === 'sfx' || c.lane === 'mus') {
    const mine = Object.entries(ASSET).filter(([, a]) => a.kind === 'audio' && a.lane === c.lane)
    const usar = (id: string) => {
      st.cambiarClip(c.id, (x, p) => {
        x.a = id
        if (x.lane === 'sfx' && id && ASSET[id]?.dur) x.te = +(x.ts + ASSET[id]!.dur!).toFixed(2)
        if (x.te > p.dur) p.dur = Math.ceil(x.te)
      })
      st.guardarYa()
    }
    return (
      <>
        <div className="msg mut" style={{ marginBottom: 8 }}>
          {c.lane === 'sfx' ? 'Tus sonidos' : 'Tu música'}: aquí están los archivos que subiste. Toca uno para usarlo en esta pieza.
        </div>
        <label className="fbtn" style={{ marginBottom: 8, width: '100%' }}>
          ＋ Subir desde mis archivos
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac"
            multiple
            onChange={async (e) => {
              const fs = [...(e.currentTarget.files || [])]
              e.currentTarget.value = ''
              let first = ''
              for (const f of fs) {
                const id = await leerAudio(f, c.lane as 'sfx' | 'mus')
                if (id && !first) first = id
              }
              if (first && !c.a) usar(first)
            }}
          />
        </label>
        <div className={`libitem ${!c.a ? 'on' : ''}`} onClick={() => usar('')}>
          <div className="lt">
            <b>(ninguno)</b>
          </div>
        </div>
        {mine.map(([id, a]) => (
          <div key={id} className={`libitem ${c.a === id ? 'on' : ''}`} onClick={() => usar(id)}>
            <div className="lt">
              <b>{a.name}</b>
              <small>{a.dur ? a.dur + ' s' : ''}</small>
            </div>
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                prev?.el.pause()
                if (prev?.id === id) return setPrev(null)
                st.pause()
                const el = new Audio(a.url)
                el.onended = () => setPrev(null)
                void el.play().catch(() => {})
                setPrev({ id, el })
              }}
            >
              {prev?.id === id ? '⏸' : '▶'}
            </button>
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                st.cambiar(
                  (p) => {
                    for (const k of p.clips) if (k.a === id) k.a = ''
                  },
                  { ya: true },
                )
                quitarArchivo(id)
              }}
            >
              ✕
            </button>
          </div>
        ))}
        {!mine.length ? <div className="msg mut">Aún no hay archivos. Súbelos con el botón de arriba.</div> : null}
      </>
    )
  }

  const pz = piezaDe(c, s)
  const lm: [keyof Proyecto['lib'], string] = pz ? [pz.tp === 'texto' ? 'txtAnim' : 'frmAnim', 'anim'] : LIBMAP[c.lane]!
  const list = P.lib[lm[0]] || [],
    f = lm[1]
  const t0 = (pz as Record<string, unknown> | undefined) || objetivos()[0] || c
  const multi = useEditor.getState().NAV.some((n) => n.t === 'multi')
  const ed = s.edit ? list.find((x) => x.id === s.edit) : undefined

  const asignar = (id: string) => {
    const ids = objetivos().map((x) => x.id)
    st.cambiar(
      (p) => {
        if (pz) {
          const cc = p.clips.find((x) => x.id === c.id)
          const q = cc?.pcs?.find((x) => x.id === pz.id)
          if (q) q[f] = id
          return
        }
        for (const x of p.clips) {
          if (!ids.includes(x.id)) continue
          x[f] = id
          if (lm[0] === 'trn') {
            const en = list.find((y) => y.id === id)
            if (en?.fx) {
              x.te = +(x.ts + (en.fx.d as number)).toFixed(2)
              if (x.te > p.dur) p.dur = Math.ceil(x.te)
            }
          }
        }
      },
      { ya: true },
    )
  }
  const borrar = (id: string) =>
    st.cambiar(
      (p) => {
        if (/^(txp|obp|trp)/.test(id)) (p.libDel = p.libDel || []).push(id)
        p.lib[lm[0]] = (p.lib[lm[0]] || []).filter((x) => x.id !== id)
        for (const k of p.clips) {
          const m = LIBMAP[k.lane]
          if (m && m[0] === lm[0] && k[m[1]] === id) k[m[1]] = ''
          if (k.lane === 'frm') for (const q of k.pcs || []) if (q.anim === id) q.anim = ''
        }
      },
      { ya: true },
    )

  return (
    <>
      <div className="msg mut" style={{ marginBottom: 8 }}>
        Biblioteca de {pz ? (lm[0] === 'txtAnim' ? 'animaciones de texto' : 'animaciones de objetos (casillas, flechas, imágenes…)') : LIBTXT[c.lane]}: aquí guardas lo que tú vas creando. Toca uno para usarlo
        {multi ? ' en los subtítulos marcados' : pz ? ' en esta pieza del frame' : ' en esta pieza'}.
      </div>
      <div className={`libitem ${!t0[f] ? 'on' : ''}`} onClick={() => asignar('')}>
        <div className="lt">
          <b>(ninguno)</b>
        </div>
      </div>
      {list.map((e) => (
        <div key={e.id} className={`libitem ${t0[f] === e.id ? 'on' : ''} ${e.fx ? 'hpv' : ''}`} onClick={() => asignar(e.id)}>
          {e.fx ? <VistaBiblioteca e={e} pk={lm[0]} P={P} /> : null}
          <div className="lt">
            <b>{e.name}</b>
            {e.note ? <small>{e.note}</small> : null}
          </div>
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              st.setNAV([...st.NAV.slice(0, -1), { ...s, edit: e.id }])
            }}
          >
            ✎
          </button>
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              borrar(e.id)
            }}
          >
            ✕
          </button>
        </div>
      ))}
      {ed ? (
        <EditarEntrada key={ed.id + JSON.stringify(ed.fx || {})} ed={ed} lista={lm[0]} s={s} />
      ) : (
        <G t="Añadir a la biblioteca">
          <div className="row">
            <label>Nombre</label>
            <input type="text" placeholder="Ej: Letras rebotando" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} />
          </div>
          <div className="row">
            <textarea placeholder="Descripción o código (opcional)" value={nota} onChange={(e) => setNota(e.currentTarget.value)} />
          </div>
          <button
            className="primary"
            onClick={() => {
              if (!nombre.trim()) return st.avisar('Ponle un nombre')
              const en = { id: uid(), name: nombre.trim(), note: nota.trim() }
              st.cambiar((p) => void (p.lib[lm[0]] = [...(p.lib[lm[0]] || []), en]), { ya: true })
              asignar(en.id)
              setNombre('')
              setNota('')
            }}
          >
            ＋ Añadir
          </button>
        </G>
      )}
    </>
  )
}

/** Editar nombre, nota, duración, separación y curva de una animación (lfEditor + lfSave). */
function EditarEntrada({ ed, lista, s }: { ed: EntradaBiblioteca; lista: keyof Proyecto['lib']; s: Pantalla }) {
  const st = useEditor.getState()
  const fx = (ed.fx || {}) as Record<string, any>
  const exitOnly = fx.ex && (fx.d || 0) <= 0.02
  const [nm, setNm] = useState(ed.name)
  const [nota, setNota] = useState(ed.note || '')
  const [D, setD] = useState(String(+(fx.k ? fx.d || 1.5 : exitOnly ? fx.ex.d : fx.d || 0).toFixed(2)))
  const [stv, setSt] = useState(String(fx.st || 0))
  const [ez, setEz] = useState(exitOnly ? 'in' : fx.spr ? 'spr' : fx.ez || 'out')
  const pre = /^(txp|obp|trp)/.test(ed.id)
  const cerrar = () => st.setNAV([...st.NAV.slice(0, -1), { ...s, edit: null }])
  const guardar = () => {
    if (!nm.trim()) return
    st.cambiar((p) => editarEntradaBiblioteca(p, lista, ed.id, { nombre: nm, nota, d: parseFloat(D), st: parseFloat(stv), ez }), { ya: true })
    cerrar()
  }
  const restaurar = () => {
    const pr = PRESETS.find((x) => x.id === ed.id)
    if (!pr) return
    st.cambiar(
      (p) => {
        const en = p.lib[lista].find((x) => x.id === ed.id)
        if (!en) return
        en.fx = structuredClone(pr.fx)
        delete en.ed
      },
      { ya: true },
    )
    cerrar()
  }
  return (
    <G t="Editar">
      <div className="row">
        <label>Nombre</label>
        <input type="text" value={nm} onChange={(e) => setNm(e.currentTarget.value)} />
      </div>
      {ed.fx ? (
        <>
          <div className="row">
            <label>{fx.k ? 'Duración (s)' : exitOnly ? 'Duración de la salida (s)' : 'Duración (s)'}</label>
            <input type="number" step={0.05} min={0.05} max={10} value={D} onChange={(e) => setD(e.currentTarget.value)} />
          </div>
          {fx.k ? (
            <div className="msg mut" style={{ margin: '2px 0 8px' }}>
              Es lo único que se ajusta. Las transiciones que ya usan este estilo cambian su largo.
            </div>
          ) : (
            <>
              {fx.u === 'char' || fx.u === 'word' ? (
                <div className="row">
                  <label>Entre {fx.u === 'char' ? 'letras' : 'palabras'} (s)</label>
                  <input type="number" step={0.01} min={0} value={stv} onChange={(e) => setSt(e.currentTarget.value)} />
                </div>
              ) : null}
              {exitOnly ? null : (
                <>
                  <div className="msg mut" style={{ margin: '4px 0 6px' }}>
                    Curva (toca una)
                  </div>
                  <div className="curvegrid">
                    {LF_CURVES.map(([k, n]) => (
                      <div key={k} className={`cv ${k === ez ? 'on' : ''}`} onClick={() => setEz(k)}>
                        <GraficaCurva name={k} punto />
                        {n}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {pre && ed.ed ? (
            <button className="gorow" style={{ marginBottom: 8 }} onClick={restaurar}>
              <span>↺ Volver a la original</span>
            </button>
          ) : null}
        </>
      ) : null}
      <div className="row">
        <textarea value={nota} onChange={(e) => setNota(e.currentTarget.value)} />
      </div>
      <div className="bt">
        <button className="primary" onClick={guardar}>
          Guardar
        </button>
        <button onClick={cerrar}>Cancelar</button>
      </div>
    </G>
  )
}

/* ---------- Configurar varios (multi) ---------- */
function Multi({ c, s, P }: { c: Clip; s: Pantalla; P: Proyecto }) {
  const st = useEditor.getState()
  const list = txtList(P),
    sel = new Set(s.sel || [])
  const setSel = (ids: string[]) => st.setNAV([...st.NAV.slice(0, -1), { ...s, sel: ids }])
  const W = Math.round(P.w / 2),
    H = Math.round(P.h / 2)
  const todos = sel.size === list.length && list.length > 0
  return (
    <>
      <button className="primary" style={{ width: '100%', marginBottom: 8 }} onClick={() => setSel(todos ? [] : list.map((x) => x.id))}>
        {todos ? '☐ Quitar todos' : '☑ Seleccionar todos'}
      </button>
      <div className="msg" style={{ marginBottom: 8 }}>
        <b>{sel.size}</b> de {list.length} marcados
      </div>
      {sel.size ? (
        <>
          <G t={`Estilo de los ${sel.size} marcados`}>
            <S l="Grueso" k="weight" o={GRUESOS} />
            <RN l="Tamaño (px)" k="size" st={1} min={8} max={400} />
            <R l="Espaciado" k="ls" min={-40} max={60} st={0.5} />
            <RN l="X" k="x" min={-W} max={W} st={1} />
            <RN l="Y" k="y" min={-H} max={H} st={1} />
            <R l="Escala" k="s" min={0.1} max={4} st={0.01} />
            <R l="Opacidad" k="o" min={0} max={1} st={0.01} />
          </G>
          <Ir l="Animación (biblioteca)" go="lib" v={libName(P, objetivos()[0] || c)} />
          <Ir
            l="Copiar el estilo de este subtítulo a los marcados"
            onClick={() => {
              st.cambiar(
                (p) => {
                  const src = p.clips.find((x) => x.id === c.id)!
                  for (const o of p.clips) if (sel.has(o.id) && o.id !== c.id) for (const k of STYLE_TXT) o[k] = src[k]
                },
                { ya: true },
              )
              st.avisar('Estilo copiado a ' + Math.max(0, sel.size - (sel.has(c.id) ? 1 : 0)) + ' subtítulos')
            }}
          />
        </>
      ) : (
        <div className="msg mut" style={{ marginBottom: 8 }}>
          Marca al menos un subtítulo abajo.
        </div>
      )}
      <G t="Elegir subtítulos">
        {list.map((x, i) => (
          <div key={x.id} className={`libitem ${sel.has(x.id) ? 'on' : ''}`} onClick={() => setSel(sel.has(x.id) ? [...sel].filter((y) => y !== x.id) : [...sel, x.id])}>
            <div className="lt">
              <b>
                {i + 1} · {sn(x.ts)}–{sn(x.te)}
              </b>
              <small>{String(x.text).replace(/\s+/g, ' ').slice(0, 60)}</small>
            </div>
            <span>{sel.has(x.id) ? '☑' : '☐'}</span>
          </div>
        ))}
      </G>
    </>
  )
}

/* ---------- Dividir subtítulos (split) ---------- */
export function chunkText(txt: string, max: number, min: number) {
  const w = String(txt).split(/\s+/).filter(Boolean)
  if (!w.length) return []
  const out: string[] = []
  let cu = ''
  for (const x of w) {
    if (cu && (cu + ' ' + x).length > max) {
      out.push(cu)
      cu = x
    } else cu = cu ? cu + ' ' + x : x
  }
  if (cu) out.push(cu)
  for (let i = out.length - 1; i >= 0 && out.length > 1; i--) {
    if (out[i]!.length >= min) continue
    const j = i > 0 ? i - 1 : i + 1,
      lo = Math.min(i, j),
      a = out[lo]!,
      b = out[lo + 1]!
    if ((a + ' ' + b).length <= max) out.splice(lo, 2, a + ' ' + b)
    else {
      const aw = a.split(' '),
        bw = b.split(' ')
      while ((j < i ? bw : aw).join(' ').length < min && (j < i ? aw : bw).length > 1) {
        if (j < i) {
          if (aw.slice(0, -1).join(' ').length < min) break
          bw.unshift(aw.pop()!)
        } else {
          if (bw.slice(1).join(' ').length < min) break
          aw.push(bw.shift()!)
        }
      }
      out[lo] = aw.join(' ')
      out[lo + 1] = bw.join(' ')
    }
  }
  return out
}
function Split({ s, P }: { s: Pantalla; P: Proyecto }) {
  const st = useEditor.getState()
  const selId = useEditor((x) => x.selId)
  const mode = s.mode || 'manual',
    list = txtList(P)
  const setS = (o: Partial<Pantalla>) => st.setNAV([...st.NAV.slice(0, -1), { ...s, ...o }])
  if (mode === 'manual')
    return (
      <>
        <ModoSplit mode={mode} setS={setS} />
        <div className="msg mut" style={{ marginBottom: 8 }}>
          Toca un subtítulo. Elige dónde cortarlo, o únelo con el anterior o el siguiente.
        </div>
        {list.map((x, i) => {
          const open = s.open === x.id
          const w = String(x.text).split(/\s+/).filter(Boolean)
          return (
            <div key={x.id} className="subrow">
              <div
                className={`it ${x.id === selId ? 'sel' : ''}`}
                onClick={() => {
                  st.pause()
                  st.seleccionar(x.id, [...st.NAV.slice(0, -1), { ...s, open: open ? null : x.id, cut: null }])
                  st.irA(x.ts)
                }}
              >
                <span className="n">{i + 1}</span>
                <span className="t">
                  {sn(x.ts)}–{sn(x.te)}
                </span>
                <span className="l">{String(x.text).replace(/\s+/g, ' ')}</span>
              </div>
              {open ? (
                <div className="subed">
                  <div className="msg mut" style={{ marginBottom: 6 }}>
                    Toca la palabra donde termina el primer pedazo:
                  </div>
                  <div className="wds">
                    {w.map((t, k) => (
                      <span key={k} className={`wd ${s.cut === k ? 'on' : ''} ${k === w.length - 1 ? 'dis' : ''}`} onClick={() => setS({ cut: k })}>
                        {t}{' '}
                      </span>
                    ))}
                  </div>
                  <div className="bt" style={{ marginTop: 8 }}>
                    <button className="primary" disabled={s.cut == null || w.length < 2} onClick={() => cortar(x.id, s.cut!, setS)}>
                      ✂ Dividir aquí
                    </button>
                    <button disabled={i === 0} onClick={() => unir(x.id, 'prev', setS)}>
                      ↑ Unir con el anterior
                    </button>
                    <button disabled={i === list.length - 1} onClick={() => unir(x.id, 'next', setS)}>
                      ↓ Unir con el siguiente
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </>
    )
  const mx = s.max || 28,
    mn = s.min || 10
  let total = 0
  const sample: string[] = []
  for (const c of list) {
    const p = chunkText(String(c.text), mx, mn)
    total += p.length
    for (const x of p) if (sample.length < 6) sample.push(x)
  }
  return (
    <>
      <ModoSplit mode={mode} setS={setS} />
      <div className="msg mut" style={{ marginBottom: 8 }}>
        Parte todos los subtítulos para que cada uno tenga entre un mínimo y un máximo de letras.
      </div>
      <G t="Letras por subtítulo">
        <div className="row">
          <label>Máximo</label>
          <input type="number" min={8} max={80} value={mx} onChange={(e) => setS({ max: clamp(parseInt(e.currentTarget.value) || 28, 8, 80) })} />
        </div>
        <div className="row">
          <label>Mínimo</label>
          <input type="number" min={1} max={60} value={mn} onChange={(e) => setS({ min: clamp(parseInt(e.currentTarget.value) || 10, 1, Math.max(1, mx - 3)) })} />
        </div>
      </G>
      <G t="Resultado">
        <div className="msg">
          {list.length} subtítulos → <b>{total}</b>
        </div>
        {sample.map((p, i) => (
          <div key={i} className="it">
            <span className="t">{p.length} letras</span>
            <span className="l">{p}</span>
          </div>
        ))}
      </G>
      <button className="primary" style={{ width: '100%' }} disabled={total === list.length} onClick={() => dividirTodos(mx, mn)}>
        Dividir todos
      </button>
    </>
  )
}
const ModoSplit = ({ mode, setS }: { mode: string; setS: (o: Partial<Pantalla>) => void }) => (
  <div className="bt" style={{ marginBottom: 10 }}>
    <button className={mode === 'manual' ? 'primary' : ''} style={{ flex: 1 }} onClick={() => setS({ mode: 'manual' })}>
      Manual
    </button>
    <button className={mode === 'letters' ? 'primary' : ''} style={{ flex: 1 }} onClick={() => setS({ mode: 'letters' })}>
      Por letras
    </button>
  </div>
)
function dividirTodos(max: number, min: number) {
  const st = useEditor.getState()
  st.cambiar(
    (P) => {
      const out: Clip[] = []
      for (const c of P.clips) {
        if (c.lane !== 'txt') {
          out.push(c)
          continue
        }
        const parts = chunkText(String(c.text), max, min)
        if (parts.length < 2) {
          out.push(c)
          continue
        }
        const tot = parts.reduce((a, x) => a + x.length, 0),
          len = c.te - c.ts
        let t = c.ts
        const wt = c.wt as unknown[] | undefined
        parts.forEach((x, i) => {
          const d = (len * x.length) / tot,
            n = i === 0 ? c : { ...structuredClone(c), id: uid() }
          n.text = x
          n.ts = +t.toFixed(2)
          n.te = +(i === parts.length - 1 ? c.te : t + d).toFixed(2)
          t += d
          if (wt && wt.length === String(c.text).split(/\s+/).filter(Boolean).length) {
            const k0 = parts.slice(0, i).join(' ').split(/\s+/).filter(Boolean).length,
              k1 = k0 + x.split(/\s+/).filter(Boolean).length
            n.wt = wt.slice(k0, k1)
          } else delete n.wt
          out.push(n)
        })
      }
      P.clips = out
    },
    { ya: true },
  )
  st.avisar('Subtítulos divididos')
}
function cortar(id: string, k: number, setS: (o: Partial<Pantalla>) => void) {
  const st = useEditor.getState()
  st.cambiar(
    (P) => {
      const c = P.clips.find((x) => x.id === id)
      if (!c) return
      const w = String(c.text).split(/\s+/).filter(Boolean)
      if (w.length < 2 || k >= w.length - 1) return
      const a = w.slice(0, k + 1).join(' '),
        b = w.slice(k + 1).join(' ')
      let cut = +(c.ts + ((c.te - c.ts) * a.length) / (a.length + b.length)).toFixed(2)
      const wt = c.wt as number[][] | undefined
      const hw = wt && wt.length === w.length
      if (hw) cut = +((wt[k]![2]! + wt[k + 1]![1]!) / 2).toFixed(2)
      const n: Clip = { ...structuredClone(c), id: uid(), text: b, ts: cut }
      c.text = a
      const te = c.te
      c.te = cut
      n.te = te
      if (hw) {
        n.wt = wt.slice(k + 1)
        c.wt = wt.slice(0, k + 1)
      } else {
        delete c.wt
        delete n.wt
      }
      P.clips.splice(P.clips.indexOf(c) + 1, 0, n)
    },
    { ya: true },
  )
  setS({ cut: null, open: id })
  st.avisar('Dividido')
}
function unir(id: string, dir: 'prev' | 'next', setS: (o: Partial<Pantalla>) => void) {
  const st = useEditor.getState()
  let keep = ''
  st.cambiar(
    (P) => {
      const l = txtList(P),
        c = l.find((x) => x.id === id)!,
        i = l.indexOf(c),
        o = l[dir === 'prev' ? i - 1 : i + 1]
      if (!o) return
      const [a, b] = dir === 'prev' ? [o, c] : [c, o]
      a.text = String(a.text).trim() + ' ' + String(b.text).trim()
      a.ts = Math.min(a.ts, b.ts)
      a.te = Math.max(a.te, b.te)
      if (a.wt && b.wt) a.wt = (a.wt as unknown[]).concat(b.wt as unknown[])
      else delete a.wt
      P.clips = P.clips.filter((x) => x !== b)
      keep = a.id
    },
    { ya: true },
  )
  if (keep) {
    useEditor.setState({ selId: keep })
    setS({ open: keep, cut: null })
    st.avisar('Unidos')
  }
}

/* ---------- Líneas y estilo (lines) ---------- */
function Lines({ c, s, P }: { c: Clip; s: Pantalla & { mk?: number[]; lo?: number | null; lc?: number | null }; P: Proyecto }) {
  const st = useEditor.getState()
  // si el texto tiene saltos de línea y aún no está en líneas, se arma (como el artefacto)
  useEffect(() => {
    if (!(Array.isArray(c.ln) && c.ln.length > 1) && /\n/.test(String(c.text))) {
      st.cambiarClip(c.id, (x) => {
        const rows = String(x.text).split('\n').map((r) => r.trim()).filter(Boolean),
          lh = (x.size || 60) * 1.15
        x.ln = rows.map((r, i) => ({ n: Math.max(1, r.split(/\s+/).filter(Boolean).length), x: 0, y: Math.round((i - (rows.length - 1) / 2) * lh), size: x.size || 60, weight: x.weight || 700 }))
        if ((x.ln as unknown[]).length < 2) delete x.ln
      })
    }
  }, [c.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const ln = Array.isArray(c.ln) && c.ln.length > 1 ? (c.ln as { n: number; x: number; y: number; size: number; weight: number; color?: string }[]) : null
  if (!ln)
    return hasSty(c) ? <GruposEstilo c={c} /> : <div className="msg mut">Este texto no está combinado en varias líneas ni tiene un estilo copiado.</div>
  const L: string[] = txLines(c.text, ln),
    W = Math.round(P.w / 2),
    H = Math.round(P.h / 2)
  const mk = (s.mk || []).filter((i) => i < ln.length)
  const setS = (o: Record<string, unknown>) => st.setNAV([...st.NAV.slice(0, -1), { ...s, ...o } as Pantalla])
  const cuentas = () => L.map((x) => x.split(/\s+/).filter(Boolean).length)
  return (
    <>
      <GruposEstilo c={c} />
      <G t="Unir o separar líneas">
        <div className="msg mut" style={{ marginBottom: 6 }}>
          Marca las líneas que van juntas y toca «Juntar las marcadas». Para separar palabras de una línea, toca ✂.
        </div>
        {ln.map((_, i) => {
          const on = mk.includes(i),
            op = s.lo === i,
            w = String(L[i] || '').split(/\s+/).filter(Boolean)
          return (
            <div key={i} className="subrow">
              <div className={`it ${on ? 'sel' : ''}`}>
                <span style={{ flex: 1, display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }} onClick={() => setS({ mk: on ? mk.filter((x) => x !== i) : [...mk, i] })}>
                  <span className="n">{on ? '☑' : '☐'}</span>
                  <span className="l">
                    {i + 1}. {L[i] || ''}
                  </span>
                </span>
                <button style={{ padding: '2px 10px' }} disabled={w.length < 2} onClick={() => setS({ lo: op ? null : i, lc: null })}>
                  ✂
                </button>
              </div>
              {op ? (
                <div className="subed">
                  <div className="msg mut" style={{ marginBottom: 6 }}>
                    Toca la palabra donde termina la primera parte:
                  </div>
                  <div className="wds">
                    {w.map((t, k) => (
                      <span key={k} className={`wd ${s.lc === k ? 'on' : ''} ${k === w.length - 1 ? 'dis' : ''}`} onClick={() => setS({ lc: k })}>
                        {t}{' '}
                      </span>
                    ))}
                  </div>
                  <button
                    className="primary"
                    style={{ marginTop: 8, width: '100%' }}
                    disabled={s.lc == null}
                    onClick={() => {
                      const k = s.lc!,
                        cnt = cuentas()
                      if (k >= cnt[i]! - 1) return
                      st.cambiarClip(c.id, (x) => {
                        const l = x.ln as typeof ln
                        l.forEach((q, j) => (q.n = cnt[j]!))
                        const q = l[i]!,
                          dy = Math.round((q.size || x.size || 60) * 1.15)
                        for (let j = i + 1; j < l.length; j++) l[j]!.y += dy
                        l.splice(i + 1, 0, { n: cnt[i]! - (k + 1), x: q.x, y: q.y + dy, size: q.size, weight: q.weight })
                        q.n = k + 1
                      })
                      st.guardarYa()
                      setS({ lo: null, lc: null, mk: [] })
                      st.avisar('Línea separada')
                    }}
                  >
                    ✂ Separar aquí
                  </button>
                </div>
              ) : null}
            </div>
          )
        })}
        <button
          className="primary"
          style={{ width: '100%', marginTop: 6 }}
          disabled={mk.length < 2}
          onClick={() => {
            const m = mk.slice().sort((a, b) => a - b),
              cnt = cuentas()
            let nm = 0
            st.cambiarClip(c.id, (x) => {
              const l = x.ln as typeof ln
              l.forEach((q, j) => (q.n = cnt[j]!))
              for (let a = m.length - 1; a > 0; a--) {
                if (m[a]! - 1 !== m[a - 1]) continue
                nm++
                l[m[a - 1]!]!.n += l[m[a]!]!.n
                l.splice(m[a]!, 1)
              }
              if (l.length < 2) {
                delete x.ln
                x.text = String(x.text).replace(/\s*\n\s*/g, ' ')
              }
            })
            st.guardarYa()
            if (!nm) return st.avisar('Marca líneas que estén seguidas')
            setS({ mk: [], lo: null, lc: null })
            st.avisar('Líneas juntadas')
          }}
        >
          Juntar las marcadas{mk.length > 1 ? ` (${mk.length})` : ''}
        </button>
      </G>
      {ln.map((q, i) => (
        <G key={i} t={`Línea ${i + 1} · «${(L[i] || '').slice(0, 24)}»`}>
          {i < ln.length - 1 ? <N l="Palabras" k={`ln.${i}.n`} st={1} min={1} /> : null}
          <RN l="X" k={`ln.${i}.x`} min={-W} max={W} st={1} />
          <RN l="Y" k={`ln.${i}.y`} min={-H} max={H} st={1} />
          <RN l="Tamaño" k={`ln.${i}.size`} min={8} max={Math.round(P.h * 0.7)} st={1} />
          {q.color ? <C l="Color" k={`ln.${i}.color`} /> : null}
          <div className="row">
            <label>Grueso</label>
            <select
              value={q.weight}
              onChange={(e) => {
                const v = +e.currentTarget.value
                st.cambiarClip(c.id, (x) => void ((x.ln as typeof ln)[i]!.weight = v))
                st.guardarYa()
              }}
            >
              {GRUESOS.map(([w, n]) => (
                <option key={w} value={w}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </G>
      ))}
      <Ir
        l="Juntar en una sola línea"
        onClick={() => {
          st.cambiarClip(c.id, (x) => void delete x.ln)
          st.guardarYa()
        }}
      />
    </>
  )
}

/* ---------- Estilo desde una imagen (txtref): Gemini mira la foto y copia el estilo ---------- */
function Txtref({ c }: { c: Clip }) {
  const [cual, setCual] = useState('')
  const [todos, setTodos] = useState(false)
  const [msg, setMsg] = useState('')
  return (
    <>
      <div className="msg mut" style={{ marginBottom: 8 }}>
        Sube una imagen donde se vea el texto que te gusta. Copio su letra, colores (y degradado), textura, contorno, sombra, caja de fondo, cursiva, mayúsculas, tamaño y posición. Todo se puede retocar después en «Texto y letra».
      </div>
      <G t="Imagen">
        <div className="row">
          <label style={{ display: 'none' }}>Cuál texto</label>
          <input type="text" id="trWhich" placeholder="¿Cuál texto? (opcional, ej: el título de arriba)" value={cual} onChange={(e) => setCual(e.currentTarget.value)} />
        </div>
        <label className="row chk" style={{ gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.currentTarget.checked)} /> Aplicar a todos los textos
        </label>
        <label className="fbtn" style={{ width: '100%' }}>
          📷 Subir imagen
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) void estiloDesdeImagen(c.id, f, cual, todos, setMsg)
            }}
          />
        </label>
        <div className="msg" id="trMsg" data-informe="1" style={{ marginTop: 6 }}>
          {msg}
        </div>
      </G>
    </>
  )
}

/* ---------- Piezas del frame (pcs / pc) ---------- */
function Pcs({ c, s }: { c: Clip; s: Pantalla }) {
  const st = useEditor.getState()
  const only = c.pm === 'only'
  const n = (c.pcs || []).length
  const [txt, setTxt] = useState(String(s.txt || ''))
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const lib = useEditor((x) => x.P.lib.frmAnim)
  const nombreAnim = (p: Pieza) => {
    const e = (lib || []).find((x) => x.id === p.anim)
    return e ? e.name : (ANIM_LAB[(p.ai as string) || 'pop'] || 'Ninguna') + (p.ao && p.ao !== 'none' ? ' → ' + ANIM_LAB[p.ao as string] : '')
  }
  const separar = async () => {
    setOcupado(true)
    try {
      await separarConIA(c.id, txt, setMsg)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <>
      <G t="El resto del frame">
        <div className="bt">
          <button className={only ? '' : 'primary'} style={{ flex: 1 }} onClick={() => void rehacerFondo(c.id, (x) => (x.pm = 'full'))}>
            Usar el frame completo
          </button>
          <button className={only ? 'primary' : ''} style={{ flex: 1 }} onClick={() => void rehacerFondo(c.id, (x) => (x.pm = 'only'))}>
            Solo las piezas
          </button>
        </div>
        <div className="msg mut" style={{ marginTop: 6 }}>
          {only ? 'Solo se usan las piezas que separes. Lo demás de la imagen (por ejemplo la persona) no aparece.' : 'El frame se usa entero. Lo que no separes se queda quieto; solo se animan las piezas.'}
        </div>
      </G>
      <G t="Qué separar">
        <div className="row">
          <label style={{ display: 'none' }}>Qué separar</label>
          <textarea id="pcsTxt" placeholder="Ej: la caja de comentarios y las flechas" value={txt} onChange={(e) => setTxt(e.currentTarget.value)} />
        </div>
        <button className="primary" style={{ width: '100%', marginBottom: 8 }} disabled={ocupado} data-ocupado={ocupado ? '1' : undefined} onClick={() => void separar()}>
          {ocupado ? 'Separando…' : '✂ Separar con IA'}
        </button>
        <label className="fbtn" style={{ width: '100%' }}>
          📄 Cargar piezas (archivo)
          <input
            type="file"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) void piezasDesdeArchivo(c.id, f, setMsg)
            }}
          />
        </label>
        <div className="msg" id="pcsMsg" data-informe="1" style={{ marginTop: 6 }}>
          {msg}
        </div>
      </G>
      {n ? (
        <G t={`Objetos separados (${n})`}>
          {c.pcs!.map((p) => (
            <div key={p.id} className="libitem" onClick={() => st.setNAV([...st.NAV, { t: 'pc', pid: p.id }])}>
              {p.kind === 'img' && p.a && ASSET[p.a] ? (
                <img className="pcth" src={ASSET[p.a]!.url} alt="" />
              ) : p.kind === 'svg' ? (
                <svg className="pcth" viewBox={(p.vb as number[]).join(' ')} preserveAspectRatio="xMidYMid meet" dangerouslySetInnerHTML={{ __html: String(p.svg) }} />
              ) : null}
              <div className="lt">
                <b>
                  {PCTYPES[p.tp || 'objeto'] || 'Objeto'} · {p.nm}
                </b>
                <small>
                  Entra a los {p.dl || 0} s · {nombreAnim(p)}
                </small>
              </div>
              <button
                title="Quitar"
                onClick={(e) => {
                  e.stopPropagation()
                  void quitarPieza(c.id, p.id)
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <Ir l="Quitar todos" onClick={() => void quitarPieza(c.id, null)} />
        </G>
      ) : null}
    </>
  )
}
const PCTYPES: Record<string, string> = { casilla: 'Casilla', texto: 'Texto', flecha: 'Flecha', linea: 'Línea', imagen: 'Imagen', icono: 'Ícono', boton: 'Botón', fondo: 'Fondo', calendario: 'Calendario', grafico: 'Gráfico', objeto: 'Objeto' }
function Pc({ c, s, P }: { c: Clip; s: Pantalla; P: Proyecto }) {
  const p = piezaDe(c, s)
  const st = useEditor.getState()
  if (!p) return <div className="msg">Ese objeto ya no existe.</div>
  const lib = P.lib[p.tp === 'texto' ? 'txtAnim' : 'frmAnim'] || [],
    ln = lib.find((x) => x.id === p.anim)
  return (
    <>
      <G t={PCTYPES[p.tp || 'objeto'] || 'Pieza'}>
        <div className="row">
          <label>Nombre</label>
          <input type="text" value={p.nm} onChange={(e) => st.cambiarClip(c.id, (x) => void ((x.pcs || []).find((q) => q.id === p.id)!.nm = e.currentTarget.value))} />
        </div>
        <S l="Es un/a" k="pc.tp" o={Object.entries(PCTYPES)} />
        <div className="row">
          <label>Cómo es</label>
          <textarea
            placeholder="Textos, colores, íconos… (va al encargo del video final)"
            value={String(p.desc || '')}
            onChange={(e) => st.cambiarClip(c.id, (x) => void ((x.pcs || []).find((q) => q.id === p.id)!.desc = e.currentTarget.value))}
          />
        </div>
      </G>
      <G t="Animación">
        <Ir l={p.tp === 'texto' ? 'Animación de texto (biblioteca)' : 'Animación (biblioteca)'} v={ln ? ln.name : '(ninguna)'} onClick={() => st.setNAV([...st.NAV, { t: 'lib', pid: p.id }])} />
      </G>
      <G t="Movimiento base">
        {ln ? (
          <div className="msg mut" style={{ marginBottom: 6 }}>
            La entrada la da la animación de la biblioteca. Aquí solo cuenta la salida.
          </div>
        ) : (
          <>
            <S l="Entrada" k="pc.ai" o={ANIMS()} />
            <R l="Distancia" k="pc.ds" min={0} max={400} st={5} />
          </>
        )}
        <S l="Salida" k="pc.ao" o={ANIMS()} />
        <N l="Dura la salida (s)" k="pc.od" st={0.05} min={0.05} max={10} />
        <R l="Opacidad" k="pc.o" min={0} max={1} st={0.01} />
        <div style={{ borderTop: '1px solid var(--line)', margin: '12px 0 8px' }} />
        <N l="Aparece a los (s)" k="pc.dl" st={0.05} min={0} />
        <N l="Dura (s)" k="pc.ad" st={0.05} min={0.05} max={10} />
        <div className="msg mut">Desde que empieza el frame · es el segundo {fmtS(c.ts + (p.dl || 0))} del video.</div>
        <Ir
          l="📍 Que aparezca donde está el cursor"
          onClick={() => {
            const T = useEditor.getState().T
            st.cambiarClip(c.id, (x) => void ((x.pcs || []).find((q) => q.id === p.id)!.dl = +clamp(T - x.ts, 0, Math.max(0, x.te - x.ts - 0.1)).toFixed(2)))
            st.guardarYa()
          }}
        />
      </G>
    </>
  )
}

/* ---------- la pantalla que toca ---------- */
export function PantallaActual({ c, s }: { c: Clip; s: Pantalla }) {
  const P = useEditor((x) => x.P)
  switch (s.t) {
    case 'cfg':
      return <Cfg c={c} P={P} />
    case 'font':
      return <Font P={P} />
    case 'place':
      return <Place c={c} P={P} />
    case 'anim':
      return <Anim c={c} P={P} />
    case 'zbox':
      return <Zbox c={c} P={P} />
    case 'curve':
      return <Curve c={c} />
    case 'lib':
      return <Lib c={c} s={s} P={P} />
    case 'multi':
      return <Multi c={c} s={s} P={P} />
    case 'split':
      return <Split s={s} P={P} />
    case 'lines':
      return <Lines c={c} s={s} P={P} />
    case 'txtref':
      return <Txtref c={c} />
    case 'pcs':
      return <Pcs c={c} s={s} />
    case 'pc':
      return <Pc c={c} s={s} P={P} />
    default:
      return null
  }
}

/** Cambia los parámetros de una animación de la biblioteca (la usan el editor de la biblioteca y la voz). */
export function editarEntradaBiblioteca(
  p: Proyecto,
  lista: keyof Proyecto['lib'],
  id: string,
  o: { nombre?: string; nota?: string; d?: number; st?: number; ez?: string; restaurar?: boolean },
): string {
  const en = p.lib[lista].find((x) => x.id === id)
  if (!en) return 'No existe esa animación en la biblioteca.'
  if (o.nombre?.trim()) en.name = o.nombre.trim()
  if (o.nota != null) en.note = o.nota.trim()
  if (o.restaurar) {
    const pr = PRESETS.find((x) => x.id === id)
    if (pr) {
      en.fx = structuredClone(pr.fx)
      delete en.ed
    }
    return 'ok'
  }
  if (!en.fx) return 'ok'
  const f = en.fx as Record<string, any>
  const exitOnly = f.ex && (f.d || 0) <= 0.02
  const d = o.d
  if (f.k) {
    if (d != null && Number.isFinite(d) && d >= 0.2) {
      f.d = +Math.min(10, d).toFixed(2)
      for (const c of p.clips)
        if (c.lane === 'trn' && c.style === en.id) {
          c.te = +(c.ts + f.d).toFixed(2)
          if (c.te > p.dur) p.dur = Math.ceil(c.te)
        }
    }
  } else {
    if (d != null && Number.isFinite(d) && d > 0) {
      if (exitOnly) f.ex.d = d
      else {
        const k = d / Math.max(0.01, f.d || 0.4)
        f.d = d
        if (f.spr) f.spr = [f.spr[0], +(f.spr[1] / k).toFixed(2)]
        if (f.bd) f.bd *= k
        if (f.od) f.od *= k
        if (f.wash) {
          f.wash.dl *= k
          f.wash.d *= k
        }
      }
    }
    if (o.st != null && Number.isFinite(o.st) && o.st >= 0 && (f.u === 'char' || f.u === 'word')) f.st = o.st
    if (o.ez && !exitOnly) {
      f.ez = o.ez
      if (f.bez) f.bez = o.ez
      if (o.ez === 'spr') {
        if (!f.spr) f.spr = [0.3, 15]
      } else delete f.spr
    }
  }
  en.ed = true
  return 'ok'
}
