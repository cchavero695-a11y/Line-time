// Gemini mira imágenes: lo usan «Separar objetos», «Estilo desde una imagen» y «Analizar una referencia».
// La clave es la misma de la voz (⚙) y se queda solo en este navegador.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { leerClave } from '../voz/claves'

const claveGemini = () => leerClave('linetime_gemini_key') // la misma clave que la voz (⚙)
function conLimite(url: string, init: RequestInit, ms: number) {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  return fetch(url, { ...init, signal: ac.signal }).finally(() => clearTimeout(t))
}
export const MODELOS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.6-flash'] // medido: el lite encuentra las cajas casi al píxel en ~3 s

export const jsonSuelto = (t: string) => {
  const a = String(t || '').indexOf('{'),
    b = String(t || '').lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    return JSON.parse(t.slice(a, b + 1))
  } catch {
    return null
  }
}

/** Imagen (o cuadro de video) a JPEG en base64, como toJpeg del artefacto. */
export function aJpeg(src: CanvasImageSource, w: number, h: number, max = 1400, q = 0.9): string {
  const sc = Math.min(1, max / Math.max(w, h))
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(w * sc))
  cv.height = Math.max(1, Math.round(h * sc))
  cv.getContext('2d')!.drawImage(src, 0, 0, cv.width, cv.height)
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

