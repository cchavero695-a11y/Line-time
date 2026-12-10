// Ventana «📝 Generar subtítulos», como la del artefacto.
import { useRef, useState } from 'react'
import { ASSET } from '../../store/archivos'
import { generarSubtitulos, leerTexto, parseSubs } from './subtitulos'

export function ModalSubtitulos({ cerrar }: { cerrar: () => void }) {
  const [txt, setTxt] = useState('')
  const [rep, setRep] = useState(true)
  const [alinear, setAlinear] = useState(!!ASSET.video?.blob)
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const txtRef = useRef(txt)
  txtRef.current = txt

  const generar = async (raw = txtRef.current) => {
    if (ocupado) return
    setOcupado(true)
    try {
      await generarSubtitulos(raw, { reemplazar: rep, alinear }, setMsg)
      cerrar()
    } catch (e) {
      setMsg('No pude generarlos: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setOcupado(false)
    }
  }

  const cargar = async (f: File) => {
    try {
      const t = (await leerTexto(f)).replace(/^﻿/, '')
      if (!t.trim()) return setMsg('El archivo «' + f.name + '» no tiene texto.')
      setTxt(t)
      const it = parseSubs(t)
      setMsg(
        'Archivo cargado: ' +
          f.name +
          (it.timed ? ' (' + it.length + ' subtítulos' + (it.some((x) => x.w && x.w.length) ? ' con tiempos por palabra' : ' con tiempos') + ')' : ''),
      )
      void generar(t)
    } catch (err) {
      setMsg('No pude leer «' + f.name + '». ' + (err instanceof Error ? err.message : ''))
    }
  }

  return (
    <div className="modal">
      <div className="box">
        <div className="bar">
          <b>📝 Generar subtítulos</b>
          <span className="sp" />
          <button onClick={cerrar}>Cerrar</button>
        </div>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          Carga el archivo de subtítulos (.srt, .vtt o .txt) o pega el texto. Cada bloque del archivo es un subtítulo: se respetan los cortes que trae
          (donde hay pausas). Si pegas texto sin tiempos, una línea = un subtítulo.
        </div>
        <label className="fbtn" style={{ margin: '8px 0' }}>
          📄 Cargar archivo de subtítulos
          <input
            type="file"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) void cargar(f)
            }}
          />
        </label>
        <textarea
          spellCheck={false}
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          placeholder="O pega aquí el texto del video (con o sin tiempos: 0:01.5 - 0:03 Si perdieras todo)…"
          style={{ width: '100%', minHeight: 130, font: '13px/1.45 inherit' }}
        />
        <label className="chk">
          <input type="checkbox" checked={rep} onChange={(e) => setRep(e.target.checked)} /> Borrar los subtítulos que ya hay
        </label>
        <label className="chk">
          <input type="checkbox" checked={alinear} onChange={(e) => setAlinear(e.target.checked)} /> Acomodarlos a la voz del video (escucha el audio)
        </label>
        <div className="bar">
          <button className="primary" disabled={ocupado} onClick={() => void generar()}>
            Generar subtítulos
          </button>
          <span className="msg">{msg}</span>
        </div>
      </div>
    </div>
  )
}
