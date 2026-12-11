// Botón 🎙: toca una vez para que escuche (manos libres) o mantenlo pulsado para hablar.
import { useEffect, useRef, useState } from 'react'
import { calentar, claveGemini, comprobarGemini, guardarGemini, modeloGemini, MODELO_DEFECTO } from './gemini'
import { calentarGroq, claveGroq, comprobarGroq, guardarGroq, modeloGroqGuardado } from './groq'
import { leerMemoria, olvidarReceta, olvidarTodo } from './memoria'
import { ordenar, reintentarGemini } from './orden'
import { cargarClaves, diagnosticoAlmacen, repararClaves } from './claves'
import { K_GEMINI } from './gemini'
import { K_GROQ } from './groq'
import { Oido, type EstadoOido } from './oido'
import { Dictado, hayDictado } from './dictado'

declare const __VERSION__: number
const VERSION = new Date(__VERSION__).toLocaleString('es', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const K_OIDO = 'linetime_oido'
const leerOido = () => {
  try {
    return localStorage.getItem(K_OIDO) || 'dictado'
  } catch {
    return 'dictado'
  }
}
/** dictado = el del iPad (rápido, gratis, manda texto) · audio = se manda la grabación a Gemini */
const usaDictado = () => hayDictado() && leerOido() !== 'audio'
const audio = new Oido()
const dictado = new Dictado()
let oido: Oido | Dictado = usaDictado() ? dictado : audio

export function BotonVoz() {
  const [est, setEst] = useState<EstadoOido>('apagado')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(0)
  const [ajustes, setAjustes] = useState(false)
  const cola = useRef<{ audio?: string; texto?: string }[]>([])
  const trabajando = useRef(false)
  const pulsado = useRef<{ t: number; largo: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null)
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
    setOcupado((n) => n + 1)
    decir('Pensando…', 0)
    try {
      const r = await ordenar(o, (paso) => decir('⚙ ' + paso + '…', 0))
      decir(r, 8000)
    } catch (e) {
      decir(e instanceof Error ? e.message : 'No pude hacer la orden.', 7000)
    } finally {
      trabajando.current = false
      setOcupado((n) => n - 1)
      void siguiente()
    }
  }
  const encolar = (o: { audio?: string; texto?: string }) => {
    cola.current.push(o)
    void siguiente()
  }

  useEffect(() => {
    void cargarClaves([K_GEMINI, K_GROQ]).then(() => repararClaves(K_GEMINI, K_GROQ))
    audio.onEstado = setEst
    audio.onFrase = (a) => encolar({ audio: a })
    dictado.onEstado = setEst
    dictado.onTexto = (t, final) => {
      if (!final) return decir('🎙 ' + t + '…', 0)
      if (!t) return decir('No me dejaron usar el micrófono. Revisa el permiso en Safari.', 7000)
      encolar({ texto: t })
    }
    return () => oido.apagar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // el micrófono funciona SIEMPRE: las órdenes ⚡ y 🧠 no necesitan clave; si una orden necesita IA y falta clave, se avisa
  const asegurarClave = () => true
  const encender = async (automatico: boolean) => {
    oido = usaDictado() ? dictado : audio
    oido.automatico = automatico
    try {
      calentar()
      calentarGroq()
      await oido.encender()
      return true
    } catch {
      decir('No me dejaron usar el micrófono. Revisa el permiso en Safari.', 7000)
      return false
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
            const p = { t: Date.now(), largo: false } as NonNullable<typeof pulsado.current>
            pulsado.current = p
            p.timer = setTimeout(async () => {
              p.largo = true
              const yaEstaba = est !== 'apagado'
              if (!yaEstaba && !(await encender(false))) return
              ;(p as { solo?: boolean } & typeof p).solo = !yaEstaba
              oido.empezarForzado()
            }, 380)
          }}
          onPointerUp={() => {
            const p = pulsado.current as ({ solo?: boolean } & NonNullable<typeof pulsado.current>) | null
            pulsado.current = null
            if (!p) return
            clearTimeout(p.timer)
            if (p.largo) {
              oido.terminarForzado()
              if (p.solo) setTimeout(() => oido.apagar(), 50)
              return
            }
            // toque corto: encender / apagar la escucha manos libres
            if (est === 'apagado') void encender(true).then((ok) => ok && decir('Te escucho. Da tu orden cuando quieras.'))
            else {
              oido.apagar()
              decir('Escucha apagada.', 2000)
            }
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <rect x="5.2" y="1.5" width="5.6" height="9" rx="2.8" fill="currentColor" />
            <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </svg>
          <span className="lbl">{est === 'hablando' ? 'Oyendo' : est === 'esperando' ? 'Escuchando' : 'Voz'}</span>
        </button>
        <button className="vozcfg" title="Ajustes de la voz (clave de Gemini)" onClick={() => setAjustes(true)}>
          ⚙
        </button>
        {msg ? <span className="vozmsg">{msg}</span> : null}
      </div>
      {ajustes ? <AjustesVoz cerrar={() => setAjustes(false)} probar={(t) => encolar({ texto: t })} /> : null}
    </>
  )
}

function AjustesVoz({ cerrar, probar }: { cerrar: () => void; probar: (t: string) => void }) {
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
  const [memoria, setMemoria] = useState(leerMemoria())
  const [estadoClaves, setEstadoClaves] = useState('')
  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && cerrar()}>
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
          <span style={{ fontSize: 11, opacity: 0.7 }}>Con una basta; con las dos, compiten y gana la más rápida. Se guardan solo en este iPad.</span>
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
            <option value="dictado">Dictado del iPad (más rápido, recomendado)</option>
            <option value="audio">Mandar el audio a Gemini</option>
          </select>
          {!hayDictado() ? <span style={{ fontSize: 11, opacity: 0.7 }}>Este navegador no tiene dictado: se usará el audio.</span> : null}
        </label>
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
          <b>Cómo se usa:</b> toca 🎙 una vez y habla cuando quieras: verás lo que va entendiendo. Las órdenes frecuentes (subir, colores, tamaño, letra, aplicar a todos, deshacer, zoom…) se hacen al instante sin IA ⚡; el resto lo resuelve Gemini. Tócalo otra vez para apagarlo. O mantenlo pulsado mientras hablas. Cada orden se deshace entera con ↶.
        </div>
        <div className="msg" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <b>🧠 Órdenes aprendidas ({memoria.length})</b>
          <span style={{ fontSize: 11, opacity: 0.7 }}>Lo que la IA resuelve se guarda y la próxima vez se hace al instante, aunque lo digas con otras palabras. Si dices «deshaz» justo después, se olvida.</span>
          {memoria.slice(0, 40).map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
              <span style={{ flex: 1 }}>
                «{r.frases[0]}»{r.frases.length > 1 ? ` (+${r.frases.length - 1} formas)` : ''} · {r.usos} usos
              </span>
              <button onClick={() => (olvidarReceta(i), setMemoria(leerMemoria()))}>✕</button>
            </div>
          ))}
          {memoria.length ? <button onClick={() => (olvidarTodo(), setMemoria([]))}>Olvidar todas</button> : null}
        </div>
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
      </div>
    </div>
  )
}
