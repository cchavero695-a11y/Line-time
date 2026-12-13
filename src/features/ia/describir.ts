// Descripción COMPLETA de cada gráfico (frame) para el documento de edición: el fondo y CADA elemento que se ve
// (también los que no se animan), con su caja, su capa (qué va encima de qué) y su diseño exacto (forma, relleno,
// borde, esquinas, sombra, textos, íconos). Gemini mira la imagen una vez; el resultado se guarda en el clip
// (`escena`) y solo se vuelve a pedir si cambia la imagen o los objetos separados.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEditor } from '../../store/editorStore'
import { ASSET } from '../../store/archivos'
import type { Clip, Proyecto } from '../../model/proyecto'
import { aJpeg, geminiConImagen, jsonSuelto } from './vision'

export interface TextoEscena {
  texto: string
  letra?: string
  grosor?: number
  alto?: number // alto de las mayúsculas en % del alto de la imagen
  color?: string
  alineado?: string
  donde?: string
}
export interface ElementoEscena {
  n: number
  nombre: string
  tipo: string
  box: [number, number, number, number] // [x, y, ancho, alto] en 0–1 de la imagen
  capa: number // 1 = lo más atrás
  dentro?: number // número del elemento que lo contiene
  objeto?: number // número del objeto separado (1…) que es este elemento, si se anima
  forma?: string
  relleno?: string
  borde?: string
  esquinas?: number // radio en px de la imagen
  sombra?: string
  efectos?: string
  textos?: TextoEscena[]
  iconos?: string
  notas?: string
}
export interface Escena {
  de: string // firma: imagen + objetos, para saber si sigue al día
  w: number
  h: number
  fondo: string
  transparente: boolean
  elementos: ElementoEscena[]
  modelo?: string
}

const firma = (c: Clip) => `${c.a}|${(c.pcs || []).map((p: any) => p.id + ':' + ((p.bb as number[]) || []).map((v) => v.toFixed(3)).join(',')).join(';')}`
const b2 = (bb: number[]) => [bb[1]!, bb[0]!, bb[1]! + bb[3]!, bb[0]! + bb[2]!].map((v) => Math.round(v * 1000))

const PROMPT = (w: number, h: number, objs: string) => `La imagen es un gráfico de ${w}×${h} px que aparece dentro de un video. Hay que RECREARLO IDÉNTICO con código (HTML/CSS/SVG) sin poder ver la imagen, así que descríbelo COMPLETO y con valores exactos.

Reglas:
- "fondo": color #rrggbb, degradado (colores y ángulo) o textura (puntitos, cuadrícula, ruido) con sus colores. Si el fondo es transparente o no hay fondo, "transparente": true.
- "elementos": UNO por cada cosa visible: cada tarjeta, cada píldora o botón, cada anillo o círculo decorativo, cada ícono, cada texto suelto, cada línea o flecha, cada foto, cada brillo o mancha de color, cada sombra o reflejo que se vea suelto. No te saltes nada, ni lo pequeño ni lo tenue.
- "box_2d": [ymin, xmin, ymax, xmax] del elemento en 0–1000 de la imagen. Ajustado al borde visible (incluye su borde, no su sombra).
- "capa": orden de apilado del 1 (lo más atrás) hacia arriba, sin repetir. Lo que tapa a otra cosa tiene capa mayor. Un texto o ícono dentro de una tarjeta tiene capa mayor que la tarjeta y "dentro_de" = n de esa tarjeta.
- "forma": qué figura es y su proporción (rectángulo, píldora, círculo, anillo con grosor de línea en px, esfera con brillo…).
- "relleno": color #rrggbb con opacidad (0–1), o degradado (colores #, dirección, posiciones), o cristal (color, opacidad, desenfoque del fondo en px). "sin relleno" si es solo contorno.
- "borde": grosor en px y color # con opacidad, o "sin borde". "esquinas": radio en px (número; 9999 si es píldora o círculo).
- "sombra": desplazamiento x y en px, desenfoque en px, color # y opacidad (puede haber varias), o "sin sombra". También brillos internos o resplandor.
- "textos": cada texto que lleva DENTRO, con el contenido EXACTO, "letra" (la fuente de Google Fonts más parecida: Inter, Poppins, Manrope, DM Sans, Montserrat, Playfair Display…), "grosor" (100–900), "alto" = alto de las MAYÚSCULAS en % del alto de la imagen, "color" #, "alineado" y "donde" (posición dentro del elemento). Un texto suelto es su propio elemento y lleva su texto aquí.
- "iconos": cada ícono o dibujo que lleva dentro: qué es (lupa, globo de chat, check, ondas de sonido…), estilo (contorno o relleno, grosor de trazo en px), color #, tamaño en px y dónde está.
- Medidas en px de la imagen de ${w}×${h}. Colores siempre en #rrggbb. No inventes nada que no se vea.
${objs ? `\nEstos objetos del gráfico se van a animar por separado. Cada uno DEBE ser su propio elemento; pon en "objeto" su número (los demás elementos llevan "objeto": 0):\n${objs}\n` : ''}
Responde SOLO con JSON:
{"fondo":"...","transparente":false,"elementos":[{"n":1,"nombre":"...","tipo":"tarjeta|pildora|boton|forma|anillo|circulo|texto|icono|linea|flecha|foto|grafico|brillo|otro","box_2d":[0,0,0,0],"capa":1,"dentro_de":0,"objeto":0,"forma":"...","relleno":"...","borde":"...","esquinas":0,"sombra":"...","efectos":"...","textos":[{"texto":"...","letra":"Inter","grosor":600,"alto":3.2,"color":"#111111","alineado":"centro","donde":"..."}],"iconos":"...","notas":"..."}]}`

const imgDe = async (id?: string) => {
  const a = id ? ASSET[id] : undefined
  if (!a) return null
  const im = new Image()
  im.src = a.url
  await im.decode()
  return im
}

const num = (v: any, d = 0) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d)
const VACIO = /^(ninguno|ninguna|no|-|n\/a|sin efectos?|none)$/i
function normalizar(js: any, w: number, h: number, n: number): Omit<Escena, 'de' | 'modelo'> | null {
  if (!js || !Array.isArray(js.elementos)) return null
  const els: ElementoEscena[] = []
  for (const e of js.elementos) {
    const b = Array.isArray(e?.box_2d) && e.box_2d.length === 4 ? e.box_2d.map((v: any) => Math.min(1000, Math.max(0, num(v)))) : null
    if (!b || b[2] <= b[0] || b[3] <= b[1]) continue
    const ob = Math.round(num(e.objeto))
    const el: ElementoEscena = {
      n: Math.round(num(e.n, els.length + 1)),
      nombre: String(e.nombre || e.tipo || 'elemento').slice(0, 80),
      tipo: String(e.tipo || 'otro').slice(0, 20),
      box: [b[1] / 1000, b[0] / 1000, (b[3] - b[1]) / 1000, (b[2] - b[0]) / 1000],
      capa: num(e.capa, els.length + 1),
    }
    if (num(e.dentro_de) > 0) el.dentro = Math.round(num(e.dentro_de))
    if (ob > 0 && ob <= n) el.objeto = ob
    for (const k of ['forma', 'relleno', 'borde', 'sombra', 'efectos', 'iconos', 'notas'] as const) {
      const v = e[k]
      if (v != null && String(v).trim() && !VACIO.test(String(v).trim())) el[k] = String(v).slice(0, 400)
    }
    if (e.esquinas != null && e.esquinas !== '' && Number.isFinite(+e.esquinas)) el.esquinas = +e.esquinas
    if (Array.isArray(e.textos)) {
      const ts = e.textos
        .filter((t: any) => t && String(t.texto || '').trim())
        .map((t: any) => {
          const o: TextoEscena = { texto: String(t.texto).slice(0, 300) }
          if (t.letra) o.letra = String(t.letra).slice(0, 40)
          if (t.grosor) o.grosor = num(t.grosor, 400)
          if (t.alto) o.alto = num(t.alto)
          if (t.color) o.color = String(t.color).slice(0, 30)
          if (t.alineado) o.alineado = String(t.alineado).slice(0, 30)
          if (t.donde) o.donde = String(t.donde).slice(0, 120)
          return o
        })
      if (ts.length) el.textos = ts
    }
    els.push(el)
  }
  if (!els.length) return null
  // capas 1…N sin huecos, respetando el orden que dio Gemini (a igual capa, lo grande atrás)
  els.sort((a, b) => a.capa - b.capa || b.box[2] * b.box[3] - a.box[2] * a.box[3])
  els.forEach((e, i) => (e.capa = i + 1))
  return { w, h, fondo: String(js.fondo || '').slice(0, 500), transparente: !!js.transparente, elementos: els }
}

/** Si Gemini no marcó un objeto, se le asigna el elemento que más coincide con su caja. */
export function emparejar(esc: Escena, pcs: { bb: number[] }[]) {
  const iou = (a: number[], b: number[]) => {
    const x = Math.max(0, Math.min(a[0]! + a[2]!, b[0]! + b[2]!) - Math.max(a[0]!, b[0]!))
    const y = Math.max(0, Math.min(a[1]! + a[3]!, b[1]! + b[3]!) - Math.max(a[1]!, b[1]!))
    const i = x * y
    return i / (a[2]! * a[3]! + b[2]! * b[3]! - i || 1)
  }
  pcs.forEach((p, k) => {
    if (esc.elementos.some((e) => e.objeto === k + 1)) return
    let mejor: ElementoEscena | null = null,
      v = 0.3
    for (const e of esc.elementos) {
      if (e.objeto) continue
      const s = iou(e.box, p.bb)
      if (s > v) {
        v = s
        mejor = e
      }
    }
    if (mejor) mejor.objeto = k + 1
  })
}

const necesita = (c: Clip) => c.lane === 'frm' && !!c.a && !!ASSET[c.a] && (!c.escena || (c.escena as Escena).de !== firma(c))

/** ¿Cuántos gráficos no tienen todavía su descripción completa (o quedó vieja)? */
export const faltanEscenas = (P: Proyecto) => P.clips.filter(necesita).length

/** Pide a Gemini la descripción de los gráficos que falten. Devuelve cuántos describió y el último error. */
export async function describirEscenas(avance: (t: string) => void): Promise<{ hechos: number; error: string }> {
  const lista = useEditor.getState().P.clips.filter(necesita)
  let hechos = 0,
    error = ''
  for (let i = 0; i < lista.length; i++) {
    const c = lista[i]!
    avance(`Gemini está describiendo el gráfico ${i + 1} de ${lista.length} (cada elemento, su diseño y sus capas)…`)
    try {
      const im = await imgDe(c.a)
      if (!im) continue
      const W = im.naturalWidth,
        H = im.naturalHeight
      const pcs = (c.pcs || []) as any[]
      const objs = pcs
        .map((p: any, k: number) => `${k + 1}. «${p.nm}» (${p.tp || 'objeto'}) — box_2d ${JSON.stringify(b2(p.bb))}${p.desc ? ` — ${String(p.desc).slice(0, 160)}` : ''}`)
        .join('\n')
      const { texto, modelo } = await geminiConImagen(PROMPT(W, H, objs), [aJpeg(im, W, H, 1600, 0.92)], 90000)
      const base = normalizar(jsonSuelto(texto), W, H, pcs.length)
      if (!base) {
        error = 'Gemini no devolvió una descripción válida de un gráfico.'
        continue
      }
      const esc: Escena = { ...base, de: firma(c), modelo }
      emparejar(esc, pcs)
      useEditor.getState().cambiarClip(c.id, (x) => void (x.escena = esc))
      hechos++
    } catch (e) {
      error = (e as Error).message || 'Gemini no respondió.'
      if (/clave|cupo/i.test(error)) break
    }
  }
  if (hechos) useEditor.getState().guardarYa()
  return { hechos, error }
}
