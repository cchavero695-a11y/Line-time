// Busca en la base de conocimiento (mapa-app.json) las partes de la app que tienen que ver con una orden.
// Solo esas partes se le mandan a la IA: así sabe dónde ir y qué tocar sin recibir todo el mapa.
import MAPA from './mapa-app.json'

export interface EntradaMapa {
  id: string
  nombre: string
  como_llegar: string
  para_que: string
  palabras: string[]
  recetas: string[]
}
const ENTRADAS = MAPA.pantallas as EntradaMapa[]
const n = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zñ0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
/** raíz simple: «subtítulos» = «subtitulo», «dividas» = «divid» */
const raiz = (w: string) => (w.length > 5 ? w.slice(0, Math.max(5, w.length - 3)) : w)

/** Las entradas del mapa que más tienen que ver con la orden (máximo 3). */
export function buscarEnMapa(orden: string, max = 3): EntradaMapa[] {
  const o = n(orden)
  const palabrasOrden = new Set(o.split(' ').filter((w) => w.length > 2).map(raiz))
  const puntos = ENTRADAS.map((e) => {
    let p = 0
    for (const k of e.palabras.map(n)) {
      if (k.includes(' ')) {
        if (o.includes(k)) p += 3 // frase completa
      } else if (palabrasOrden.has(raiz(k))) p += 2
    }
    for (const w of n(e.nombre).split(' ')) if (w.length > 4 && palabrasOrden.has(raiz(w))) p += 1
    return { e, p }
  })
  return puntos
    .filter((x) => x.p >= 2)
    .sort((a, b) => b.p - a.p)
    .slice(0, max)
    .map((x) => x.e)
}
/** Índice corto de toda la app (va siempre en las instrucciones). */
export const INDICE_MAPA = ENTRADAS.map((e) => `- ${e.nombre}: ${e.como_llegar}`).join('\n')
/** Para mandar a la IA. */
export const resumirEntradas = (es: EntradaMapa[]) => es.map(({ nombre, como_llegar, para_que, recetas }) => ({ nombre, como_llegar, para_que, ...(recetas.length ? { como_se_hace: recetas } : {}) }))
