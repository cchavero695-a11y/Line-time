// Separar objetos de un frame con IA (Gemini mira la imagen) o desde un archivo de piezas.
// Igual que pcsRun / pcsFinish / pcsFromFile del artefacto; la IA de Claude se cambia por Gemini con la clave del usuario.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEditor } from '../../store/editorStore'
import { ASSET } from '../../store/archivos'
import type { Clip } from '../../model/proyecto'
import { aJpeg, geminiConImagen, jsonSuelto } from '../ia/vision'
import { loadImg, pcsBuild, rebuildAll, rebuildBase } from './piezas.js'

const PROMPT = (w: number, h: number, txt: string) => `Eres un asistente de edición de video. La imagen adjunta es un FRAME de ${w}x${h} px. El usuario quiere separar SOLO estos objetos para animarlos cada uno por su lado: «${txt}».

Responde SOLO con un JSON válido con esta forma:
{"mode":"full"|"only","pieces":[ ... ]}

Coordenadas: usa tu formato normal de detección, enteros de 0 a 1000 sobre la imagen COMPLETA.
Cada pieza es de uno de estos dos tipos:
- {"name":"nombre corto","type":"casilla"|"texto"|"imagen"|"icono"|"boton"|"fondo"|"calendario"|"grafico"|"objeto","kind":"box","box_2d":[ymin,xmin,ymax,xmax],"radius":0..0.5,"desc":"cómo es"}  objeto con forma de caja, tarjeta, nodo, ícono o imagen. box_2d encierra el objeto COMPLETO, con su borde pero sin su sombra. radius es el redondeo de las esquinas como fracción del lado más corto (0 = esquinas rectas, 0.5 = píldora o círculo). Lo que está DENTRO de la caja (textos, dibujitos, botones) viaja con la caja: NO lo separes como pieza aparte.
- {"name":"nombre corto","type":"flecha"|"linea","kind":"line","points":[[y,x],...],"col":"#rrggbb","head":"none"|"end"|"start"|"both","desc":"cómo es"}  línea, flecha o conector delgado. points sigue el CENTRO del trazo de punta a punta, en orden: 2 puntos si es recta, de 6 a 10 si es curva. col es el color del trazo. head dice dónde hay punta de flecha (ignora los circulitos de conexión).

"desc": cómo se ve la pieza, para que otra persona la pueda dibujar igual SIN verla: los textos exactos que tiene dentro (entre comillas), colores (#rrggbb) de relleno, borde y textos, tipo de letra (gruesa, fina, mayúsculas), íconos o dibujitos, sombra, estilo (plano, cristal, degradado…). Una o dos frases.

Reglas:
- "type" dice qué es el objeto: casilla (caja, tarjeta, nodo, campo), texto (un texto suelto que no está dentro de una caja), imagen, icono, boton, fondo, calendario, grafico, flecha o linea.
- Solo lo que pidió el usuario, ni más ni menos. Una pieza por cada objeto (cada flecha es su propia pieza; ordénalas de izquierda a derecha).
- Nunca incluyas personas ni el fondo.
- "mode": por defecto "full": el gráfico va ENTERO en el video y solo se animan las piezas (lo demás queda quieto). "only" ÚNICAMENTE si el usuario dice que algo de la imagen NO se usa (por ejemplo «la persona no va», «es solo una referencia», «solo esos objetos»), o si hay una persona o foto real que él no pidió.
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
      (r.mode === 'full' && !r.flat ? ' (El fondo no es liso: revisa que no queden manchas donde estaban los objetos.)' : '') +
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
    const jpg = aJpeg(im, im.naturalWidth, im.naturalHeight)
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
