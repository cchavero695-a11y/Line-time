// «📖 Órdenes de voz»: un apartado propio (no burbujas) con todo lo que la voz hace al instante (⚡),
// lo que ya aprendió (🧠) y cómo comprobar de antemano qué camino tomará una frase.
import { useMemo, useState } from 'react'
import { buscarEnMemoria, leerMemoria, olvidarReceta, olvidarTodo } from './memoria'
import { CATALOGO_RAPIDO, interpretarRapido, pasosEnPalabras, sin, type Paso } from './rapido'

type Pestaña = 'rapidas' | 'memoria' | 'ia'

/** Qué camino tomará una frase, sin hacerla. */
function queCamino(frase: string): { tipo: '⚡' | '🧠' | '🤖'; texto: string } | null {
  const f = frase.trim()
  if (!f) return null
  const r = interpretarRapido(f)
  if (r) return { tipo: '⚡', texto: 'Al instante, sin IA: ' + pasosEnPalabras(r) + '.' }
  const m = buscarEnMemoria(f)
  if (m) return { tipo: '🧠', texto: `Al instante, de lo aprendido (se parece a «${m.receta.frases[0]}»): ${pasosEnPalabras(m.pasos)}.` }
  return { tipo: '🤖', texto: 'La resolverá la IA leyendo la frase completa (tarda unos segundos). Si quiere que sea al instante, use una de las frases ⚡.' }
}

export function OrdenesVoz({ cerrar }: { cerrar: () => void }) {
  const [pest, setPest] = useState<Pestaña>('rapidas')
  const [frase, setFrase] = useState('')
  const [buscar, setBuscar] = useState('')
  const [memoria, setMemoria] = useState(leerMemoria())
  const camino = useMemo(() => queCamino(frase), [frase])
  const q = sin(buscar)
  const rapidas = CATALOGO_RAPIDO.map((g) => ({ ...g, ordenes: g.ordenes.filter((o) => !q || sin(g.grupo + ' ' + o.di + ' ' + (o.tambien || '') + ' ' + o.hace).includes(q)) })).filter((g) => g.ordenes.length)
  const aprendidas = memoria.map((r, i) => ({ r, i })).filter(({ r }) => !q || sin(r.frases.join(' ')).includes(q))
  const nRapidas = CATALOGO_RAPIDO.reduce((n, g) => n + g.ordenes.length, 0)
  const hace = (pasos: string) => {
    try {
      return pasosEnPalabras(JSON.parse(pasos) as Paso[])
    } catch {
      return ''
    }
  }

  return (
    <div className="modal vozajustes vozordenes" onPointerDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="box" style={{ width: 'min(760px, 100%)', height: '100%' }}>
        <div className="bar">
          <b>📖 Órdenes de voz</b>
          <span className="sp" />
          <button onClick={cerrar}>Cerrar</button>
        </div>
        <div className="msg" style={{ color: 'var(--mut)', fontSize: 12, lineHeight: 1.5 }}>
          <b>⚡ Rápidas</b>: frases fijas, se hacen al instante. <b>🧠 Aprendidas</b>: lo que la IA ya resolvió una vez; la próxima vez va al instante. <b>🤖 IA</b>: todo lo demás; la IA lee la frase completa y hace exactamente lo que dice (unos segundos).
        </div>

        <label className="chk" style={{ flexDirection: 'column', gap: 4 }}>
          <b style={{ color: 'var(--txt, #eee)' }}>Comprobar una frase antes de decirla</b>
          <input type="text" value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="ej. abre la biblioteca del objeto Start" style={{ width: '100%' }} />
        </label>
        {camino ? (
          <div className="msg" style={{ borderLeft: '3px solid ' + (camino.tipo === '⚡' ? '#ffd400' : camino.tipo === '🧠' ? '#c38bff' : '#2d8ceb'), paddingLeft: 10 }}>
            <b>{camino.tipo}</b> {camino.texto}
            <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>Depende de lo que tenga seleccionado ahora mismo.</div>
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className={pest === 'rapidas' ? 'primary' : ''} onClick={() => setPest('rapidas')}>
            ⚡ Rápidas ({nRapidas})
          </button>
          <button className={pest === 'memoria' ? 'primary' : ''} onClick={() => setPest('memoria')}>
            🧠 Aprendidas ({memoria.length})
          </button>
          <button className={pest === 'ia' ? 'primary' : ''} onClick={() => setPest('ia')}>
            🤖 Con IA
          </button>
          <input type="text" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar…" style={{ flex: 1, minWidth: 120 }} />
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {pest === 'rapidas' ? (
            <>
              <div style={{ fontSize: 12, opacity: 0.7 }}>Dígalas tal cual (puede cambiar el número, el color, el nombre del objeto…). Si añade más palabras, la orden pasa a la IA.</div>
              {rapidas.map((g) => (
                <div key={g.grupo}>
                  <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, margin: '2px 0 6px' }}>{g.grupo}</div>
                  {g.ordenes.map((o) => (
                    <div key={o.di} style={{ padding: '7px 0', borderTop: '1px solid var(--line)' }}>
                      <div>
                        <b>«{o.di}»</b> <span style={{ opacity: 0.75, fontSize: 12 }}>— {o.hace}</span>
                      </div>
                      {o.tambien ? <div style={{ fontSize: 12, opacity: 0.6 }}>También: {o.tambien}</div> : null}
                    </div>
                  ))}
                </div>
              ))}
              {!rapidas.length ? <div className="msg mut">Nada coincide con «{buscar}».</div> : null}
            </>
          ) : pest === 'memoria' ? (
            <>
              <div style={{ fontSize: 12, opacity: 0.7 }}>Se guardan solas cuando la IA cumple una orden. Si dice «deshaz» justo después, esa se olvida. Puede borrar las que no quiera con ✕.</div>
              {aprendidas.map(({ r, i }) => (
                <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '7px 0', borderTop: '1px solid var(--line)' }}>
                  <div style={{ flex: 1 }}>
                    <b>«{r.frases[0]}»</b>
                    {r.frases.length > 1 ? <div style={{ fontSize: 12, opacity: 0.6 }}>También: {r.frases.slice(1, 6).map((f) => '«' + f + '»').join(' · ')}</div> : null}
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      Hace: {hace(r.pasos)} · {r.usos} {r.usos === 1 ? 'uso' : 'usos'}
                    </div>
                  </div>
                  <button onClick={() => (olvidarReceta(i), setMemoria(leerMemoria()))} title="Olvidar esta orden">
                    ✕
                  </button>
                </div>
              ))}
              {!memoria.length ? <div className="msg mut">Aún no hay órdenes aprendidas.</div> : !aprendidas.length ? <div className="msg mut">Nada coincide con «{buscar}».</div> : null}
              {memoria.length ? (
                <button onClick={() => (confirm('¿Olvidar todas las órdenes aprendidas?') ? (olvidarTodo(), setMemoria([])) : null)} style={{ alignSelf: 'flex-start' }}>
                  Olvidar todas
                </button>
              ) : null}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
              <div>Todo lo que no esté en ⚡ ni en 🧠 lo resuelve la IA: puede ver la pantalla, tocar cualquier botón, escribir en las casillas y deslizar, igual que usted con el dedo. Haga sus órdenes tan explícitas como quiera; las hará paso a paso y en ese orden.</div>
              <div style={{ opacity: 0.75 }}>Ejemplos:</div>
              {[
                'Selecciona el objeto Start y ponle la animación Rebote',
                'Ponle la animación Deslizar a todos los objetos del frame',
                'Abre la biblioteca del objeto seleccionado y desliza despacio para ver las demás',
                'Que la animación de este texto vaya más lenta',
                'Del segundo 10 al 20, los subtítulos en mayúsculas',
                'Divide los subtítulos en máximo 10 letras y mínimo 6',
                'Separa los objetos de este frame: las tarjetas y el botón',
              ].map((e) => (
                <div key={e} style={{ borderTop: '1px solid var(--line)', paddingTop: 6 }}>
                  «{e}»
                </div>
              ))}
              <div style={{ opacity: 0.7, fontSize: 12 }}>Tarda de 2 a 10 segundos según los pasos. La próxima vez que diga lo mismo, irá al instante (🧠).</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
