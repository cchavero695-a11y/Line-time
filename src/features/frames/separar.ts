// Separar objetos de un frame con IA (Gemini mira la imagen) o desde un archivo de piezas.
// Igual que pcsRun / pcsFinish / pcsFromFile del artefacto; la IA de Claude se cambia por Gemini con la clave del usuario.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEditor } from '../../store/editorStore'
import { ASSET } from '../../store/archivos'
import type { Clip } from '../../model/proyecto'
import { leerClave } from '../voz/claves'
import { loadImg, pcsBuild, rebuildAll, rebuildBase } from './piezas.js'

const claveGemini = () => leerClave('linetime_gemini_key') // la misma clave que la voz (⚙)
function conLimite(url: string, init: RequestInit, ms: number) {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  return fetch(url, { ...init, signal: ac.signal }).finally(() => clearTimeout(t))
}
const MODELOS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.6-flash'] // medido: el lite encuentra las cajas casi al píxel en ~3 s

const PROMPT = (w: number, h: number, txt: string) => `Eres un asistente de edición de video. La imagen adjunta es un FRAME de ${w}x${h} px. El usuario quiere separar SOLO estos objetos para animarlos cada uno por su lado: «${txt}».

Responde SOLO con un JSON válido con esta forma:
{"mode":"full"|"only","pieces":[ ... ]}

Coordenadas: usa tu formato normal de detección, enteros de 0 a 1000 sobre la imagen COMPLETA.
Cada pieza es de uno de estos dos tipos:
- {"name":"nombre corto","type":"casilla"|"texto"|"imagen"|"icono"|"boton"|"fondo"|"calendario"|"grafico"|"objeto","kind":"box","box_2d":[ymin,xmin,ymax,xmax],"radius":0..0.5}  objeto con forma de caja, tarjeta, nodo, ícono o imagen. box_2d encierra el objeto COMPLETO, con su borde pero sin su sombra. radius es el redondeo de las esquinas como fracción del lado más corto (0 = esquinas rectas, 0.5 = píldora o círculo). Lo que está DENTRO de la caja (textos, dibujitos, botones) viaja con la caja: NO lo separes como pieza aparte.
- {"name":"nombre corto","type":"flecha"|"linea","kind":"line","points":[[y,x],...],"col":"#rrggbb","head":"none"|"end"|"start"|"both"}  línea, flecha o conector delgado. points sigue el CENTRO del trazo de punta a punta, en orden: 2 puntos si es recta, de 6 a 10 si es curva. col es el color del trazo. head dice dónde hay punta de flecha (ignora los circulitos de conexión).

Reglas:
- "type" dice qué es el objeto: casilla (caja, tarjeta, nodo, campo), texto (un texto suelto que no está dentro de una caja), imagen, icono, boton, fondo, calendario, grafico, flecha o linea.
- Solo lo que pidió el usuario, ni más ni menos. Una pieza por cada objeto (cada flecha es su propia pieza; ordénalas de izquierda a derecha).
- Nunca incluyas personas ni el fondo.
- "mode": "only" si el usuario dice que algo de la imagen NO se usa (por ejemplo «la persona no va», «es solo una referencia»), o si hay una persona o foto que él no pidió; solo se usarán las piezas. "full" si dice que todo va («todo en la imagen va») o el frame es una pantalla completa que se usa entera.
- Si pide «el fondo», entrégalo como una pieza "box" con el área del fondo propio del frame (por ejemplo el panel blanco con puntitos), sin la persona ni la foto. Si el fondo o un objeto grande contiene otras cosas que el usuario TAMBIÉN pidió (por ejemplo la fecha y el calendario dentro del fondo), entrega cada una como pieza aparte: lo de adentro se quita solo del recorte del grande.
- Si no ves lo que pide, responde {"mode":"full","pieces":[]}.`

/** Las coordenadas de Gemini (0-1000, y antes que x) pasan al formato del artefacto (0-1, x antes que y). */
export function aFormatoArtefacto(js: any) {
  const list = js && Array.isArray(js.pieces) ? js.pieces : Array.isArray(js) ? js : []
  const k = (v: unknown) => Math.min(1, Math.max(0, +(v as number) / 1000))
  const pieces = list.map((it: any) => {
    if (!it || typeof it !== 'object') return it
    const o = { ...it }
    if (Array.isArray(it.box_2d) && it.box_2d.length >= 4 && !it.bb) {
      const [y0, x0, y1, x1] = it.box_2d.map(k)
      o.bb = [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)]
      if (!o.kind) o.kind = 'box'
    }
    if (Array.isArray(it.points) && !it.pts) {
      o.pts = it.points.filter((p: any) => Array.isArray(p) && p.length >= 2).map((p: any) => [k(p[1]), k(p[0])])
      if (!o.kind) o.kind = 'line'
    }
    return o
  })
  return { mode: js?.mode, pieces }
}

const jsonSuelto = (t: string) => {
  const a = String(t || '').indexOf('{'),
    b = String(t || '').lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    return JSON.parse(t.slice(a, b + 1))
  } catch {
    return null
  }
}

async function aJpeg(im: HTMLImageElement, max = 1400, q = 0.9): Promise<string> {
  const w = im.naturalWidth,
    h = im.naturalHeight,
    sc = Math.min(1, max / Math.max(w, h))
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(w * sc))
  cv.height = Math.max(1, Math.round(h * sc))
  cv.getContext('2d')!.drawImage(im, 0, 0, cv.width, cv.height)
  return cv.toDataURL('image/jpeg', q).split(',')[1]!
}

/** Pide a Gemini (con la imagen) y devuelve el texto. Prueba los modelos en orden si uno falla o no tiene cupo. */
export async function geminiConImagen(prompt: string, imagenes: string[], ms = 45000): Promise<{ texto: string; modelo: string }> {
  const clave = claveGemini()
  if (!clave) throw new Error('Falta tu clave de Gemini: ponla en ⚙ (junto al botón de voz).')
  let ultimo = ''
  for (const m of MODELOS) {
    try {
      const r = await conLimite(
        `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': clave },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [...imagenes.map((d) => ({ inlineData: { mimeType: 'image/jpeg', data: d } })), { text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2, ...(m.includes('lite') ? {} : { thinkingConfig: { thinkingLevel: 'low' } }) },
          }),
        },
        ms,
      )
      if (!r.ok) {
        ultimo = r.status === 429 ? 'Gemini no tiene cupo ahora mismo (límite gratis). Espera un minuto.' : r.status === 400 || r.status === 403 ? 'Gemini no aceptó la clave.' : `Gemini respondió con error ${r.status}.`
        if (r.status === 400 || r.status === 403) break
        continue
      }
      const j = await r.json()
      const texto = (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('')
      if (texto) return { texto, modelo: m }
      ultimo = 'Gemini no devolvió nada.'
    } catch (e) {
      ultimo = (e as Error)?.name === 'AbortError' || /tiempo/i.test(String(e)) ? 'Gemini tardó demasiado.' : 'No pude conectar con Gemini.'
    }
  }
  throw new Error(ultimo || 'Gemini no respondió.')
}

/** Copia del clip para trabajar sin tocar el proyecto hasta el final (así es un solo paso de deshacer). */
const copia = (id: string): Clip | null => {
  const c = useEditor.getState().P.clips.find((x) => x.id === id)
  return c ? (JSON.parse(JSON.stringify(c)) as Clip) : null
}
function guardar(id: string, c: Clip) {
  const st = useEditor.getState()
  st.cambiarClip(id, (x) => {
    x.pcs = c.pcs
    x.pm = c.pm
    x.ab = c.ab
  })
  st.guardarYa()
}

/** Termina igual que pcsFinish: recorta, borra del fondo, guarda y lleva el cursor a donde se ven las piezas. */
export async function terminarPiezas(id: string, js: any, msg: (t: string) => void, extra = ''): Promise<number> {
  const dat = aFormatoArtefacto(js)
  if (!dat.pieces.length) {
    msg('No encontré esas piezas en el frame. Pídelas de otra forma, por ejemplo «la caja de la izquierda y la flecha de abajo».')
    return 0
  }
  const c = copia(id)
  if (!c) return 0
  const r = await pcsBuild(c, dat.pieces, dat.mode)
  if (!r.n) {
    msg('No pude recortar esas piezas.')
    return 0
  }
  guardar(id, c)
  // pcsEnsureVisible: el cursor va a donde ya se ven todas las piezas
  const st = useEditor.getState()
  const end = c.ts + Math.max(0.5, ...(c.pcs || []).map((p: any) => (p.dl || 0) + (p.ad || 0.4) + 0.1))
  if (st.T < Math.min(end, c.te - 0.05) || st.T >= c.te) {
    st.pause()
    st.irA(Math.min(end, c.te - 0.1))
  }
  msg(
    `Listo: ${r.n} ${r.n === 1 ? 'objeto separado' : 'objetos separados'}.` +
      (r.mode === 'only' ? ' Usé solo los objetos (lo demás del frame no se usa). Puedes cambiarlo arriba.' : '') +
      (r.mode === 'full' && !r.flat ? ' El fondo no es liso: si ves manchas donde estaban los objetos, usa «Solo las piezas».' : '') +
      extra,
  )
  return r.n
}

let ocupado = false
/** «✂ Separar con IA»: Gemini mira el frame y dice dónde está cada objeto pedido. */
export async function separarConIA(id: string, txt: string, msg: (t: string) => void): Promise<number> {
  if (ocupado) return 0
  const c = useEditor.getState().P.clips.find((x) => x.id === id)
  const a = c?.a ? ASSET[c.a] : undefined
  if (!a) {
    msg('Este frame no tiene imagen.')
    return 0
  }
  if (!txt.trim()) {
    msg('Escribe qué objetos quieres separar. Ej: «la caja de comentarios y las flechas».')
    return 0
  }
  ocupado = true
  try {
    msg('Preparando el frame…')
    const im = await loadImg(a.url)
    const jpg = await aJpeg(im)
    msg('Gemini está mirando el frame…')
    const t0 = performance.now()
    const { texto, modelo } = await geminiConImagen(PROMPT(im.naturalWidth, im.naturalHeight, txt.trim()), [jpg])
    const js = jsonSuelto(texto)
    if (!js) {
      msg('Gemini respondió algo que no entiendo. Prueba otra vez.')
      return 0
    }
    msg('Recortando las piezas…')
    return await terminarPiezas(id, js, msg, ` (${modelo} · ${((performance.now() - t0) / 1000).toFixed(1)} s)`)
  } catch (e) {
    msg('No pude separar las piezas. ' + ((e as Error)?.message || ''))
    return 0
  } finally {
    ocupado = false
  }
}

/** «📄 Cargar piezas (archivo)». */
export async function piezasDesdeArchivo(id: string, f: File, msg: (t: string) => void) {
  try {
    await terminarPiezas(id, JSON.parse(await f.text()), msg)
  } catch (e) {
    msg('No pude leer ese archivo de piezas. ' + ((e as Error)?.message || ''))
  }
}

/** Quitar una pieza (o todas) y rehacer los recortes y el fondo, como el artefacto. */
export async function quitarPieza(id: string, pid: string | null) {
  const c = copia(id)
  if (!c) return
  c.pcs = pid ? (c.pcs || []).filter((p) => p.id !== pid) : []
  if (!c.pcs.length) c.ab = ''
  else await rebuildAll(c)
  guardar(id, c)
}

/** Cambiar «frame completo / solo las piezas» o el tipo de una pieza: se rehace el fondo sin las piezas. */
export async function rehacerFondo(id: string, cambio: (c: Clip) => void) {
  const c = copia(id)
  if (!c) return
  cambio(c)
  await rebuildBase(c)
  guardar(id, c)
}
