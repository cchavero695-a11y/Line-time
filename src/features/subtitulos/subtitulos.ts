// Subtítulos: leer archivos (.srt, .vtt, .txt, .json), repartirlos y acomodarlos a la voz del video.
// Copia fiel de la parte «subtítulos con tiempos» del artefacto.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { uid, vzAlign, vzFit, vzRefine, vzSegments } from '../../engine/motor.js'
import { porDefecto } from '../../model/proyecto'
import type { Clip, Proyecto } from '../../model/proyecto'
import { ASSET } from '../../store/archivos'
import { useEditor } from '../../store/editorStore'

export type Palabra = [string, number, number]
export interface Item {
  s: number
  e: number
  t: string
  w?: Palabra[]
}
type Lista = Item[] & { timed?: boolean }

const TP = '((?:\\d+:){1,2}\\d+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)'
const TRE = new RegExp('^\\s*' + TP + '\\s*s?\\s*(?:-->|->|–|—|-|a)\\s*' + TP + '\\s*s?\\s*(?:[|:\\-–—]\\s*)?(.*)$')
const toSec = (s: string) =>
  String(s)
    .replace(',', '.')
    .split(':')
    .reduce((a, p) => a * 60 + parseFloat(p), 0)

/* tiempos por palabra dentro del texto: «Centennial{0.10-0.62} Park{0.66-1.44}» ó «<00:00:00.100>Centennial» (WebVTT) */
function wordTimes(txt: string, _cs: number, ce: number | null) {
  const W: [string, number, number | null][] = []
  let clean = txt,
    m: RegExpExecArray | null
  if (/\{[^{}]*\d[^{}]*-[^{}]*\d[^{}]*\}/.test(txt)) {
    const re = /([^\s{}]+)\{\s*([\d:.,]+)\s*-\s*([\d:.,]+)\s*\}/g
    while ((m = re.exec(txt))) W.push([m[1]!, toSec(m[2]!), toSec(m[3]!)])
    clean = txt.replace(/\{[^{}]*\}/g, '')
  } else if (/<\d{1,2}:\d{2}(:\d{2})?[.,]\d+>/.test(txt)) {
    const re = /<(\d{1,2}:\d{2}(?::\d{2})?[.,]\d+)>\s*([^<\s]+)/g
    while ((m = re.exec(txt))) W.push([m[2]!.replace(/<\/?[a-z][^>]*>/gi, ''), toSec(m[1]!), null])
    for (let i = 0; i < W.length; i++) W[i]![2] = i < W.length - 1 ? W[i + 1]![1] : ce != null ? ce : W[i]![1] + 0.4
    clean = txt.replace(/<[^>]*>/g, '')
  }
  return {
    t: clean
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .trim(),
    w: W.filter((x) => isFinite(x[1]) && isFinite(x[2]!) && x[2]! >= x[1]) as Palabra[],
  }
}

/* archivo JSON: {"cues":[{"t","w":[["palabra",ini,fin]]}]} ó el de Whisper ({"segments":[{"text","words":[{"word","start","end"}]}]}) */
function parseSubsJson(txt: string): Lista | null {
  let j: any
  try {
    j = JSON.parse(txt)
  } catch {
    return null
  }
  const list = Array.isArray(j) ? j : j.cues || j.subtitles || j.segments
  if (!Array.isArray(list)) return null
  const out: Lista = []
  for (const q of list) {
    if (!q) continue
    const ws: Palabra[] = (q.w || q.words || [])
      .map((x: any) =>
        Array.isArray(x)
          ? [String(x[0]).trim(), +x[1], +x[2]]
          : [String(x.word || x.w || x.text || '').trim(), +(x.start != null ? x.start : x.s), +(x.end != null ? x.end : x.e)],
      )
      .filter((x: Palabra) => x[0] && isFinite(x[1]) && isFinite(x[2]))
    const t = String(q.t || q.text || ws.map((x) => x[0]).join(' ')).trim()
    if (!t) continue
    const qs = q.s != null ? q.s : q.start,
      qe = q.e != null ? q.e : q.end
    const s = isFinite(+qs) ? +qs : ws.length ? ws[0]![1] : NaN,
      e = isFinite(+qe) ? +qe : ws.length ? ws[ws.length - 1]![2] : NaN
    if (!isFinite(s) || !isFinite(e)) continue
    out.push({ s, e, t, w: ws })
  }
  out.timed = out.length > 0
  return out.length ? out : null
}

export function parseSubs(txt: string, T = 0): Lista {
  if (/^\s*[[{]/.test(txt)) {
    const js = parseSubsJson(txt)
    if (js) return js
  }
  const out: Lista = [],
    plain: string[] = []
  let c: { s: number; e: number; t: string[] } | null = null
  const push = () => {
    if (c && c.t.length) {
      const r = wordTimes(c.t.join('\n'), c.s, c.e)
      out.push({ s: c.s, e: c.e, t: r.t, w: r.w })
    }
    c = null
  }
  for (const raw of String(txt).split(/\r?\n/)) {
    const line = raw.trim(),
      m = line.match(TRE)
    if (m && (m[1]!.includes(':') || m[2]!.includes(':') || /-->|->/.test(line) || !/^\d+$/.test(line))) {
      push()
      const s = toSec(m[1]!),
        e = toSec(m[2]!)
      if (isFinite(s) && isFinite(e) && e > s) {
        c = { s, e, t: m[3]!.trim() ? [m[3]!.trim()] : [] }
        continue
      }
    }
    if (!line) {
      push()
      continue
    }
    if (/^\d+$/.test(line) && (!c || !(c as { t: string[] }).t.length)) continue
    if (c) (c as { t: string[] }).t.push(line)
    else plain.push(line)
  }
  push()
  out.timed = out.length > 0
  if (!out.length && plain.length) {
    let t = T
    for (const p of plain) {
      out.push({ s: t, e: t + 2, t: p })
      t += 2
    }
  }
  return out
}

/* con tiempos por palabra → empieza en su primera palabra y termina en la última (sin choques) */
export function fitByWords(items: Item[]): Item[] {
  const out = items.map((it) => {
    if (!(it.w && it.w.length)) return { s: it.s, e: it.e }
    const a = it.w[0]![1],
      b = it.w[it.w.length - 1]![2]
    return { s: Math.max(0, a - 0.04), e: b + 0.12 }
  })
  for (let i = 0; i < out.length - 1; i++) {
    const A = out[i]!,
      B = out[i + 1]!,
      wa = items[i]!.w,
      wb = items[i + 1]!.w
    if (A.e > B.s) {
      const m = wa && wa.length && wb && wb.length ? (wa[wa.length - 1]![2] + wb[0]![1]) / 2 : B.s
      A.e = Math.max(A.s + 0.1, Math.min(A.e, m))
      B.s = Math.max(B.s, A.e)
    }
  }
  return out.map((o, i) => Object.assign({}, items[i], { s: o.s, e: Math.max(o.e, o.s + 0.2) }))
}

/* ---------- oír la voz del video ---------- */
let VOICE: any = null
const toMono16k = (buf: AudioBuffer) => {
  const sr = buf.sampleRate,
    n = buf.length,
    ch = buf.numberOfChannels,
    m = new Float32Array(n)
  for (let c = 0; c < ch; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) m[i]! += d[i]! / ch
  }
  if (Math.abs(sr - 16000) < 1) return { x: m, dur: buf.duration }
  const k = sr / 16000,
    L = Math.floor(n / k),
    x = new Float32Array(L)
  for (let i = 0; i < L; i++) {
    const a = Math.floor(i * k),
      b = Math.min(n, Math.floor((i + 1) * k))
    let s = 0
    for (let q = a; q < b; q++) s += m[q]!
    x[i] = s / Math.max(1, b - a)
  }
  return { x, dur: buf.duration }
}
const decodeWith = (ctx: BaseAudioContext, ab: ArrayBuffer) =>
  new Promise<AudioBuffer>((res, rej) => {
    let done = false
    const ok = (b: AudioBuffer) => {
        if (!done) {
          done = true
          res(b)
        }
      },
      ko = (e?: unknown) => {
        if (!done) {
          done = true
          rej(e || new Error('decode'))
        }
      }
    try {
      const p = ctx.decodeAudioData(ab, ok, ko)
      if (p && p.then) p.then(ok, ko)
    } catch (e) {
      ko(e)
    }
  })
async function hearDecode(b: Blob) {
  if (b.size > 350 * 1024 * 1024) throw new Error('grande')
  const ab = await b.arrayBuffer()
  const w = window as any
  const OAC = w.OfflineAudioContext || w.webkitOfflineAudioContext
  if (OAC) {
    try {
      return toMono16k(await decodeWith(new OAC(1, 16000, 16000), ab.slice(0)))
    } catch {
      /* camino 2 */
    }
  }
  const AC = w.AudioContext || w.webkitAudioContext
  if (AC) {
    const ctx = new AC()
    try {
      return toMono16k(await decodeWith(ctx, ab.slice(0)))
    } catch {
      /* camino 3 */
    } finally {
      try {
        ctx.close()
      } catch {
        /* nada */
      }
    }
  }
  throw new Error('decode')
}
/* camino 3: reproducir el video en silencio y escuchar lo que suena */
async function hearPlay(b: Blob, onProg?: (p: number) => void) {
  const w = window as any
  const AC = w.AudioContext || w.webkitAudioContext
  if (!AC) throw new Error('Este navegador no permite oír audio.')
  const v = document.createElement('video') as HTMLVideoElement & { preservesPitch?: boolean }
  v.playsInline = true
  v.preload = 'auto'
  v.src = URL.createObjectURL(b)
  try {
    v.preservesPitch = false
  } catch {
    /* nada */
  }
  await new Promise((res, rej) => {
    v.onloadedmetadata = res
    v.onerror = () => rej(new Error('No pude abrir el video.'))
    setTimeout(() => rej(new Error('El video tardó demasiado en abrir.')), 20000)
  })
  const dur = v.duration
  if (!(dur > 0)) throw new Error('No pude leer la duración del video.')
  const ctx = new AC()
  if (ctx.state === 'suspended')
    try {
      await ctx.resume()
    } catch {
      /* nada */
    }
  const src = ctx.createMediaElementSource(v),
    sp = ctx.createScriptProcessor(4096, 1, 1),
    mute = ctx.createGain()
  mute.gain.value = 0
  src.connect(sp)
  sp.connect(mute)
  mute.connect(ctx.destination)
  const N = Math.ceil(dur * 16000) + 16000,
    x = new Float32Array(N),
    sr = ctx.sampleRate
  sp.onaudioprocess = (ev: AudioProcessingEvent) => {
    if (v.paused) return
    const d = ev.inputBuffer.getChannelData(0),
      t1 = v.currentTime,
      span = (d.length / sr) * v.playbackRate,
      t0 = Math.max(0, t1 - span)
    for (let i = 0; i < d.length; i++) {
      const k = Math.floor((t0 + (i / d.length) * span) * 16000)
      if (k >= 0 && k < N) x[k] = d[i]!
    }
    if (onProg) onProg(Math.min(1, t1 / dur))
  }
  try {
    v.playbackRate = 4
  } catch {
    /* nada */
  }
  try {
    await v.play()
  } catch {
    v.muted = false
    try {
      await v.play()
    } catch {
      throw new Error('El navegador no dejó reproducir el video para oírlo. Toca el botón de nuevo.')
    }
  }
  await new Promise<void>((res, rej) => {
    let last = -1,
      still = 0
    v.onended = () => res()
    const chk = setInterval(() => {
      if (v.ended || v.currentTime >= dur - 0.05) {
        clearInterval(chk)
        res()
        return
      }
      if (Math.abs(v.currentTime - last) < 0.01) {
        if (++still > 32) {
          clearInterval(chk)
          try {
            v.pause()
          } catch {
            /* nada */
          }
          rej(new Error('El video se detuvo mientras lo escuchaba.'))
        }
      } else {
        still = 0
        last = v.currentTime
      }
    }, 250)
  })
  try {
    sp.disconnect()
    src.disconnect()
    ctx.close()
  } catch {
    /* nada */
  }
  URL.revokeObjectURL(v.src)
  for (let i = 1; i < N - 1; i++) if (x[i] === 0 && x[i - 1] !== 0 && x[i + 1] !== 0) x[i] = (x[i - 1]! + x[i + 1]!) / 2
  return { x: x.subarray(0, Math.ceil(dur * 16000)), dur }
}
async function voiceOf(onMsg?: (m: string) => void) {
  const b = ASSET.video?.blob
  if (!b) throw new Error('Primero carga el video en el carril VIDEO.')
  const key = ((b as File).name || '') + '|' + b.size
  if (VOICE && VOICE.key === key) return VOICE
  let a: { x: Float32Array; dur: number } | null = null
  try {
    a = await hearDecode(b)
  } catch {
    /* sigue */
  }
  if (!a || !a.x.length) {
    useEditor.getState().avisar('Escuchando el video… (puede tardar un poco)')
    a = await hearPlay(b, (p) => onMsg?.('Escuchando el video… ' + Math.round(p * 100) + '%'))
  }
  let peak = 0
  for (let i = 0; i < a.x.length; i += 7) peak = Math.max(peak, Math.abs(a.x[i]!))
  if (peak < 1e-4) throw new Error('El video no tiene sonido (o el navegador no me deja oírlo).')
  const r = vzSegments(a.x, 16000)
  VOICE = { key, segs: r.segs, fsegs: r.fsegs, vals: r.vals, peaks: r.peaks, dur: a.dur }
  return VOICE
}
/* items en orden → mismos items con tiempos que caen donde se habla */
async function alignItems(items: Item[], timed: boolean, dur: number, onMsg?: (m: string) => void): Promise<Item[]> {
  const v = await voiceOf(onMsg)
  if (!v.segs.length) throw new Error('No encontré voz en el video.')
  const free = vzFit(
    items.map((i) => ({ t: i.t })),
    v,
    { dur: v.dur },
  )
  let al: any
  if (timed) {
    const fit = vzFit(items, v, { dur: v.dur })
    const far = free ? items.reduce((s, it, i) => s + Math.abs(free[i].s - it.s), 0) / items.length : 0
    al = far > 1.2 && free ? free : fit || vzRefine(items, v.segs, { dur: v.dur })
  } else
    al =
      free ||
      vzAlign(
        items.map((i) => i.t),
        v.segs,
        { dur: v.dur, peaks: v.peaks },
      )
  if (!al) throw new Error('No pude acomodarlos.')
  return items.map((it, i) => ({ t: it.t, w: it.w, s: al[i].s, e: Math.min(al[i].e, dur) }))
}

/* ---- ajuste exacto con el archivo de tiempos por palabra ---- */
const nrmW = (w: string) =>
  String(w)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]/g, '')
function simW(a: string, b: string) {
  if (!a || !b) return 0
  if (a === b) return 1
  const n = a.length,
    m = b.length
  if (Math.abs(n - m) > Math.max(n, m) * 0.5) return 0
  let prev = Array.from({ length: m + 1 }, (_, j) => j),
    cur = new Array<number>(m + 1)
  for (let i = 1; i <= n; i++) {
    cur[0] = i
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    ;[prev, cur] = [cur, prev]
  }
  const r = 1 - prev[m]! / Math.max(n, m)
  return r >= 0.6 ? r : 0
}
const txtList = (P: Proyecto) => P.clips.filter((c) => c.lane === 'txt').sort((a, b) => a.ts - b.ts)
function allWords(P: Proyecto): Palabra[] {
  if (P.words && P.words.length) return P.words
  const ws: Palabra[] = []
  for (const c of txtList(P)) if (c.wt) for (const w of c.wt as Palabra[]) ws.push(w)
  ws.sort((a, b) => a[1] - b[1])
  return ws
}
function fitByFile(list: Clip[], words: Palabra[]) {
  const A: { n: string; ci: number }[] = []
  list.forEach((c, ci) =>
    String(c.text)
      .split(/\s+/)
      .forEach((w) => {
        const n = nrmW(w)
        if (n) A.push({ n, ci })
      }),
  )
  const B = words.map((w) => nrmW(w[0])),
    n = A.length,
    m = B.length
  if (!n || !m) return null
  const W = m + 1,
    S = new Float32Array((n + 1) * W),
    D = new Uint8Array((n + 1) * W)
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = simW(A[i - 1]!.n, B[j - 1]!),
        dg = s ? S[(i - 1) * W + j - 1]! + 1 + s : -1,
        up = S[(i - 1) * W + j]!,
        lf = S[i * W + j - 1]!
      if (dg >= up && dg >= lf) {
        S[i * W + j] = dg
        D[i * W + j] = 1
      } else if (up >= lf) {
        S[i * W + j] = up
        D[i * W + j] = 2
      } else {
        S[i * W + j] = lf
        D[i * W + j] = 3
      }
    }
  const hit = new Array<number>(n).fill(-1)
  let i = n,
    j = m
  while (i > 0 && j > 0) {
    const d = D[i * W + j]
    if (d === 1) {
      hit[i - 1] = j - 1
      i--
      j--
    } else if (d === 2) i--
    else j--
  }
  type O = { a: number | null; b: number | null; k: number; j0: number | null; j1: number | null; lead: boolean; trail: boolean; guess?: number }
  const out: O[] = list.map(() => ({ a: null, b: null, k: 0, j0: null, j1: null, lead: false, trail: false }))
  A.forEach((x, ix) => {
    const h = hit[ix]!
    if (h < 0) return
    const w = words[h]!,
      o = out[x.ci]!
    o.k++
    if (o.a == null || w[1] < o.a) o.a = w[1]
    if (o.b == null || w[2] > o.b) o.b = w[2]
    if (o.j0 == null || h < o.j0) o.j0 = h
    if (o.j1 == null || h > o.j1) o.j1 = h
  })
  A.forEach((x, ix) => {
    const o = out[x.ci]!
    if (hit[ix]! >= 0 || o.j0 == null) return
    const firstIx = A.findIndex((y) => y.ci === x.ci),
      lastIx = A.length - 1 - [...A].reverse().findIndex((y) => y.ci === x.ci)
    let before = true
    for (let q = firstIx; q < ix; q++) if (hit[q]! >= 0) before = false
    let after = true
    for (let q = ix + 1; q <= lastIx; q++) if (hit[q]! >= 0) after = false
    if (before) o.lead = true
    if (after) o.trail = true
  })
  for (let q = 0; q < out.length; q++) {
    const o = out[q]!
    if (o.j0 == null) continue
    if (o.lead) {
      let pj = -1
      for (let r = q - 1; r >= 0; r--)
        if (out[r]!.j1 != null) {
          pj = out[r]!.j1!
          break
        }
      if (o.j0 - 1 > pj) o.a = words[pj + 1]![1]
    }
    if (o.trail) {
      let nj = words.length
      for (let r = q + 1; r < out.length; r++)
        if (out[r]!.j0 != null) {
          nj = out[r]!.j0!
          break
        }
      if (o.j1! + 1 < nj) o.b = words[nj - 1]![2]
    }
  }
  const tot = hit.filter((h) => h >= 0).length
  for (let q = 0; q < out.length; q++)
    if (out[q]!.a == null) {
      let p = q - 1
      while (p >= 0 && out[p]!.a == null) p--
      let r = q + 1
      while (r < out.length && out[r]!.a == null) r++
      const lo = p >= 0 ? out[p]!.b! : list[q]!.ts,
        hi = r < out.length ? out[r]!.a! : lo + Math.max(0.5, list[q]!.te - list[q]!.ts)
      const cnt = r - p - 1,
        k = q - p - 1,
        st = (hi - lo) / Math.max(1, cnt)
      out[q]!.a = lo + k * st
      out[q]!.b = lo + (k + 1) * st
      out[q]!.guess = 1
    }
  const res = out.map((o) => ({ s: Math.max(0, o.a! - (o.guess ? 0 : 0.04)), e: o.b! + (o.guess ? 0 : 0.12) }))
  for (let q = 0; q < res.length - 1; q++)
    if (res[q]!.e > res[q + 1]!.s) {
      res[q]!.e = Math.max(res[q]!.s + 0.1, (out[q]!.b! + out[q + 1]!.a!) / 2)
      res[q + 1]!.s = Math.max(res[q + 1]!.s, res[q]!.e)
    }
  res.forEach((r) => {
    if (r.e < r.s + 0.2) r.e = r.s + 0.2
  })
  return { res, found: tot, total: n }
}

const withTimeout = <X,>(p: Promise<X>, ms: number, msg: string) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(msg)), ms))])

function ponerTiempos(res: { s: number; e: number }[]) {
  const st = useEditor.getState()
  st.cambiar(
    (P) => {
      txtList(P).forEach((c, i) => {
        c.ts = +res[i]!.s.toFixed(2)
        c.te = +res[i]!.e.toFixed(2)
      })
    },
    { ya: true },
  )
}

/** Botón «🎯 Ajustar a la voz del video». */
export async function ajustarALaVoz() {
  const st = useEditor.getState()
  const P = st.P
  const list = txtList(P)
  if (!list.length) return st.avisar('No hay subtítulos')
  const words = allWords(P)
  if (words.length) {
    const out = fitByFile(list, words)
    if (out && out.found >= out.total * 0.5) {
      ponerTiempos(out.res)
      return st.avisar(`Subtítulos acomodados con los tiempos de cada palabra del archivo (${out.found} de ${out.total} palabras encontradas).`)
    }
  }
  st.avisar('Escuchando el video…')
  try {
    const items: Item[] = list.map((c) => ({ t: String(c.text).replace(/\s+/g, ' '), s: c.ts, e: c.te, w: c.wt as Palabra[] | undefined }))
    const withW = items.filter((x) => x.w && x.w.length).length
    if (withW === items.length) {
      ponerTiempos(fitByWords(items))
      return st.avisar('Subtítulos acomodados con los tiempos de cada palabra del archivo.')
    }
    let out = await withTimeout(alignItems(items, true, P.dur), Math.max(45000, (ASSET.video?.dur || 60) * 1200), 'Tardó demasiado en escuchar el audio.')
    if (withW) {
      const fw = fitByWords(items)
      out = out.map((o, i) => (items[i]!.w && items[i]!.w!.length ? fw[i]! : o))
    }
    ponerTiempos(out)
    st.avisar('Subtítulos acomodados a la voz.')
  } catch (e) {
    st.avisar(e instanceof Error && e.message ? e.message : 'No pude oír el audio de este video.')
  }
}

/** subGenerate + makeSubs del artefacto. Devuelve el mensaje final. */
export async function generarSubtitulos(raw: string, opc: { reemplazar: boolean; alinear: boolean }, onMsg: (m: string) => void) {
  const st = useEditor.getState()
  const P = st.P
  let items: Item[] = parseSubs(raw, st.T)
  const timed = !!(items as Lista).timed
  if (!timed) {
    /* sin tiempos: cada línea es un subtítulo */
    const parts = String(raw)
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean)
    if (!parts.length) throw new Error('Pega primero el texto del video.')
    const D = P.video && (P.video.dur || 0) > 0 ? P.video.dur! : P.dur,
      tot = parts.reduce((a, x) => a + x.length, 0)
    let t = 0
    items = parts.map((p, i) => {
      const dd = (D * p.length) / tot,
        o = { s: t, e: i === parts.length - 1 ? D : t + dd, t: p }
      t += dd
      return o
    })
  } else items = items.map((x) => ({ s: x.s, e: x.e, w: x.w, t: String(x.t).replace(/\s*\n\s*/g, ' ').trim() })).filter((x) => x.t)
  const nW = items.filter((x) => x.w && x.w.length).length
  if (nW) items = fitByWords(items)
  if (nW < items.length && opc.alinear && ASSET.video?.blob) {
    onMsg('Escuchando el video…')
    const D = ASSET.video?.dur || P.dur || 60
    try {
      items = await withTimeout(alignItems(items, timed, P.dur, onMsg), Math.max(45000, D * 1000 * 1.2), 'tardó demasiado en escuchar el audio.')
    } catch (e) {
      st.avisar((e instanceof Error && e.message ? e.message : 'No pude oír el audio') + ' Dejé los tiempos como venían.')
    }
    onMsg('')
  }
  if (!items.length) throw new Error('no encontré subtítulos en el texto.')
  hacerSubs(items, opc.reemplazar)
}

function hacerSubs(items: Item[], reemplazar: boolean) {
  const st = useEditor.getState()
  const cl = st.selId ? st.P.clips.find((c) => c.id === st.selId) : null
  const b = cl && cl.lane === 'txt' ? cl : null
  const conW = items.some((x) => x.w && x.w.length)
  let lastId: string | null = null
  st.cambiar(
    (P) => {
      if (reemplazar) P.clips = P.clips.filter((c) => c.lane !== 'txt')
      const size = b ? b.size : Math.round(P.h * 0.05)
      if (conW) {
        P.words = []
        for (const it of items) if (it.w) for (const w of it.w) P.words.push([w[0], +w[1], +w[2]])
        P.words.sort((a, c) => a[1] - c[1])
      }
      for (const it of items.slice(0, 800)) {
        const o: Partial<Clip> = {
          sub: 1,
          wt: it.w && it.w.length ? it.w : undefined,
          text: it.t,
          weight: b ? b.weight : 700,
          size,
          ls: b ? b.ls : -1,
          y: b ? b.y : Math.round(P.h * 0.3),
          x: b ? b.x : 0,
          s: b ? b.s : 1,
          o: b ? b.o : 1,
          anim: b ? b.anim : '',
          ts: +it.s.toFixed(2),
          te: +it.e.toFixed(2),
        }
        const c = crearClipTexto(P, o)
        if (c.te > P.dur) P.dur = Math.ceil(c.te)
        P.clips.push(c)
        lastId = c.id
      }
    },
    { ya: true },
  )
  if (lastId) st.seleccionar(lastId)
  st.avisar(items.length + ' subtítulos generados' + (conW ? ' con los tiempos de cada palabra' : ''))
}

/* lee texto en cualquier codificación común (UTF-8, UTF-16 o Latin-1) */
export async function leerTexto(f: File) {
  const u = new Uint8Array(await f.arrayBuffer())
  if (!u.length) throw new Error('El archivo está vacío (si está en iCloud, ábrelo primero en Archivos para que se descargue).')
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u.subarray(2))
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u.subarray(2))
  let z = 0
  for (let i = 1; i < Math.min(u.length, 400); i += 2) if (u[i] === 0) z++
  if (z > 40) return new TextDecoder('utf-16le').decode(u)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u)
  } catch {
    return new TextDecoder('windows-1252').decode(u)
  }
}

function crearClipTexto(P: Proyecto, o: Partial<Clip>): Clip {
  return Object.assign({ id: uid(), lane: 'txt', ts: 0, te: 2 }, porDefecto('txt', P), o) as Clip
}
