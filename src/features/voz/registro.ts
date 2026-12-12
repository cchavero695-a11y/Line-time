// Registro de lo que hace la voz (micrófono, voz a texto, IA, errores), para encontrar fallos en el iPad.
// Se ve en ⚙ → «Registro» y se puede copiar para mandárselo a Claude. No guarda claves.
const K = 'linetime_registro'
let lineas: string[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(K) || '[]')
  } catch {
    return []
  }
})()
const oyentes = new Set<() => void>()

export function anotar(texto: string) {
  const d = new Date()
  const h = d.toLocaleTimeString('es', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0').slice(0, 1)
  lineas.push(h + ' ' + texto.replace(/gsk_\w+|AIza[\w-]+/g, '[clave]').slice(0, 300))
  if (lineas.length > 80) lineas = lineas.slice(-80)
  try {
    localStorage.setItem(K, JSON.stringify(lineas))
  } catch {
    /* sin almacén: queda en memoria */
  }
  oyentes.forEach((f) => f())
}
export const leerRegistro = () => lineas.slice()
export function borrarRegistro() {
  lineas = []
  try {
    localStorage.removeItem(K)
  } catch {
    /* nada */
  }
  oyentes.forEach((f) => f())
}
export function escucharRegistro(f: () => void) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
