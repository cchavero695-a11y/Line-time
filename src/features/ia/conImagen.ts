// «Estilo desde una imagen» (trRun) y «Analizar una referencia de efecto» (analyzeRefs) del artefacto, con Gemini.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { FONTS, clamp, efxClean, uid } from '../../engine/motor.js'
import { useEditor } from '../../store/editorStore'
import type { Clip } from '../../model/proyecto'
import { hex2, rgb2 } from '../frames/piezas.js'
import { aJpeg, geminiConImagen, jsonSuelto } from './vision'

const TR_PROMPT = (w: number, h: number, which: string) =>`Eres un diseñador de motion graphics. La imagen adjunta mide ${w}x${h} px. Mira ${which?`el texto «${which}»`:'el texto principal'} y describe su estilo con precisión. Si el texto está repartido en varias líneas o bloques con distinto tamaño, grosor o posición (por ejemplo una palabra gigante y otras chicas), descríbelas una por una, en orden de lectura.

Responde SOLO con un JSON válido, sin texto antes ni después:
{"color":"#rrggbb","font":"...","ls":número,"lh":número,"align":"left"|"center"|"right","italic":true|false,"upper":true|false,"gradient":null|{"color2":"#rrggbb","angle":0..360},"texture":"none"|"grano"|"brillo","stroke":0..0.3,"strokeColor":"#rrggbb","shadow":0..60,"shadowX":número,"shadowY":número,"shadowOpacity":0..1,"shadowColor":"#rrggbb","box":null|{"color":"#rrggbb","opacity":0..1,"pad":0..1,"radius":0..0.5},"lines":[{"text":"...","cx":0..1,"cy":0..1,"size":0..1,"weight":300|400|500|700|800|900,"color":"#rrggbb"}]}

- lines: cada línea o bloque de texto. text: lo que dice. cx, cy: su centro, de 0 a 1 sobre la imagen completa (0,0 arriba a la izquierda). size: tamaño de la fuente (alto de una mayúscula con su espacio) como fracción del ALTO de la imagen. weight: grosor de esa línea.
- font: la más parecida de esta lista: ${Object.keys(FONTS).join(', ')}.
- ls: espaciado entre letras como fracción del tamaño de la fuente (0 normal, -0.03 apretado).
- lh: alto de línea (1.1 normal).
- color: color principal del relleno (si hay degradado, el color de arriba o del inicio). lines[].color: color de esa línea si es distinto.
- gradient: si el relleno pasa de un color a otro, color2 es el segundo y angle la dirección en grados (180 = de arriba hacia abajo, 90 = de izquierda a derecha). null si es un solo color.
- texture: "grano" si las letras tienen textura granulada o gastada, "brillo" si tienen un reflejo claro arriba, "none" si no.
- stroke: grosor del contorno como fracción del tamaño de la fuente (0 si no tiene). strokeColor: su color.
- shadow: desenfoque de la sombra en px de la imagen; 0 si es una sombra dura o no tiene. shadowX, shadowY: desplazamiento de la sombra en px de la imagen (0,0 si es un brillo alrededor). shadowOpacity: su opacidad. Si no tiene sombra: shadow 0, shadowX 0, shadowY 0.
- box: si el texto está sobre un rectángulo o caja de color, su color, opacidad, pad (margen interior como fracción del tamaño de la fuente) y radius (redondeo de esquinas como fracción del tamaño de la fuente). null si no hay caja.
- italic: si es cursiva. upper: si está todo en mayúsculas.`;

const leerImagen = (f: File) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const u = URL.createObjectURL(f)
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => rej(new Error('No pude leer la imagen.'))
    im.src = u
  })

let ocupadoTr = false
/** Copia el estilo del texto de una foto al texto elegido (o a todos). Devuelve el mensaje final. */
export async function estiloDesdeImagen(id: string, f: File, which: string, todos: boolean, msg: (t: string) => void) {
  if (ocupadoTr) return
  ocupadoTr = true
  try {
    msg('Preparando la imagen…')
    const im = await leerImagen(f)
    const W = im.naturalWidth,
      H = im.naturalHeight
    const jpg = aJpeg(im, W, H, 1400, 0.9)
    msg('Gemini está mirando el texto…')
    const t0 = performance.now()
    const { texto, modelo } = await geminiConImagen(TR_PROMPT(W, H, which.trim()), [jpg])
    const j: any = jsonSuelto(texto)
    if (!j || typeof j !== 'object') throw new Error('La respuesta no se pudo leer.')
    let n = 0
    const lines = (Array.isArray(j.lines) ? j.lines : []).filter((q: any) => q && isFinite(+q.cx) && isFinite(+q.cy) && isFinite(+q.size))
    if (!lines.length && isFinite(+j.cx)) lines.push({ text: '', cx: j.cx, cy: j.cy, size: j.size, weight: j.weight })
    useEditor.getState().cambiar(
      (P) => {
        const c0 = P.clips.find((x) => x.id === id)
        const tg: Clip[] = todos ? P.clips.filter((k) => k.lane === 'txt') : c0 ? [c0] : []
        n = tg.length
        const ys = lines.map((q: any) => +q.cy),
          xs = lines.map((q: any) => +q.cx),
          bx = (Math.min(...xs) + Math.max(...xs)) / 2,
          by = (Math.min(...ys) + Math.max(...ys)) / 2
        const S = Math.min(P.w / W, P.h / H)
        for (const k of tg as any[]) {
          if (hex2(j.color)) k.color = rgb2(hex2(j.color))
          if (FONTS[j.font]) k.font = j.font
          if (isFinite(+j.lh) && +j.lh > 0) k.lh = +clamp(+j.lh, 0.7, 2.5).toFixed(2)
          if (['left', 'center', 'right'].includes(j.align)) k.align = j.align
          if (isFinite(+j.shadow)) k.shadow = Math.round(clamp(+j.shadow, 0, 60) * S)
          if (hex2(j.shadowColor)) k.shadowColor = rgb2(hex2(j.shadowColor))
          k.shx = isFinite(+j.shadowX) ? Math.round(clamp(+j.shadowX, -80, 80) * S) : 0
          k.shy = isFinite(+j.shadowY) ? Math.round(clamp(+j.shadowY, -80, 80) * S) : 0
          k.sho = isFinite(+j.shadowOpacity) ? +clamp(+j.shadowOpacity, 0, 1).toFixed(2) : 1
          if (j.gradient && hex2(j.gradient.color2)) {
            k.fill = 'grad'
            k.g2 = rgb2(hex2(j.gradient.color2))
            k.ga = isFinite(+j.gradient.angle) ? Math.round(+j.gradient.angle) % 360 : 180
          } else k.fill = 'solid'
          k.tex = ['grano', 'brillo'].includes(j.texture) ? j.texture : 'none'
          k.it = j.italic ? '1' : '0'
          k.up = j.upper ? '1' : '0'
          k.stc = hex2(j.strokeColor) ? rgb2(hex2(j.strokeColor)) : k.stc || '#000000'
          const box = j.box && typeof j.box === 'object' && hex2(j.box.color) ? j.box : null
          if (box) {
            k.bxon = '1'
            k.bg = rgb2(hex2(box.color))
            k.bga = isFinite(+box.opacity) ? +clamp(+box.opacity, 0, 1).toFixed(2) : 0.85
            k.bgp = isFinite(+box.pad) ? +clamp(+box.pad, 0, 1).toFixed(2) : 0.25
          } else k.bxon = '0'
          if (!lines.length) continue
          const big = lines.reduce((a: any, q: any) => (+q.size > +a.size ? q : a), lines[0])
          k.size = Math.round(clamp(+big.size, 0.005, 0.7) * H * S)
          if ([300, 400, 500, 700, 800, 900].includes(+big.weight)) k.weight = +big.weight
          if (isFinite(+j.ls)) k.ls = +(clamp(+j.ls, -0.2, 1) * k.size).toFixed(1)
          k.stw = isFinite(+j.stroke) ? +(clamp(+j.stroke, 0, 0.3) * k.size).toFixed(1) : 0
          if (box) k.bgr = isFinite(+box.radius) ? Math.round(clamp(+box.radius, 0, 0.5) * k.size) : 0
          k.x = Math.round((clamp(bx, 0, 1) - 0.5) * W * S)
          k.y = Math.round((clamp(by, 0, 1) - 0.5) * H * S)
          if (lines.length > 1) {
            const words = String(k.text).split(/\s+/).filter(Boolean),
              cnt = lines.map((q: any) => Math.max(1, String(q.text || 'x').split(/\s+/).filter(Boolean).length)),
              tot = cnt.reduce((a: number, b: number) => a + b, 0)
            const nn = Math.min(lines.length, Math.max(1, words.length))
            let left = words.length
            k.ln = []
            for (let i = 0; i < nn; i++) {
              const q = lines[i],
                m = i === nn - 1 ? left : Math.max(1, Math.min(left - (nn - 1 - i), Math.round((words.length * cnt[i]) / tot)))
              left -= m
              k.ln.push({
                n: m,
                x: Math.round((+q.cx - bx) * W * S),
                y: Math.round((+q.cy - by) * H * S),
                size: Math.round(clamp(+q.size, 0.005, 0.7) * H * S),
                weight: [300, 400, 500, 700, 800, 900].includes(+q.weight) ? +q.weight : k.weight,
                ...(hex2(q.color) && rgb2(hex2(q.color)).toLowerCase() !== String(k.color).toLowerCase() ? { color: rgb2(hex2(q.color)) } : {}),
              })
            }
            if (k.ln.length < 2) delete k.ln
          } else delete k.ln
        }
      },
      { ya: true },
    )
    msg(
      `Listo: apliqué el estilo a ${n === 1 ? 'este texto' : n + ' textos'} (${FONTS[j.font] ? j.font : 'letra actual'}${lines.length > 1 ? `, en ${lines.length} líneas: ajústalas en «Líneas»` : ''}). (${modelo} · ${((performance.now() - t0) / 1000).toFixed(1)} s)`,
    )
  } catch (e) {
    msg('No pude copiar el estilo. ' + ((e as Error)?.message || ''))
  } finally {
    ocupadoTr = false
  }
}

const EFX_PROMPT = (w: number, h: number) =>`Eres un asistente de edición de video. Las imágenes adjuntas son la REFERENCIA de un efecto visual aplicado a un video (pueden ser cuadros de un clip). Descubre qué efecto es y descríbelo con las capas de abajo, de forma que se pueda recrear sobre otro video. El cuadro del video es de ${w}x${h}. Las posiciones van de 0 a 1 (cx=0 izquierda, cx=1 derecha, cy=0 arriba, cy=1 abajo).

CAPAS (usa solo estas, de 1 a 5, las mínimas necesarias):
- {"t":"blur","a":0..1}  desenfoque de todo el cuadro (a=1 es desenfoque fuerte).
- {"t":"mblur","a":0..1,"sh":"r"|"l","cx":0..1,"cy":0..1,"w":0..1,"h":0..1,"ft":0..1,"inv":true|false,"ang":0..360}  desenfoque CON MÁSCARA. sh "r" = óvalo centrado en (cx,cy) con radios w (ancho) y h (alto); sh "l" = franja lineal con ángulo ang (0 = franja horizontal que va de arriba a abajo), cx = posición de la franja (0..1) y w = mitad de su grosor. ft = suavidad del borde (0 duro, 1 muy suave). inv=true desenfoca FUERA de la forma (la forma queda nítida); inv=false desenfoca DENTRO de la forma.
- {"t":"vig","a":0..1,"sz":0..1}  viñeta oscura en los bordes (sz grande = más área oscura).
- {"t":"color","br":-1..1,"ct":-1..1,"sat":-1..1,"hue":-180..180,"tmp":-1..1}  corrección de color (tmp negativo frío/azul, positivo cálido/naranja).
- {"t":"bw","a":0..1} blanco y negro. {"t":"sepia","a":0..1}. {"t":"grain","a":0..1} grano de película.
- {"t":"grad","a":0..1,"sh":"l"|"r","c1":"color css","c2":"color css","ang":0..360,"cx":0..1,"cy":0..1,"r":0..1,"bl":"normal"|"screen"|"overlay"|"multiply"|"soft-light"|"lighten"|"color-dodge"}  degradado de color o luz encima del video (sh "l" lineal con ángulo ang, "r" radial desde (cx,cy) con radio r). Sirve para fugas de luz, destellos, tintes. c1 y c2 pueden llevar transparencia con rgba().
- {"t":"bars","h":0..0.5,"col":"color css"}  barras negras de cine arriba y abajo (h = alto de cada barra como fracción del cuadro).

Responde SOLO con un JSON válido, sin texto antes ni después, con esta forma:
{"name":"nombre corto en español","fi":0,"fo":0,"layers":[ ... ]}
fi y fo son los segundos que tarda el efecto en aparecer y en irse (0 si entra y sale de golpe). Si en la referencia no se ve ningún efecto, responde {"name":"","layers":[]}.`;

/** Cuadros de la referencia: 4 de un video o la imagen (refFrames del artefacto). */
async function cuadros(file: File): Promise<string[]> {
  if (/^video\//.test(file.type) || /\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.src = URL.createObjectURL(file)
    await new Promise((res, rej) => {
      v.onloadedmetadata = res
      v.onerror = () => rej(new Error('No pude abrir ese video.'))
    })
    const out: string[] = [],
      d = v.duration || 1
    for (const f of [0.1, 0.35, 0.6, 0.85]) {
      v.currentTime = Math.min(Math.max(0, d - 0.05), d * f)
      await new Promise<void>((res) => {
        const to = setTimeout(res, 2500)
        v.onseeked = () => (clearTimeout(to), res())
      })
      out.push(aJpeg(v, v.videoWidth, v.videoHeight, 720, 0.82))
    }
    URL.revokeObjectURL(v.src)
    return out
  }
  const bm = await createImageBitmap(file)
  return [aJpeg(bm, bm.width, bm.height, 900, 0.85)]
}

let ocupadoEf = false
/** Gemini mira la referencia, crea el efecto en la biblioteca y lo pone en este clip. */
export async function analizarReferencia(id: string, files: File[], msg: (t: string) => void, aplicar: (efId: string) => void) {
  if (ocupadoEf) return
  ocupadoEf = true
  try {
    msg('Preparando la referencia…')
    let frames: string[] = []
    for (const f of files.slice(0, 2)) frames = frames.concat(await cuadros(f))
    frames = frames.slice(0, 6)
    msg('Gemini está mirando la referencia…')
    const t0 = performance.now()
    const P0 = useEditor.getState().P
    const { texto, modelo } = await geminiConImagen(EFX_PROMPT(P0.w, P0.h), frames)
    const js: any = jsonSuelto(texto)
    const ly = js ? efxClean(js.layers) : []
    if (!ly.length) {
      msg('No encontré un efecto claro en esa referencia. Prueba con otra imagen o con un cuadro donde se vea más.')
      return
    }
    // miniatura pequeña del primer cuadro
    const im = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = 'data:image/jpeg;base64,' + frames[0]
    })
    const th = 'data:image/jpeg;base64,' + aJpeg(im, im.naturalWidth, im.naturalHeight, 200, 0.7)
    const num = (v: unknown, d: number) => {
      const x = parseFloat(String(v))
      return isFinite(x) ? Math.max(0, Math.min(3, x)) : d
    }
    const e = { id: uid(), name: String(js.name || 'Efecto').slice(0, 40) || 'Efecto', thumb: th, ly, fi: num(js.fi, 0), fo: num(js.fo, 0) }
    useEditor.getState().cambiar((P) => void (P.lib.efx = (P.lib.efx || []).concat([e])), { ya: true })
    if (useEditor.getState().P.clips.some((x) => x.id === id)) aplicar(e.id)
    msg(`Listo: «${e.name}» ya está puesto en esta pieza. (${modelo} · ${((performance.now() - t0) / 1000).toFixed(1)} s)`)
  } catch (err) {
    msg('No pude analizar esa referencia. ' + ((err as Error)?.message || ''))
  } finally {
    ocupadoEf = false
  }
}
