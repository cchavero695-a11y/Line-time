// Botón 🎙: toca una vez para que escuche (manos libres) o mantenlo pulsado para hablar.
import { useEffect, useRef, useState } from 'react'
import { calentar, claveGemini, comprobarGemini, guardarGemini, modeloGemini, MODELO_DEFECTO } from './gemini'
import { calentarGroq, claveGroq, comprobarGroq, guardarGroq, modeloGroqGuardado, transcribirGroq } from './groq'
import { OrdenesVoz } from './OrdenesVoz'
import { ordenar, reintentarGemini } from './orden'
import { cargarClaves, diagnosticoAlmacen, repararClaves } from './claves'
import { K_GEMINI } from './gemini'
import { K_GROQ } from './groq'
import { b64aBlob, Oido, type EstadoOido } from './oido'
import { Dictado, hayDictado } from './dictado'
import { anotar, borrarRegistro, escucharRegistro, leerRegistro } from './registro'

import { useEditor } from '../../store/editorStore'

/** Orden para el creador de frames: necesita texto; si llegó solo audio, Groq lo pasa a texto. */
async function ordenFrames(o: { audio?: string; texto?: string }): Promise<string> {
  let t = (o.texto || '').trim()
  if (!t && o.audio) {
    if (!claveGroq()) throw new Error('Para hablarle al creador de frames necesito la clave de Groq (⚙) o el modo dictado.')
    t = (await transcribirGroq(b64aBlob(o.audio))).trim()
  }
  if (!t) throw new Error('No entendí nada. Repítelo un poco más fuerte.')
  anotar('Creador de frames: «' + t + '»')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return String(await (window as any).__ltOrdenFrames(t))
}

declare const __VERSION__: number
const VERSION = new Date(__VERSION__).toLocaleString('es', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const K_OIDO = 'linetime_oido'
const leerOido = () => {
  try {
    const v = localStorage.getItem(K_OIDO) || 'auto'
    return v === 'dictado' ? 'auto' : v // el dictado de Safari ya no es el predeterminado: falla en iPad
  } catch {
    return 'auto'
  }
}
/**
 * whisper = la app graba tu frase y Groq la pasa a texto (rápido y fiable en iPad) — lo normal si hay clave de Groq
 * dictado = el dictado de Safari · audio = se manda la grabación a Gemini
 */
function modoOido(): 'whisper' | 'dictado' | 'audio' {
  const v = leerOido()
  if (v === 'whisper') return claveGroq() ? 'whisper' : 'audio'
  if (v === 'dictado') return hayDictado() ? 'dictado' : 'audio'
  if (v === 'audio') return 'audio'
  return claveGroq() ? 'whisper' : hayDictado() && !claveGemini() ? 'dictado' : 'audio'
}
const audio = new Oido()
const dictado = new Dictado()
let oido: Oido | Dictado = audio

export function BotonVoz() {
  const [est, setEst] = useState<EstadoOido>('apagado')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(0)
  const [ajustes, setAjustes] = useState(false)
  const [ordenes, setOrdenes] = useState(false)
  const cola = useRef<{ audio?: string; texto?: string }[]>([])
  const trabajando = useRef(false)
  const actual = useRef<AbortController | null>(null)
  const [teclado, setTeclado] = useState(false)
  const [escrito, setEscrito] = useState('')
  const pulsado = useRef<{ t: number; largo: boolean; solo: boolean; ok?: Promise<boolean>; timer?: ReturnType<typeof setTimeout> } | null>(null)
  const borrarMsg = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const decir = (t: string, ms = 5000) => {
    setMsg(t)
    clearTimeout(borrarMsg.current)
    if (ms) borrarMsg.current = setTimeout(() => setMsg(''), ms)
  }

  const siguiente = async () => {
    if (trabajando.current) return
    const o = cola.current.shift()
    if (!o) return
    trabajando.current = true
    const ac = new AbortController()
    actual.current = ac
    setOcupado((n) => n + 1)
    decir('Pensando…', 0)
    anotar('Orden: ' + (o.texto ? '«' + o.texto + '»' : 'audio'))
    try {
      // tope de 30 s: si un servicio se cuelga, la voz no se queda bloqueada para las órdenes siguientes
      let reloj: ReturnType<typeof setTimeout> | undefined
      const tope = new Promise<string>((_, no) => (reloj = setTimeout(() => no(new Error('La IA tardó demasiado (más de 30 s). Repite la orden.')), 30000)))
      // en la pestaña «Creador de frames» la orden va al creador (no a la línea de tiempo), sin cambiar de pestaña
      const enFrames = useEditor.getState().modo === 'frames' && typeof (window as any).__ltOrdenFrames === 'function'
      const r = await Promise.race([enFrames ? ordenFrames(o) : ordenar(o, (paso) => !ac.signal.aborted && decir('⚙ ' + paso + '…', 0), ac.signal), tope]).finally(() => clearTimeout(reloj))
      anotar('→ ' + r)
      if (!ac.signal.aborted) decir(r, 8000)
    } catch (e) {
      const m = e instanceof Error ? e.message : 'No pude hacer la orden.'
      anotar('✗ ' + m)
      if (!ac.signal.aborted) decir(m, 7000)
    } finally {
      ac.abort() // si se pasó del tope, se corta lo que quede en marcha
      actual.current = null
      trabajando.current = false
      setOcupado((n) => n - 1)
      void siguiente()
    }
  }
  /** Una orden nueva reemplaza a la que esté en curso (la anterior caduca y se cancela). */
  const encolar = (o: { audio?: string; texto?: string }) => {
    if (actual.current) {
      anotar('Orden anterior cancelada: llegó una nueva')
      actual.current.abort()
    }
    cola.current = [o]
    void siguiente()
  }

  useEffect(() => {
    void cargarClaves([K_GEMINI, K_GROQ]).then(() => repararClaves(K_GEMINI, K_GROQ))
    audio.onEstado = (e) => {
      setEst(e)
      if (e === 'apagado') anotar('Micrófono apagado')
    }
    audio.onAviso = (t) => decir(t, 9000)
    audio.onNota = anotar
    // con el micrófono encendido, cualquier toque o clic en la página despierta el sonido si Safari lo pausó
    const despertar = () => audio.despertar()
    document.addEventListener('pointerup', despertar, true)
    document.addEventListener('keydown', despertar, true)
    const alVolver = () => !document.hidden && anotar('Página visible de nuevo (' + audio.info() + ')')
    document.addEventListener('visibilitychange', alVolver)
    audio.onFrase = async (a, seg) => {
      anotar(`Micrófono: frase de ${seg.toFixed(1)} s`)
      if (modoOido() !== 'whisper') return encolar({ audio: a })
      decir('✍ Pasando a texto…', 0)
      const t0 = performance.now()
      try {
        const t = await transcribirGroq(b64aBlob(a))
        anotar(`Whisper (${((performance.now() - t0) / 1000).toFixed(1)} s): «${t}»`)
        if (!t) return decir('No entendí nada. Repítelo un poco más fuerte.', 3500)
        decir('🎙 «' + t + '»', 0)
        encolar({ texto: t })
      } catch (e) {
        anotar('Whisper falló: ' + (e instanceof Error ? e.message : String(e)))
        if (claveGemini()) encolar({ audio: a }) // plan B: Gemini escucha el audio
        else decir(e instanceof Error ? e.message : 'No pude pasar la voz a texto.', 7000)
      }
    }
    dictado.onEstado = setEst
    dictado.onTexto = (t, final) => {
      if (!final) return decir('🎙 ' + t + '…', 0)
      if (!t) return decir('No me dejaron usar el micrófono. Revisa el permiso en Safari.', 7000)
      encolar({ texto: t })
    }
    return () => {
      document.removeEventListener('pointerup', despertar, true)
      document.removeEventListener('keydown', despertar, true)
      document.removeEventListener('visibilitychange', alVolver)
      oido.apagar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // el micrófono funciona SIEMPRE: las órdenes ⚡ no necesitan clave; si una orden necesita IA y falta clave, se avisa
  const asegurarClave = () => true
  /** Se llama EN el mismo toque (regla del iPad): enciende el micrófono sin esperar nada antes. */
  const encender = async (automatico: boolean) => {
    oido = modoOido() === 'dictado' ? dictado : audio
    oido.automatico = automatico
    try {
      const listo = oido.encender()
      calentar()
      calentarGroq()
      await listo
      anotar(`Micrófono encendido (modo ${modoOido()}${oido === audio ? ', sonido ' + audio.info() : ''})`)
      if (oido === audio)
        setTimeout(() => {
          // vigilancia: si en 5 s no llegó NADA de sonido, el iPad tiene el micrófono mudo
          if (audio.estado === 'apagado' || audio.maxNivel > 0.004) return
          // solo queda anotado: un cuarto en silencio también da poco nivel (el vigía del micrófono se encarga de los cortes reales)
          anotar(`Micrófono: nivel máximo bajo en 5 s: ${audio.maxNivel.toFixed(4)} (${audio.info()})`)
        }, 5000)
      return true
    } catch (e) {
      const n = (e as Error)?.name
      anotar('Micrófono NO encendió: ' + n + ' ' + ((e as Error)?.message || ''))
      decir(
        n === 'NotAllowedError'
          ? 'Safari no me deja usar el micrófono. Ajustes del iPad → Safari → Micrófono → Permitir, y recarga la página.'
          : n === 'TimeoutError'
            ? 'El micrófono no respondió y lo reinicié. Toque 🎙 de nuevo. Si otra pestaña o app está usando el micrófono, ciérrela.'
          : n === 'NotReadableError' || n === 'AbortError'
            ? 'Otra pestaña o app está usando el micrófono. Ciérrela (o termine de dictar ahí) y toque 🎙 de nuevo.'
          : n === 'NotFoundError'
            ? 'No encuentro ningún micrófono.'
            : 'No pude encender el micrófono: ' + ((e as Error)?.message || n),
        9000,
      )
      return false
    }
  }

  /** Al soltar el botón (o si el iPad cancela el toque: se trata igual). */
  const soltar = () => {
    const p = pulsado.current as ({ solo?: boolean } & NonNullable<typeof pulsado.current>) | null
    pulsado.current = null
    if (!p) return
    clearTimeout(p.timer)
    audio.despertar() // al soltar el dedo Safari sí acepta el toque: si el sonido quedó en pausa, arranca aquí
    if (p.largo) {
      oido.terminarForzado()
      if (p.solo) setTimeout(() => oido.apagar(), 50)
      return
    }
    // toque corto: encender / apagar la escucha manos libres
    if (p.solo) {
      oido.automatico = true
      void p.ok?.then((ok) => ok && decir('Te escucho. Da tu orden cuando quieras.', 4000))
    } else {
      oido.apagar()
      decir('Escucha apagada.', 2000)
    }
  }

  return (
    <>
      <div className="vozbox">
        <button
          className={`voz ${est} ${ocupado ? 'pensando' : ''}`}
          title="Toca: escucha manos libres · Mantén pulsado: habla mientras lo tienes pulsado"
          onPointerDown={(e) => {
            if (!asegurarClave()) return
            e.currentTarget.setPointerCapture(e.pointerId)
            const yaEstaba = est !== 'apagado'
            const p: NonNullable<typeof pulsado.current> = { t: Date.now(), largo: false, solo: !yaEstaba }
            pulsado.current = p
            // el micrófono se enciende YA, en el toque mismo (si no, el iPad lo deja mudo)
            if (!yaEstaba) p.ok = encender(false)
            p.timer = setTimeout(async () => {
              p.largo = true
              if (p.ok && !(await p.ok)) return
              if (pulsado.current !== p) return // soltó mientras se encendía el micrófono
              oido.empezarForzado()
              decir('🗣 Te oigo… suelta el botón al terminar.', 0)
            }, 380)
          }}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <rect x="5.2" y="1.5" width="5.6" height="9" rx="2.8" fill="currentColor" />
            <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </svg>
          <span className="lbl">{est === 'hablando' ? 'Oyendo' : est === 'esperando' ? 'Escuchando' : 'Voz'}</span>
        </button>
        <button className="vozcfg" title="Escribir o dictar con el teclado del iPad" onClick={() => setTeclado((v) => !v)}>
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
            <rect x="1" y="3.5" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.3" fill="none" />
            <path d="M4 6.5h1M7 6.5h1M10 6.5h1M5 9.5h6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </button>
        <button className="vozcfg" title="Órdenes de voz: las rápidas ⚡ y las de la IA 🤖" onClick={() => setOrdenes(true)}>
          📖
        </button>
        <button className="vozcfg" title="Ajustes de la voz" onClick={() => setAjustes(true)}>
          ⚙
        </button>
        {teclado ? (
          <form
            className="voztecla"
            onSubmit={(e) => {
              e.preventDefault()
              if (escrito.trim()) encolar({ texto: escrito.trim() })
              setEscrito('')
            }}
          >
            <input autoFocus type="text" enterKeyHint="send" value={escrito} onChange={(e) => setEscrito(e.target.value)} placeholder="Escribe o toca 🎤 del teclado y habla" />
            <button type="submit">Hacer</button>
          </form>
        ) : null}
        {msg ? <span className={'vozmsg' + (teclado ? ' bajo' : '')}>{msg}</span> : null}
      </div>
      {ajustes ? <AjustesVoz cerrar={() => setAjustes(false)} probar={(t) => encolar({ texto: t })} verOrdenes={() => (setAjustes(false), setOrdenes(true))} /> : null}
      {ordenes ? <OrdenesVoz cerrar={() => setOrdenes(false)} /> : null}
    </>
  )
}

function AjustesVoz({ cerrar, probar, verOrdenes }: { cerrar: () => void; probar: (t: string) => void; verOrdenes: () => void }) {
  const [clave, setClave] = useState(claveGemini())
  const [modelo, setModelo] = useState(modeloGemini())
  const [orden, setOrden] = useState('')
  const [modoOido, setModoOido] = useState(leerOido())
  const [groq, setGroq] = useState(claveGroq())
  const [modeloGroq, setModeloGroq] = useState(modeloGroqGuardado())
  const [ver, setVer] = useState(false)
  /** Si una clave quedó en la casilla equivocada, la pone en su sitio. */
  const ordenarCasillas = () => {
    const todas = [clave, groq, modelo, modeloGroq].map((x) => x.trim())
    const g = todas.find((x) => /^gsk_/.test(x)) || ''
    const pareceClave = (x: string) => x.length >= 30 && !/^gemini/i.test(x) && !/\s/.test(x) && !/^gsk_/.test(x)
    const a = todas.find((x) => /^AIza/.test(x)) || (clave.trim() && !/^gsk_/.test(clave.trim()) ? clave.trim() : '') || (pareceClave(modelo.trim()) ? modelo.trim() : '')
    const mg = /^(gsk_|AIza)/.test(modelo.trim()) || pareceClave(modelo.trim()) ? '' : modelo
    const mq = /^(gsk_|AIza)/.test(modeloGroq.trim()) ? '' : modeloGroq
    setClave(a)
    setGroq(g || (/^AIza/.test(groq.trim()) ? '' : groq.trim()))
    setModelo(mg)
    setModeloGroq(mq)
    return { a, g: g || (/^AIza/.test(groq.trim()) ? '' : groq.trim()), mg, mq }
  }
  const [estadoClaves, setEstadoClaves] = useState('')
  return (
    <div className="modal vozajustes" onPointerDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="box">
        <div className="bar">
          <b>🎙 Control por voz</b>
          <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 8 }}>versión del {VERSION}</span>
          <span className="sp" />
          <button onClick={cerrar}>Cerrar</button>
        </div>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          Pega tus claves en los recuadros azules (se verán como puntos ●●●). Groq: console.groq.com → API Keys. Gemini: aistudio.google.com/apikey.</div>
        <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
          <b>1 · Clave de Groq</b> (empieza por «gsk_»)
          <div style={{ display: 'flex', gap: 6, width: '100%' }}>
            <input className="clavebox" type={ver ? 'text' : 'password'} autoComplete="off" autoCapitalize="off" spellCheck={false} value={groq} onChange={(e) => setGroq(e.target.value)} placeholder="Toca aquí y pega la clave de Groq" />
            <button onClick={() => setVer(!ver)} title="Mostrar u ocultar">{ver ? '🙈' : '👁'}</button>
          </div>
        </label>
        <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
          <b>2 · Clave de Gemini</b> (empieza por «AIza»)
          <div style={{ display: 'flex', gap: 6, width: '100%' }}>
            <input className="clavebox" type={ver ? 'text' : 'password'} autoComplete="off" autoCapitalize="off" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} placeholder="Toca aquí y pega la clave de Gemini" />
            <button onClick={() => setVer(!ver)} title="Mostrar u ocultar">{ver ? '🙈' : '👁'}</button>
          </div>
          <span style={{ fontSize: 11, opacity: 0.7 }}>Con una basta. Con las dos: Groq responde primero (es la más rápida) y Gemini lo reemplaza si Groq tarda o llega a su tope gratis por minuto. Se guardan solo en este iPad.</span>
        </label>
        <details style={{ fontSize: 12 }}>
          <summary style={{ cursor: 'pointer', opacity: 0.7 }}>Avanzado (no hace falta tocarlo)</summary>
          <label className="chk" style={{ flexDirection: 'column', gap: 4, marginTop: 6 }}>
            Modelo de Gemini
            <input type="text" value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder={MODELO_DEFECTO} style={{ width: '100%' }} />
          </label>
          <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
            Modelo de Groq
            <input type="text" value={modeloGroq} onChange={(e) => setModeloGroq(e.target.value)} placeholder="vacío = lo elige la app" style={{ width: '100%' }} />
          </label>
        </details>
        <button
          onClick={async () => {
            setEstadoClaves('Comprobando…')
            const o = ordenarCasillas()
            const [a, b] = await Promise.all([comprobarGroq(o.g || claveGroq()), comprobarGemini(o.a || claveGemini())])
            setEstadoClaves(a + '\n' + b)
          }}
        >
          Comprobar claves
        </button>
        {estadoClaves ? <div className="msg" style={{ whiteSpace: 'pre-line' }}>{estadoClaves}</div> : null}
        <div style={{ fontSize: 11, opacity: 0.7 }}>{diagnosticoAlmacen()}</div>
        <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
          Cómo te escucha
          <select value={modoOido} onChange={(e) => setModoOido(e.target.value)} style={{ width: '100%' }}>
            <option value="auto">Automático (recomendado): Whisper de Groq si hay clave</option>
            <option value="whisper">Whisper de Groq (graba tu frase y la pasa a texto)</option>
            <option value="dictado">Dictado de Safari (puede fallar en iPad)</option>
            <option value="audio">Mandar el audio a Gemini</option>
          </select>
          {!hayDictado() ? <span style={{ fontSize: 11, opacity: 0.7 }}>Este navegador no tiene dictado de Safari.</span> : null}
        </label>
        <ProbarMicro />
        <button
          className="primary"
          onClick={async () => {
            const o = ordenarCasillas()
            const [e1, e2] = await Promise.all([guardarGemini(o.a, o.mg), guardarGroq(o.g, o.mq)])
            reintentarGemini()
            try {
              localStorage.setItem(K_OIDO, modoOido)
            } catch {
              /* nada */
            }
            const leidas = `Gemini: ${claveGemini() ? 'guardada ✅' : 'vacía'} · Groq: ${claveGroq() ? 'guardada ✅' : 'vacía'}`
            setEstadoClaves(e1 || e2 ? `⚠ No pude guardar del todo: ${e1 || e2}. Mientras la página siga abierta, las claves funcionan igual.\n${leidas}` : `Guardado. ${leidas}`)
          }}
        >
          Guardar
        </button>
        <div className="msg" style={{ color: 'var(--mut)' }}>
          <b>Cómo se usa:</b> toca 🎙 una vez y habla cuando quieras; al callarte verás «lo que oí» y se hace. Las órdenes frecuentes (subir, colores, tamaño, letra, aplicar a todos, deshacer, zoom…) se hacen al instante sin IA ⚡; el resto lo resuelve la IA (Groq, y Gemini de relevo). Tócalo otra vez para apagarlo. O mantenlo pulsado mientras hablas. Cada orden se deshace entera con ↶.
        </div>
        <button onClick={verOrdenes}>📖 Ver todas las órdenes (⚡ rápidas y 🤖 con IA)</button>
        <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
          Probar una orden escrita (opcional)
          <div style={{ display: 'flex', gap: 6, width: '100%' }}>
            <input type="text" value={orden} onChange={(e) => setOrden(e.target.value)} placeholder="ej. pon todos los textos más arriba" style={{ flex: 1 }} />
            <button
              onClick={async () => {
                const o = ordenarCasillas()
                await Promise.all([guardarGemini(o.a, o.mg), guardarGroq(o.g, o.mq)])
                if (orden.trim()) probar(orden.trim())
                cerrar()
              }}
            >
              Probar
            </button>
          </div>
        </label>
        <Registro />
      </div>
    </div>
  )
}

/** Lo que fue pasando con la voz: para ver dónde falla en el iPad y mandárselo a Claude. */
function Registro() {
  const [lineas, setLineas] = useState(leerRegistro())
  const [copiado, setCopiado] = useState(false)
  useEffect(() => escucharRegistro(() => setLineas(leerRegistro())), [])
  return (
    <details className="msg">
      <summary>📋 Registro de la voz ({lineas.length})</summary>
      <div style={{ fontSize: 11, opacity: 0.7, margin: '4px 0' }}>Si algo no responde, haz captura de esto o cópialo y mándaselo a Claude. No contiene claves.</div>
      <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 220, overflow: 'auto', margin: 0 }}>{lineas.slice(-40).join('\n') || '(vacío)'}</pre>
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button
          onClick={() => {
            const t = 'Line-time ' + VERSION + ' · ' + navigator.userAgent + '\n' + leerRegistro().join('\n')
            void navigator.clipboard?.writeText(t).then(() => setCopiado(true))
          }}
        >
          {copiado ? 'Copiado ✓' : 'Copiar'}
        </button>
        <button onClick={borrarRegistro}>Borrar</button>
      </div>
    </details>
  )
}

/** Prueba del micrófono: 4 s con medidor de volumen y, si hay Groq, lo que entendió. */
function ProbarMicro() {
  const [nivel, setNivel] = useState(-1)
  const [res, setRes] = useState('')
  const probar = () => {
    const o = new Oido()
    o.automatico = false
    setRes('🎙 Habla ahora (4 segundos)…')
    let max = 0
    let iv: ReturnType<typeof setInterval> | undefined
    o.onFrase = async (a) => {
      if (max < 0.01) return setRes('⚠ No llegó sonido. Revisa: Ajustes del iPad → Safari → Micrófono → Permitir, y que no esté en silencio otra app.')
      if (!claveGroq()) return setRes('✅ El micrófono funciona (máx. ' + Math.round(max * 300) + '%). Falta la clave de Groq para pasarlo a texto.')
      setRes('✍ Pasando a texto…')
      try {
        const t = await transcribirGroq(b64aBlob(a))
        setRes(t ? '✅ Te oí: «' + t + '»' : '⚠ Llegó sonido pero no entendí palabras. Habla más cerca.')
      } catch (e) {
        setRes('⚠ ' + (e instanceof Error ? e.message : 'Groq no respondió'))
      }
    }
    o.encender()
      .then(() => {
        o.empezarForzado()
        iv = setInterval(() => {
          max = Math.max(max, o.nivel)
          setNivel(Math.min(1, o.nivel * 3))
        }, 80)
        setTimeout(() => {
          clearInterval(iv)
          setNivel(-1)
          o.terminarForzado()
          setTimeout(() => o.apagar(), 50)
        }, 4000)
      })
      .catch((e) => setRes('⚠ El iPad no dejó usar el micrófono (' + ((e as Error)?.name || 'error') + '). Ajustes del iPad → Safari → Micrófono → Permitir, y recarga.'))
  }
  return (
    <div className="msg" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button onClick={probar}>🎙 Probar micrófono</button>
      {nivel >= 0 ? (
        <div style={{ height: 10, background: 'rgba(255,255,255,.12)', borderRadius: 0, overflow: 'hidden' }}>
          <div style={{ width: nivel * 100 + '%', height: '100%', background: '#ffffff', transition: 'width 80ms' }} />
        </div>
      ) : null}
      {res ? <span style={{ fontSize: 13 }}>{res}</span> : null}
    </div>
  )
}
