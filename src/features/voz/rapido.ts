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
/** ¿Después de la primera orden viene otra? («… y ponlo rojo», «…, hazlo amarillo», «… y agrega una»).
 *  Los atajos que toman «el resto de la frase» (texto que diga…, abre…, selecciona el objeto…) se cortarían ahí
 *  y se perdería lo demás: en ese caso la frase entera va a la IA. Si se cuela un falso aviso, solo tarda más. */
const OTRA_ORDEN = /(?:,|\by\b|\be\b|\bluego\b|\bdespues\b|\btambien\b|\bademas\b|\bentonces\b)\s*(?:que |me |lo |la |le |les |se )*(?:pon|pong|haz|hag|agreg|anad|cre[ae]|borr|quit|elimin|sub[ei]|baj[ae]|muev|mov|cambi|abr|elig|elij|eleg|seleccion|aplic|dal|dam|da\b|des\b|muestr|mostr|ensen|escrib|centr|duplic|copi|reproduc|llev|desliz|ajust|configur|quier|necesit|activ|sac|mete|meta|agrand|achic|gir|rot|cort|divid|separ|ve\b|ir\b|vamos|anda\b|usa\b|usal)\w*/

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
  [/\bb ?-?roll|broll/, 'brl'],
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
  [/\bb ?-?rolls?\b|brolls?/, 'brl'],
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
  if (OTRA_ORDEN.test(resto)) return null // «abre las transiciones y agrega una»: la IA hace las dos cosas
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
  // deslizar la lista o la pantalla, como con el dedo
  let m = t.match(/^(?:(?:puedes|podrias|quiero que) )?(desliza|deslizalo|deslices|deslizar|scroll|scrollea|baja la lista|baja la pantalla|sube la lista|sube la pantalla|sigue bajando|sigue deslizando|muestrame mas opciones|ensename mas opciones)(?: (?:la lista|la pantalla|las opciones))?(?: (?:hacia |para )?(abajo|arriba))?(?: (un poco|poco|poquito|hasta el final|hasta abajo|hasta arriba|al final|al principio|del todo))?(?: (lento|lentamente|despacio|despacito|poco a poco))?(?: (?:para )?(?:ver|mirar|observar) (?:las |los )?(?:demas|otras|otros|mas)(?: opciones| animaciones| cosas)?)?$/)
  if (m) {
    const arriba = /sube|arriba/.test(m[1]! + ' ' + (m[2] || '') + ' ' + (m[3] || ''))
    const cuanto = /poco|poquito/.test(m[3] || '') ? 'poco' : m[3] ? 'final' : 'pantalla'
    const lento = !!m[4] || /sigue/.test(m[1]!) || (/ver|mirar|observar/.test(t) && !m[3])
    return [{ herramienta: 'deslizar', args: { direccion: arriba ? 'arriba' : 'abajo', cuanto, lento } }]
  }
  // objetos separados de un frame, por su nombre
  m = t.match(/^(?:(?:quiero que|puedes|podrias|necesito que) )?(?:me )?(?:selecciona|selecciones|seleccionar|seleccioname|elige|elijas|abre|abras|abreme|ve a|ir a|toca|toques) (?:el |la )?(?:objeto|pieza separada|elemento) (.{1,40})$/)
  if (m && !/biblioteca/.test(m[1]!) && !OTRA_ORDEN.test(m[1]!)) return [{ herramienta: 'abrir', args: { destino: 'pc', objeto: m[1] } }]
  m = t.match(/^(?:(?:quiero que|puedes|podrias|necesito que) )?(?:me )?(?:abre|abras|abrir|abreme|muestrame|muestres|ve a) (?:la )?biblioteca(?: de animaciones)? (?:del|de la|en el|en la|para el|para la|de el) (?:objeto|pieza|elemento) (.{1,40})$/)
  if (m && !OTRA_ORDEN.test(m[1]!)) return [{ herramienta: 'abrir', args: { destino: 'lib', objeto: m[1] } }]
  const nav = navegar(t)
  if (nav) return [{ herramienta: 'abrir', args: { destino: nav === 'biblioteca' ? 'lib' : nav } }]
  // «borra los subtítulos», «elimina todos los textos de la línea de tiempo», «vacía el carril de zoom» → TODAS las de ese carril.
  // Solo si la frase NO dice cuáles (números, «el primero», «que dice…», «del segundo…»): eso lo decide la IA.
  m =
    t.match(/^(?:(?:quiero que|puedes|podrias|necesito que) )?(?:me )?(?:borra|borrame|borres|borrar|elimina|eliminame|elimines|eliminar|quita|quitame|quites|quitar|saca|sacame|saques) (?:todos |todas )?(?:los |las )?(subtitulos|textos|frases|letreros|titulos|frames|imagenes|zooms|b ?-?rolls|brolls)(?: que (?:hay|estan|tengo|quedan)(?: puestos?)?)?(?: (?:de|en|del) (?:la linea de tiempo|el video|todo el video|el carril|su carril))?(?: por favor)?$/) ||
    t.match(/^(?:(?:quiero que|puedes|podrias|necesito que) )?(?:me )?(?:vacia|vaciame|vacies|limpia|limpiame|borra|borrame) el carril (?:de |del )?(?:los |las )?(subtitulos?|textos?|frames?|imagen|imagenes|zooms?|b ?-?rolls?|brolls?)(?: por favor)?$/)
  if (m) {
    const lane = CARRIL_DE.find(([re]) => re.test(m![1]!))?.[1]
    if (lane) return [{ herramienta: 'borrar_piezas', args: { filtro: { carril: lane, todas: true } } }]
  }
  if (/^(rehaz|rehacer|rehazlo|rehaz eso)$/.test(t)) return [{ herramienta: 'pulsar_boton', args: { texto: '↷' } }]
  if (/^(reproduce|reproducir|play|dale play|dale|reproducelo|empieza|reproduce el video)$/.test(t)) return [{ herramienta: 'reproducir', args: {} }]
  if (/^(pausa|pausalo|para|paralo|deten|detente|stop|pausa el video)$/.test(t)) return [{ herramienta: 'reproducir', args: { pausa: true } }]
  m = t.match(new RegExp(`^(?:ve |ir |vete |llevame |anda |salta |mueve el cabezal )?(?:al|a el) (?:segundo|seg) ${N}$`))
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
  // «pon un texto que diga Hola y ponlo rojo»: son varias órdenes → a la IA (antes todo terminaba dentro del texto)
  if (m && !OTRA_ORDEN.test(m[1]!)) {
    // «… que diga Hola en el segundo 3» → el texto es «Hola» y va en el segundo 3 (antes se metía todo en el texto)
    let texto = orden.replace(/^.*?(que diga|con|diciendo)\s*/i, '').trim()
    let en: number | undefined
    const mt = texto.match(/\s*,?\s*(?:en el|desde el|al|a los?)\s+segundo\s+(\d+(?:[.,]\d+)?)\s*\.?$/i) || texto.match(/\s*,?\s*a los\s+(\d+(?:[.,]\d+)?)\s+segundos?\s*\.?$/i)
    if (mt) {
      en = parseFloat(mt[1]!.replace(',', '.'))
      texto = texto.slice(0, mt.index).trim()
    }
    texto = texto.replace(/(?<!\.)\.$/, '').trim() // el dictado suele cerrar con un punto que no es parte del texto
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
  if (!lane || !['txt', 'frm', 'brl'].includes(lane)) return null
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
  if (/\b(poquito|poquitito|un pelin|ligeramente|apenas)\b/.test(p)) return Math.round(porDefecto / 2)
  // el «un» de «un poco» no es el número 1 (antes «súbelo un poco» movía 1 px)
  const q = p.replace(/\bun (poco|pelin)\b/g, ' ')
  const m = q.match(new RegExp(`\\b${N}\\b\\s*(?:px|pixeles|pixels|pixel|puntos)?`))
  if (m) return numero(m[1]) ?? porDefecto
  if (/\b(mucho|bastante|harto)\b/.test(p)) return porDefecto * 3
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
  if (tam) return lane === 'txt' ? { size: numero(tam[1]) } : lane === 'brl' ? null : { w: numero(tam[1]) }
  const k = lane === 'txt' ? 'size' : 's'
  if (/\b(mas grande|agrandalo|agrandala|agrandalos|agranda|grande|aumenta|aumentalo|mas grandes)\b/.test(p)) return { [k]: { multiplicar: /\b(mucho|bastante|doble)\b/.test(p) ? 1.6 : /\b(poco|poquito)\b/.test(p) ? 1.1 : 1.25 } }
  if (/\b(mas pequeno|mas chico|achicalo|achicala|achica|reduce|reducelo|pequeno|chico|mas pequenos|mas chicos)\b/.test(p)) return { [k]: { multiplicar: /\b(mucho|bastante|mitad)\b/.test(p) ? 0.6 : /\b(poco|poquito)\b/.test(p) ? 0.9 : 0.8 } }
  if (lane !== 'txt') {
    if (lane !== 'brl' && /\b(transparente|semitransparente)\b/.test(p)) return { o: 0.5 }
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

/* ---------- lo que se puede decir al instante (⚡): se muestra en «📖 Órdenes de voz» ---------- */
export const CATALOGO_RAPIDO: { grupo: string; ordenes: { di: string; tambien?: string; hace: string }[] }[] = [
  {
    grupo: 'Ir a un sitio',
    ordenes: [
      { di: 'abre la biblioteca', tambien: 'llévame a la biblioteca · muéstrame la biblioteca', hace: 'Abre la biblioteca de animaciones. Si tiene un objeto abierto, la de ese objeto.' },
      { di: 'abre el apartado de texto', tambien: 'llévame a los frames · abre los zooms · ve a transiciones · abre los efectos · abre los b-rolls · abre la música · abre los sonidos', hace: 'Abre ese apartado de la línea de tiempo.' },
      { di: 'abre la curva', tambien: 'abre la animación · abre texto y letra · abre tamaño y posición · abre las líneas · abre dividir · abre configurar varios', hace: 'Abre esa pantalla de la pieza seleccionada (sigue desde donde está).' },
      { di: 've al inicio de la tabla', tambien: 'abre la tabla de carriles', hace: 'Vuelve a la tabla de carriles.' },
      { di: 'abre el editor', tambien: 'abre el creador de frames', hace: 'Cambia de pestaña.' },
      { di: 'atrás', tambien: 'vuelve atrás · regresa', hace: 'Vuelve a la pantalla anterior (si no hay ninguna abierta, deshace).' },
    ],
  },
  {
    grupo: 'Objetos separados de un frame',
    ordenes: [
      { di: 'selecciona el objeto Start', tambien: 'elige el objeto … · abre el objeto … · selecciona el objeto 2', hace: 'Selecciona ese objeto separado y abre su pantalla.' },
      { di: 'abre la biblioteca del objeto Start', tambien: 'abre la biblioteca en el objeto seleccionado', hace: 'Abre la biblioteca de animaciones de ESE objeto (no del frame entero).' },
    ],
  },
  {
    grupo: 'Deslizar',
    ordenes: [
      { di: 'desliza', tambien: 'desliza hacia abajo · baja la lista · sube la lista', hace: 'Baja (o sube) una pantalla.' },
      { di: 'desliza un poco', tambien: 'desliza hacia arriba un poco', hace: 'Un tramo corto.' },
      { di: 'desliza lentamente', tambien: 'desliza despacio para ver las demás opciones · sigue bajando', hace: 'Baja despacio, con pausas para mirar, hasta el final. Se para al tocar la pantalla o al decir «para».' },
      { di: 'desliza hasta el final', tambien: 'desliza hasta arriba · desliza al principio', hace: 'Va al final (o al principio) de la lista.' },
      { di: 'para', tambien: 'ya · detente · basta', hace: 'Si está deslizando, se detiene. Si no, pausa el video.' },
    ],
  },
  {
    grupo: 'Reproducir y moverse en el tiempo',
    ordenes: [
      { di: 'reproduce', tambien: 'play · dale play · dale', hace: 'Reproduce el video.' },
      { di: 'pausa', tambien: 'para · detente · stop', hace: 'Pausa el video.' },
      { di: 've al segundo 10', tambien: 'al segundo 10 · salta al segundo 3,5', hace: 'Mueve el cabezal a ese segundo.' },
      { di: 've al inicio', tambien: 'al principio · al comienzo', hace: 'Cabezal al segundo 0.' },
    ],
  },
  {
    grupo: 'Deshacer',
    ordenes: [
      { di: 'deshaz', tambien: 'deshacer · deshaz eso · deshaz lo último', hace: 'Deshace la última orden completa (y si la había aprendido mal, la olvida).' },
      { di: 'rehaz', tambien: 'rehacer · rehazlo', hace: 'Rehace lo deshecho.' },
    ],
  },
  {
    grupo: 'Crear',
    ordenes: [
      { di: 'zoom de 1,3 en el segundo 5', tambien: 'pon un zoom · agrega un zoom de 1,5', hace: 'Crea un zoom (por defecto 1,3, en el cabezal).' },
      { di: 'crea un texto que diga Hola en el segundo 3', tambien: 'escribe un título que diga …', hace: 'Crea un texto con esas palabras.' },
    ],
  },
  {
    grupo: 'Texto o frame seleccionado (o «todos los subtítulos…», «el tercer texto…»)',
    ordenes: [
      { di: 'súbelo un poco', tambien: 'bájalo · a la derecha · a la izquierda · súbelo 100', hace: 'Mueve la pieza (≈ 40 px, o lo que diga).' },
      { di: 'centralo', tambien: 'al centro', hace: 'Lo pone en el centro.' },
      { di: 'más grande', tambien: 'más pequeño · agrándalo mucho · tamaño 80', hace: 'Cambia el tamaño.' },
      { di: 'ponlo amarillo', tambien: 'rojo · azul · blanco · negro · verde · naranja · rosa · morado · dorado…', hace: 'Color del texto.' },
      { di: 'borde negro', tambien: 'contorno blanco de 4 · quita el borde', hace: 'Contorno del texto.' },
      { di: 'sombra', tambien: 'quita la sombra', hace: 'Sombra del texto.' },
      { di: 'fondo negro', tambien: 'caja azul · quita el fondo', hace: 'Caja de fondo del texto.' },
      { di: 'letra Montserrat', tambien: 'Poppins · Anton · Bebas Neue · Inter…', hace: 'Cambia la tipografía.' },
      { di: 'en negrita', tambien: 'delgada · mayúsculas · minúsculas · cursiva · transparente · opaco', hace: 'Estilo de la letra.' },
      { di: 'aplica esto a todos', tambien: 'copia el estilo a todos', hace: 'Copia el estilo de la seleccionada a todas las de su carril.' },
      { di: 'bórralo', tambien: 'elimina esto · quítalo', hace: 'Borra la pieza seleccionada.' },
      { di: 'borra los subtítulos', tambien: 'elimina todos los textos · borra los zooms · vacía el carril de frames', hace: 'Borra TODAS las piezas de ese carril (se recuperan con «deshaz» o ↶). Para borrar solo algunas, diga cuáles («borra el primer y el tercer subtítulo»): eso lo hace la IA.' },
      { di: 'duplícalo', hace: 'Duplica la pieza seleccionada.' },
    ],
  },
]

/** En palabras: qué hace una lista de pasos (para mostrarlo en «📖 Órdenes de voz»). */
export function pasosEnPalabras(pasos: Paso[]): string {
  const P: Record<string, string> = { inicio: 'la tabla de carriles', txt: 'el apartado TEXTO', frm: 'el apartado FRAMES', zoom: 'el apartado ZOOM', trn: 'el apartado TRANSICIONES', efx: 'el apartado EFECTOS', sfx: 'el apartado SONIDOS', mus: 'el apartado MÚSICA', lib: 'la biblioteca', pc: 'la pantalla del objeto', pcs: 'Piezas del frame', cfg: 'la configuración', curve: 'las curvas', anim: 'la animación', font: 'texto y letra', place: 'tamaño y posición', split: 'dividir subtítulos', multi: 'configurar varios', atras: 'la pantalla anterior', editor: 'el Editor', creador_de_frames: 'el Creador de frames', lines: 'líneas y estilo', zbox: 'tamaño y posición', txtref: 'estilo desde una imagen' }
  const una = (p: Paso): string => {
    const a = p.args || {}
    switch (p.herramienta) {
      case 'abrir':
        return 'Abre ' + (P[a.destino] || a.destino) + (a.objeto ? ` del objeto «${a.objeto}»` : '')
      case 'ir_a_seccion':
        return 'Abre ' + (P[a.seccion] || a.seccion)
      case 'deslizar':
        return `Desliza hacia ${a.direccion || 'abajo'}${a.lento ? ' despacio' : ''}${a.cuanto === 'final' ? ' hasta el final' : a.cuanto === 'poco' ? ' un poco' : ''}`
      case 'tocar':
      case 'pulsar_boton':
        return a.texto === '↶' ? 'Deshace' : a.texto === '↷' ? 'Rehace' : `Toca «${a.texto}»`
      case 'escribir_campo':
        return `Escribe ${a.valor} en «${a.campo}»`
      case 'ir_a':
        return `Va al segundo ${a.segundo}`
      case 'reproducir':
        return a.pausa ? 'Pausa' : 'Reproduce'
      case 'crear_pieza':
        return `Crea ${({ txt: 'un texto', zoom: 'un zoom', trn: 'una transición', efx: 'un efecto' } as Record<string, string>)[a.carril] || 'una pieza'}` + (a.en != null ? ` en el segundo ${a.en}` : '')
      case 'cambiar_ajustes': {
        let c: Record<string, any> = {}
        try {
          c = JSON.parse(a.cambios_json || '{}')
        } catch {
          /* nada */
        }
        const v = (x: any) => (x && typeof x === 'object' ? (x.sumar != null ? '+' + x.sumar : x.restar != null ? '−' + x.restar : x.multiplicar != null ? '×' + x.multiplicar : JSON.stringify(x)) : String(x))
        const quien = a.filtro?.todas ? ' (a todas)' : a.filtro?.indices ? ` (a la n.º ${a.filtro.indices.join(', ')})` : ''
        return 'Cambia ' + Object.entries(c).map(([k, x]) => `${k} ${v(x)}`).join(', ') + quien
      }
      case 'copiar_ajustes':
        return 'Copia el estilo a todas las de su carril'
      case 'borrar_piezas':
        return a.filtro?.todas ? 'Borra TODAS las piezas ' + (P[a.filtro.carril] ? P[a.filtro.carril]!.replace(/^el apartado /, 'del carril ') : 'de ese carril') : a.filtro?.indices ? `Borra la n.º ${a.filtro.indices.join(', ')}` : 'Borra la pieza seleccionada'
      case 'duplicar_piezas':
        return 'Duplica la pieza'
      case 'ajustar_animacion_biblioteca':
        return 'Ajusta la animación de la biblioteca' + (a.duracion ? ` (dura ${a.duracion} s)` : a.duracion_factor ? ` (duración ×${a.duracion_factor})` : '') + (a.curva ? ` (curva ${a.curva})` : '')
      case 'animar_objetos':
        return `Pone «${a.animacion}» a ${a.todos ? 'todos los objetos' : (a.objetos || []).join(', ') || 'el objeto abierto'}`
      default:
        return p.herramienta.replace(/_/g, ' ')
    }
  }
  return pasos.map(una).join(' → ').replace(/§(\d+)§/g, (_, i) => `(número ${+i + 1} que diga)`)
}
