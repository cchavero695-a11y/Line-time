// Dónde se guardan las claves de la voz: en este navegador, por TRES vías a la vez,
// para que no se pierdan si Safari bloquea o tiene lleno uno de los almacenes:
// 1) memoria (mientras la página está abierta), 2) localStorage, 3) IndexedDB (otro almacén del navegador).

const mem: Record<string, string> = {}
let idb: Promise<IDBDatabase> | null = null
function abrir(): Promise<IDBDatabase> {
  idb ||= new Promise((res, rej) => {
    try {
      const r = indexedDB.open('linetime_claves', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('k')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    } catch (e) {
      rej(e)
    }
  })
  return idb
}
async function idbPoner(k: string, v: string) {
  try {
    const db = await abrir()
    await new Promise<void>((res, rej) => {
      const t = db.transaction('k', 'readwrite')
      if (v) t.objectStore('k').put(v, k)
      else t.objectStore('k').delete(k)
      t.oncomplete = () => res()
      t.onerror = () => rej(t.error)
    })
    return true
  } catch {
    return false
  }
}

export function leerClave(k: string): string {
  if (mem[k]) return mem[k]!
  try {
    const v = localStorage.getItem(k)
    if (v) return (mem[k] = v)
  } catch {
    /* bloqueado */
  }
  return ''
}

/** Guarda y COMPRUEBA. Devuelve '' si quedó guardado; si no, el motivo para mostrarlo. */
export async function guardarClave(k: string, v: string): Promise<string> {
  v = v.trim()
  mem[k] = v
  let ls = false
  let motivo = ''
  try {
    if (v) localStorage.setItem(k, v)
    else localStorage.removeItem(k)
    ls = (localStorage.getItem(k) || '') === v
  } catch (e) {
    motivo = (e as Error)?.name === 'QuotaExceededError' ? 'el almacenamiento del navegador está lleno' : 'Safari bloquea el almacenamiento (¿navegación privada o «Bloquear todas las cookies»?)'
  }
  const db = await idbPoner(k, v)
  if (ls || db) return ''
  return motivo || 'el navegador no deja guardar datos'
}

/** Al abrir la app: recupera de IndexedDB lo que localStorage haya perdido. */
export async function cargarClaves(ks: string[]) {
  try {
    const db = await abrir()
    await Promise.all(
      ks.map(
        (k) =>
          new Promise<void>((res) => {
            const r = db.transaction('k').objectStore('k').get(k)
            r.onsuccess = () => {
              if (r.result && !leerClave(k)) mem[k] = String(r.result)
              res()
            }
            r.onerror = () => res()
          }),
      ),
    )
  } catch {
    /* sin IndexedDB */
  }
}

/** Estado del almacén del navegador, para mostrarlo en ⚙. */
export function diagnosticoAlmacen(): string {
  try {
    localStorage.setItem('linetime_prueba', '1')
    localStorage.removeItem('linetime_prueba')
    let n = 0
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || ''
      n += k.length + (localStorage.getItem(k) || '').length
    }
    return `Almacén del navegador: funciona (${(n / 1024 / 1024).toFixed(2)} MB usados de ~5 MB)`
  } catch (e) {
    return (e as Error)?.name === 'QuotaExceededError'
      ? '⚠ Almacén del navegador LLENO: tu proyecto ocupa casi todo. Las claves se guardan en el almacén de respaldo.'
      : '⚠ Safari no deja guardar datos aquí (¿navegación privada o «Bloquear todas las cookies»?). Las claves se guardan en el almacén de respaldo.'
  }
}

/** Reparación: si alguna clave quedó guardada en la casilla del modelo, la pasa a su sitio. */
export async function repararClaves(kGemini: string, kGroq: string) {
  const sitios = ['linetime_gemini_modelo', 'linetime_groq_modelo']
  for (const s of sitios) {
    let v = ''
    try {
      v = (localStorage.getItem(s) || '').trim()
    } catch {
      continue
    }
    const destino = /^gsk_/.test(v) ? kGroq : /^AIza/.test(v) || (s.includes('gemini') && v.length >= 30 && !/^gemini/i.test(v) && !/\s/.test(v)) ? kGemini : ''
    if (!destino) continue
    if (!leerClave(destino)) await guardarClave(destino, v)
    try {
      localStorage.removeItem(s)
    } catch {
      /* nada */
    }
  }
}
