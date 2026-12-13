// Órdenes frecuentes resueltas AL INSTANTE, sin IA (subir, colores, tamaño, letra, aplicar a todos, deshacer, zoom…).
// Si una sola parte de la frase no se entiende con seguridad, devuelve null y la orden completa va a la IA.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEditor } from '../../store/editorStore'
import type { Clip } from '../../model/proyecto'

export type Paso = { herramienta: string; args: any }

export const sin = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d)[.,](\d)/g, '$1#$2')
    .replace(/[¿?¡!.,;:"«»]/g, (c) => (c === ',' ? ' , ' : ' '))
    .replace(/#/g, '.')
    .replace(/\s+/g, ' ')
    .trim()

const NUM: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300,
}
/** «1,5» «1.5» «cincuenta» «1 punto 4» → número */
function numero(s: string | undefined): number | null {
  if (!s) return null
  const t = s.replace(/(\d+)\s*(?:punto|coma)\s*(\d+)/, '$1.$2').replace(',', '.')
  const m = t.match(/-?\d+(?:\.\d+)?/)
  if (m) return parseFloat(m[0])
  return NUM[t.trim()] ?? null
}
const N = String.raw`(\d+(?:[.,]\d+)?|\d+ (?:punto|coma) \d+|${Object.keys(NUM).join('|')})`

const COLORES: Record<string, string> = {
  rojo: '#ff3b30', roja: '#ff3b30', azul: '#2d8ceb', verde: '#34c759', amarillo: '#ffd400', amarilla: '#ffd400',
  blanco: '#ffffff', blanca: '#ffffff', negro: '#000000', negra: '#000000', naranja: '#ff9500', rosa: '#ff5fa2',
  rosado: '#ff5fa2', morado: '#8e5cf7', morada: '#8e5cf7', violeta: '#8e5cf7', gris: '#8e8e93', celeste: '#5ac8fa',
  dorado: '#f5c542', dorada: '#f5c542', plateado: '#c0c0c0', turquesa: '#30d5c8', cafe: '#8b5a2b', marron: '#8b5a2b',
}
const FUENTES = ['Helvetica Neue', 'Inter Tight', 'Archivo', 'Hanken Grotesk', 'Schibsted Grotesk', 'Instrument Sans', 'Space Grotesk', 'Bricolage Grotesque', 'DM Sans', 'Poppins', 'Montserrat', 'Inter', 'Anton', 'Bebas Neue', 'Playfair Display', 'Space Mono']
const ORD: Record<string, number> = { primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3, cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, septimo: 7, septima: 7, octavo: 8, octava: 8, noveno: 9, novena: 9, decimo: 10, decima: 10, ultimo: -1, ultima: -1 }
const CARRIL_DE: [RegExp, string][] = [
  [/subtitulo|texto|letrero|titulo|frase/, 'txt'],
  [/frame|imagen|png|marco/, 'frm'],
  [/zoom/, 'zoom'],
]
/** Palabras que piden algo más fino: mejor que lo decida la IA. */
const DIFICIL = /animaci|curva|entrada|salida|aparec|desaparec|duraci|dure|biblioteca|transici|efecto|volumen|musica|sonido|sfx|segundo \d.*(hasta|al segundo)|desde|separa|pieza del frame|degradado|textura|interlineado|espaciado|alinea|cuando|\bsi\b|despues|antes/

/** «llévame al apartado de texto», «abre las transiciones», «muéstrame la música», «ve al creador de frames»… */
const SECCION_DE: [RegExp, string][] = [
  [/creador de frames|crear frames/, 'creador_de_frames'],
  [/configurar varios|varios subtitulos|varios textos/, 'multi'],
  [/dividir|partir|separar subtitulos/, 'split'],
  [/curva/, 'curve'],
  [/texto y letra|tipografia|fuente/, 'font'],
  [/tamano y posicion|posicion/, 'place'],
  [/lineas/, 'lines'],
  [/animacion|animaciones/, 'anim'],
  [/\beditor\b/, 'editor'],
  [/biblioteca/, 'biblioteca'],
  [/subtitulo|texto|textos|letrero|titulo/, 'txt'],
  [/frame|frames|imagen|imagenes|png/, 'frm'],
  [/zoom|zooms/, 'zoom'],
  [/transicion/, 'trn'],
  [/efecto/, 'efx'],
  [/sonido|sfx/, 'sfx'],
  [/musica|cancion/, 'mus'],
  [/inicio|principal|carriles|tabla/, 'inicio'],
]
function navegar(t: string): string | null {
  const m = t.match(
    /^(?:(?:quiero|quisiera|necesito|puedes|podrias)(?: que)? )?(?:me )?(?:llevame|lleva|lleves|llevar|llevarme|ve|vete|ir|vamos|anda|abre|abreme|abrir|abras|muestrame|muestra|mostrar|ensename|ensena|entra|entrar|pasa|pasame|cambia|cambiame|voy|vuelve|volver|regresa|regresar|ver|mira|mirar)(?: me)? (?:a |al |a la |a las |a los |hacia |en |el |la |los |las )?(?:el |la |los |las )?(?:apartado|seccion|parte|menu|carril|pestana|pantalla|panel|modo|area)?(?: de| del| de la| de los| de las)? ?(.{2,40})$/,
  )
  if (!m) return null
  const resto = m[1]!.replace(/ por favor$/, '')
  if (/\d|segundo|principio|comienzo|^inicio$/.test(resto)) return null // «ve al segundo 10», «ve al principio» son del cabezal
  if (resto.split(' ').length > 5) return null
  for (const [re, s] of SECCION_DE) if (re.test(resto)) return s
  return null
}

/** Intenta entender la orden sin IA. Devuelve los pasos o null. */
export function interpretarRapido(orden: string): Paso[] | null {
  const t = sin(orden)
  if (!t || t.length > 140) return null
  const st = useEditor.getState()
  const sel = st.P.clips.find((c) => c.id === st.selId)

  // --- órdenes sueltas ---
  // «atrás / vuelve atrás / regresa»: si hay una pantalla abierta, vuelve de pantalla; si no, deshace
  if (/^(atras|vuelve atras|volver atras|regresa|ve atras|vete atras)$/.test(t) && st.NAV.length) return [{ herramienta: 'abrir', args: { destino: 'atras' } }]
  if (/^(deshaz|deshacer|deshazlo|deshaz eso|deshaz lo ultimo|atras|vuelve atras|regresa)( eso| lo ultimo| el cambio)?$/.test(t)) return [{ herramienta: 'pulsar_boton', args: { texto: '↶' } }]
  const nav = navegar(t)
  if (nav) return [{ herramienta: 'abrir', args: { destino: nav === 'biblioteca' ? 'lib' : nav } }]
  if (/^(rehaz|rehacer|rehazlo|rehaz eso)$/.test(t)) return [{ herramienta: 'pulsar_boton', args: { texto: '↷' } }]
  if (/^(reproduce|reproducir|play|dale play|dale|reproducelo|empieza|reproduce el video)$/.test(t)) return [{ herramienta: 'reproducir', args: {} }]
  if (/^(pausa|pausalo|para|paralo|deten|detente|stop|pausa el video)$/.test(t)) return [{ herramienta: 'reproducir', args: { pausa: true } }]
  let m = t.match(new RegExp(`^(?:ve |ir |vete |llevame |anda |salta |mueve el cabezal )?(?:al|a el) (?:segundo|seg) ${N}$`))
  if (m) return [{ herramienta: 'ir_a', args: { segundo: numero(m[1]) } }]
  if (/^(ve |ir |vete |volver )?al (inicio|principio|comienzo)$/.test(t)) return [{ herramienta: 'ir_a', args: { segundo: 0 } }]
  m = t.match(new RegExp(`^(?:agrega|agregale|anade|pon|ponle|crea|mete|haz|quiero)? ?(?:un )?zoom(?: de ${N})?(?: (?:en|al) (?:el )?(?:segundo|seg) ${N})?(?: de ${N})?$`))
  if (m) {
    const z = numero(m[1] || m[3]) ?? 1.3
    const en = numero(m[2])
    if (z < 1 || z > 5) return null
    return [{ herramienta: 'crear_pieza', args: { carril: 'zoom', ...(en != null ? { en } : {}), campos_json: JSON.stringify({ z1: z }) } }]
  }
  m = t.match(/^(?:crea|agrega|anade|pon|escribe|haz) (?:un )?(?:texto|titulo|letrero) (?:que diga|con|diciendo) (.+)$/)
  if (m) {
    // «… que diga Hola en el segundo 3» → el texto es «Hola» y va en el segundo 3 (antes se metía todo en el texto)
    let texto = orden.replace(/^.*?(que diga|con|diciendo)\s*/i, '').trim()
    let en: number | undefined
    const mt = texto.match(/\s*,?\s*(?:en el|desde el|al|a los?)\s+segundo\s+(\d+(?:[.,]\d+)?)\s*\.?$/i) || texto.match(/\s*,?\s*a los\s+(\d+(?:[.,]\d+)?)\s+segundos?\s*\.?$/i)
    if (mt) {
      en = parseFloat(mt[1]!.replace(',', '.'))
      texto = texto.slice(0, mt.index).trim()
    }
    texto = texto.replace(/^[«"“']+|[»"”']+$/g, '').trim()
    return [{ herramienta: 'crear_pieza', args: { carril: 'txt', ...(en != null ? { en } : {}), campos_json: JSON.stringify({ text: texto }) } }]
  }

  if (DIFICIL.test(t)) return null

  // --- a qué piezas ---
  let carril = sel?.lane as string | undefined
  for (const [re, l] of CARRIL_DE) if (re.test(t)) carril = l
  let filtro: any = undefined
  const todos = /\b(todos|todas|todo el video|cada uno|cada una)\b/.test(t)
  m = t.match(/\b(?:el|la|al|a la) (primer|primero|primera|segundo|segunda|tercer|tercero|tercera|cuarto|cuarta|quinto|quinta|sexto|sexta|septimo|septima|octavo|octava|noveno|novena|decimo|decima|ultimo|ultima) (subtitulo|texto|frame|zoom|titulo|frase|imagen)/)
  if (m) {
    const lane = CARRIL_DE.find(([re]) => re.test(m![2]!))?.[1]
    if (!lane) return null
    carril = lane
    let i = ORD[m[1]!]!
    if (i === -1) i = st.P.clips.filter((c) => c.lane === lane).length
    filtro = { carril: lane, indices: [i] }
  } else if (todos) {
    if (!carril) return null
    filtro = { carril, todas: true }
  } else if (!sel) return null

  // «aplica esto a todos»
  if (/\b(aplica|aplicale|copia|pasa|pon|ponle|usa)\b.*\b(esto|este estilo|el estilo|lo mismo|este formato|igual)\b.*\b(a|en) (todos|todas|los demas|las demas)\b/.test(t) || /^(aplica(lo)?|copia(lo)?) a (todos|todas)( los (subtitulos|textos))?$/.test(t)) {
    if (!sel) return null
    return [{ herramienta: 'copiar_ajustes', args: { a: { carril: sel.lane, todas: true } } }]
  }
  if (/^(borra|borralo|borrala|elimina|eliminalo|eliminala|quita|quitalo|quitala)( esto| este| esta| este texto| este zoom| este frame| eso)?$/.test(t)) return sel ? [{ herramienta: 'borrar_piezas', args: { filtro: { seleccionada: true } } }] : null
  if (/^(duplica|duplicalo|duplicala|copia y pega)( esto| este| esta| eso)?$/.test(t)) return sel ? [{ herramienta: 'duplicar_piezas', args: { filtro: { seleccionada: true } } }] : null

  // --- cambios de estilo/posición, varias partes unidas por «y» o comas ---
  const partes = t
    .replace(/\b(a todos|a todas|todos|todas|los subtitulos|las frases|los textos|el subtitulo|el texto|este texto|esta frase|este subtitulo|de todos|de todas|en todos|en todas|por favor|porfa|ahora)\b/g, ' ')
    .replace(m ? m[0] : '\u0000', ' ')
    .split(/\s*(?:,| y | e | tambien | ademas )\s*/)
    .map((x) => x.trim())
    .filter((x) => x && !/^(y|e|lo|la|los|las|le|les|el)$/.test(x))
  if (!partes.length) return null
  const lane = carril || sel?.lane
  if (!lane || !['txt', 'frm'].includes(lane)) return null
  const muestra: Clip | undefined = sel?.lane === lane ? sel : st.P.clips.find((c) => c.lane === lane)
  const cambios: Record<string, any> = {}
  for (const p of partes) {
    const r = parte(p, lane, muestra)
    if (!r) return null
    Object.assign(cambios, r)
  }
  if (!Object.keys(cambios).length) return null
  return [{ herramienta: 'cambiar_ajustes', args: { ...(filtro ? { filtro } : {}), cambios_json: JSON.stringify(cambios) } }]
}

function cantidad(p: string, porDefecto: number): number {
  const m = p.match(new RegExp(`${N}\\s*(?:px|pixeles|pixels|pixel|puntos)?`))
  if (m) return numero(m[1]) ?? porDefecto
  if (/\b(mucho|bastante|harto)\b/.test(p)) return porDefecto * 3
  if (/\b(poquito|poquitito|un pelin|ligeramente|apenas)\b/.test(p)) return Math.round(porDefecto / 2)
  return porDefecto
}

/** Una parte de la orden («súbelo un poco», «ponlo amarillo», «letra Montserrat»…) → cambios, o null. */
function parte(p: string, lane: string, c: Clip | undefined): Record<string, any> | null {
  const color = Object.keys(COLORES).find((k) => new RegExp(`\\b${k}\\b`).test(p))
  const hexColor = color ? COLORES[color]! : undefined
  // contorno / borde
  if (/\b(borde|contorno|delineado|stroke)\b/.test(p)) {
    if (/\b(quita|quitale|sin|elimina|borra)\b/.test(p)) return { stw: 0 }
    const g = p.match(new RegExp(`(?:de|grosor) ${N}`))
    return { stw: g ? numero(g[1]) : (c?.stw as number) > 0 ? c!.stw : 3, stc: hexColor || '#000000' }
  }
  if (/\bsombra\b/.test(p)) {
    if (/\b(quita|quitale|sin|elimina|borra)\b/.test(p)) return { shadow: 0, sho: 0 }
    return { shadow: 8, sho: 0.6, shadowColor: hexColor || '#000000' }
  }
  if (/\b(fondo|caja|recuadro|cuadro)\b/.test(p)) {
    if (/\b(quita|quitale|sin|elimina|borra)\b/.test(p)) return { bxon: '0' }
    return { bxon: '1', bg: hexColor || '#000000', bga: 0.85 }
  }
  if (lane !== 'txt' && hexColor) return null
  // color del texto
  if (hexColor && (p.split(' ').length <= 5 || /\bcolor\b/.test(p))) return { color: hexColor }
  // mover
  const mov: [RegExp, string, number][] = [
    [/\b(sube|subelo|subela|subelos|subelas|subir|arriba|mas arriba|levanta|levantalo)\b/, 'y', -1],
    [/\b(baja|bajalo|bajala|bajalos|bajalas|bajar|abajo|mas abajo)\b/, 'y', 1],
    [/\b(derecha)\b/, 'x', 1],
    [/\b(izquierda)\b/, 'x', -1],
  ]
  for (const [re, k, sg] of mov) if (re.test(p)) return { [k]: sg > 0 ? { sumar: cantidad(p, 40) } : { restar: cantidad(p, 40) } }
  if (/^(centra|centralo|centrala|centralos|al centro|en el centro|ponlo al centro|ponlo en el centro)$/.test(p)) return { x: 0, y: 0 }
  // tamaño
  const tam = p.match(new RegExp(`\\b(?:tamano|tamaño|size|talla)(?: de| a| en)? ${N}`))
  if (tam) return lane === 'txt' ? { size: numero(tam[1]) } : { w: numero(tam[1]) }
  const k = lane === 'txt' ? 'size' : 's'
  if (/\b(mas grande|agrandalo|agrandala|agrandalos|agranda|grande|aumenta|aumentalo|mas grandes)\b/.test(p)) return { [k]: { multiplicar: /\b(mucho|bastante|doble)\b/.test(p) ? 1.6 : /\b(poco|poquito)\b/.test(p) ? 1.1 : 1.25 } }
  if (/\b(mas pequeno|mas chico|achicalo|achicala|achica|reduce|reducelo|pequeno|chico|mas pequenos|mas chicos)\b/.test(p)) return { [k]: { multiplicar: /\b(mucho|bastante|mitad)\b/.test(p) ? 0.6 : /\b(poco|poquito)\b/.test(p) ? 0.9 : 0.8 } }
  if (lane !== 'txt') {
    if (/\b(transparente|semitransparente)\b/.test(p)) return { o: 0.5 }
    return null
  }
  // letra
  const f = FUENTES.find((x) => p.includes(sin(x)))
  if (f) return { font: f }
  if (/\b(negrita|negritas|grueso|gruesa|bold|mas gruesa|mas grueso)\b/.test(p)) return { weight: /\b(sin|quita|quitale)\b/.test(p) ? 400 : 800 }
  if (/\b(delgada|delgado|fina|fino|light|mas delgada|mas fina)\b/.test(p)) return { weight: 300 }
  if (/\bmayusculas?\b/.test(p)) return { up: /\b(sin|quita|quitale|minusculas?)\b/.test(p) ? '0' : '1' }
  if (/\bminusculas?\b/.test(p)) return { up: '0' }
  if (/\bcursiva|italica\b/.test(p)) return { it: /\b(sin|quita|quitale)\b/.test(p) ? '0' : '1' }
  if (/\b(transparente|semitransparente)\b/.test(p)) return { o: 0.5 }
  if (/\b(opaco|opaca|sin transparencia)\b/.test(p)) return { o: 1 }
  return null
}
