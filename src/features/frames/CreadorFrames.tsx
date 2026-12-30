// Creador de frames: tu herramienta «Previz 3D» tal cual (public/creador-frames.html), dentro de Line Time.
// Su IA era la de Claude; aquí usa Gemini con la misma clave de la voz (⚙). «Guardar en Line Time» pone el frame
// en el carril FRAME, en el cursor.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef } from 'react'
import { useEditor } from '../../store/editorStore'
import { guardarImagen } from '../../store/archivos'
import { geminiConImagen, jsonSuelto } from '../ia/vision'
import { leerClave } from '../voz/claves'

/** Blob de imagen → JPEG en base64 (lo que espera Gemini). */
function aJpegB64(b: Blob, max = 1600): Promise<string> {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(b)
    const im = new Image()
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight))
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, Math.round(im.naturalWidth * k))
      cv.height = Math.max(1, Math.round(im.naturalHeight * k))
      const g = cv.getContext('2d')!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, cv.width, cv.height)
      g.drawImage(im, 0, 0, cv.width, cv.height)
      URL.revokeObjectURL(u)
      res(cv.toDataURL('image/jpeg', 0.9).split(',')[1]!)
    }
    im.onerror = () => {
      URL.revokeObjectURL(u)
      rej(new Error('No pude leer la imagen.'))
    }
    im.src = u
  })
}

/** Lo mismo que hacía claude.use('sample') en el artefacto: json(pedido, {images, signal}) → objeto. */
const muestra = {
  limits: async () => ({ images: !!leerClave('linetime_gemini_key') }),
  json: async (prompt: string, o: { images?: Blob[]; signal?: AbortSignal } = {}) => {
    const fotos = await Promise.all((o.images || []).map((b) => aJpegB64(b)))
    const pedido = geminiConImagen(prompt, fotos, 90000)
    const corte = new Promise<never>((_, no) => {
      if (o.signal?.aborted) no(Object.assign(new Error('cancelado'), { name: 'AbortError' }))
      o.signal?.addEventListener('abort', () => no(Object.assign(new Error('cancelado'), { name: 'AbortError' })))
    })
    const { texto } = await Promise.race([pedido, corte])
    try {
      return JSON.parse(texto.replace(/^\s*```(?:json)?|```\s*$/g, ''))
    } catch {
      const j = jsonSuelto(texto)
      if (j) return j
      throw new Error('Gemini no devolvió un JSON válido.')
    }
  },
}

/** El frame terminado entra en el carril FRAME, en el cursor, entero dentro del cuadro. */
function guardarFrame(blob: Blob, w: number, h: number) {
  const st = useEditor.getState()
  const id = guardarImagen(blob, `frame-${w}x${h}.png`, w, h)
  const P = st.P
  const ancho = Math.round(Math.min(P.w, (P.h * w) / h))
  const c = st.nuevoClip('frm', { a: id, w: ancho, s: 1, x: 0, y: 0 }, st.T)
  st.setModo('editor')
  st.seleccionar(c.id)
  st.avisar('Frame guardado en el carril FRAME, en el cursor.')
}

export function CreadorFrames() {
  const marco = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    const w = window as any
    w.__ltSample = muestra
    w.__ltGuardarFrame = guardarFrame
    // la voz de Line Time (🎙 o teclado) manda aquí sus órdenes mientras esta pestaña está abierta
    w.__ltOrdenFrames = async (texto: string) => {
      const f = marco.current?.contentWindow as any
      if (!f || typeof f.__ltOrden !== 'function') throw new Error('El creador de frames aún está cargando. Repite la orden.')
      return f.__ltOrden(texto)
    }
    return () => {
      delete w.__ltSample
      delete w.__ltGuardarFrame
      delete w.__ltOrdenFrames
    }
  }, [])
  return <iframe ref={marco} title="Creador de frames" src={`${import.meta.env.BASE_URL}creador-frames.html`} className="block h-full w-full border-0" />
}
