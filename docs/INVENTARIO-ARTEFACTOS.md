# Inventario de los artefactos (la referencia de Line-time)

Line-time es la **versión mejorada de dos artefactos de Claude** del usuario. Regla: **no perder ningún ajuste**.
Los artefactos completos están copiados tal cual en `referencia/`:

| Archivo | Artefacto | Enlace |
|---|---|---|
| `referencia/artefacto-linea-de-tiempo.html` (3587 líneas) | Línea de tiempo · Edición de video | https://claude.ai/artifact/9gCd59yKm6Us2z2jU5YK2b |
| `referencia/artefacto-creador-de-frames.html` (1757 líneas) | Previz 3D · Frames de motion graphics | https://claude.ai/artifact/Q4cvGQLafZxkH1vRoS7xmN |

## Decisiones de arquitectura

- **Motor copiado, no reescrito**: `src/engine/motor.js` = líneas 220–1020 del artefacto de línea de tiempo, tal cual
  (curvas, animaciones de texto y objetos, zoom, transiciones, efectos, alineación de subtítulos a la voz).
  Así la web se ve igual que el artefacto y que el proyecto Remotion exportado.
- **Mismo modelo de datos que el artefacto** (`P`: `{v,w,h,fps,dur,lanes,video,lib,clips}`, clips con `lane`, `ts`, `te` y
  los mismos nombres de campos). Permite importar proyectos del artefacto (localStorage `tline_v1`).
- **Línea de tiempo propia** (como la del artefacto): carriles que apilan clips que se solapan, rayas de entrada/salida,
  marcas de las piezas del frame dentro del clip. La librería `@xzdarcy/react-timeline-editor` no hace eso.
- **Un solo panel lateral** que navega por pantallas (`NAV`), igual que el artefacto: Configuración › subpantallas.
- **Creador de frames** = pestaña aparte en la misma app. Su IA (`claude.use('sample')`) no existe en GitHub Pages:
  se usará Gemini con la clave guardada solo en el navegador del usuario.

## Artefacto «Línea de tiempo» — todo lo que tiene

### Barra superior
Deshacer / Rehacer (80 pasos, también con Z y Shift+Z, Ctrl+Z) · Reproducir (espacio) · tiempo `0:00.0 / 0:30.0` ·
Duración (1–3600 s) · FPS (24/25/30/50/60) · Formato (16:9, 9:16, 1:1, 4:5) · Zoom − ＋ de la línea · Exportar a Remotion.
Teclas: Supr/Borrar elimina el clip, X vuelve a Configuración.

### Panel lateral
1. **Tabla de carriles** (CARRIL · TIME): cada carril se despliega, muestra sus clips con número, tiempo y nombre,
   botón para añadir, apagar/encender carril.
2. **Vista previa** (cuando hay un clip abierto se pega arriba).
3. **Pantallas de configuración** con barra «‹ Atrás · título · ⧉ duplicar · 🗑 borrar»:
   - `cfg` Configuración (según carril, abajo).
   - `font` Texto y letra: texto, grueso, tamaño, espaciado, X, Y, escala, opacidad.
   - `txtref` 📷 Estilo desde una imagen (IA lee una foto y copia el estilo del texto).
   - `lines` Líneas / Estilo: cada línea con su posición, tamaño, grosor y color; estilo completo
     (relleno sólido/degradado con 2.º color y ángulo, textura grano/brillo, contorno grosor y color, sombra X/Y/desenfoque/
     color/opacidad, caja de fondo con color/opacidad/relleno/radio, cursiva, mayúsculas) — claves `TXSK`/`TXD`.
   - `place` Tamaño y posición del frame: ancho, X, Y, escala, opacidad.
   - `anim` Animación: estilo de la biblioteca, entrada (ninguna, aparecer, sube, baja, izquierda, derecha, pop, zoom) y
     su duración, salida y su duración, distancia.
   - `zbox` Zoom: escala inicial y final (×1–×4), horizontal y vertical (−50…50 %), almohadilla para arrastrar el punto,
     al terminar (se mantiene / vuelve al normal). Modo Zoom o Corte (plano).
   - `curve` Curvas: 14 (out, in, inout, linear, spring, c1–c6, s1, s2, personalizada con 2 puntos).
   - `lib` Biblioteca: elegir, previsualizar animado, editar (nombre, nota, editor de la animación), borrar, añadir.
     Sonidos y música: subir archivos, escuchar, borrar.
   - `multi` Configurar varios subtítulos: marcar todos/ninguno, estilo común, animación común, copiar estilo.
   - `split` Dividir subtítulos: manual (cortar en una palabra, unir con anterior/siguiente) o por letras (máx/mín).
   - `pcs` / `pc` Piezas del frame: separar objetos de la imagen (recorte, trazar líneas, borrar), cada pieza con su
     animación de la biblioteca, retraso y duración (se arrastran en la línea).
   - Efectos (`efxScreen`): elegir efecto con miniatura, varias capas, intensidad, entrada/salida suaves; desenfoque,
     viñeta (tamaño), color (brillo, contraste, saturación, tono, temperatura), B/N, sepia, grano, desenfoque con máscara
     (forma, centro, tamaño, borde, invertir, ángulo), degradado de luz (lineal/radial, colores, ángulo, mezcla), barras de cine.
   - Transición: estilo de la biblioteca o básico (fundido a color, flash, aparece desde color, se va a color, cortina con dirección).
   - SFX / Música: sonido de la biblioteca, volumen; música con entrada/salida suave (fi/fo) y desde (`from`).

### Por carril (valores por defecto `mk`)
- TEXTO: Helvetica Neue 700, tamaño 5 % del alto, blanco, ls −1, lh 1.1, y = 30 % del alto, 2 s.
- FRAME: PNG `a`, ancho = ancho del video, 2 s, piezas `pcs`.
- ZOOM: z0 1 → z1 1.3, fx/fy 0, curva out, se mantiene, 1.2 s. `zt:'cut'` = corte.
- TRANSICIÓN: dip negro, 0.6 s, `style` = transición de biblioteca.
- EFECTOS: capas `ly`, fi/fo, 2 s.
- VIDEO: un video de fondo (nombre, tamaño), silenciar, quitar.
- SFX: vol 1, 1 s. MÚSICA: vol 0.6, fi 1, fo 1, 10 s.

### Bibliotecas incluidas
- 11 animaciones de texto `TXFX_PRESETS`, 9 de objetos `OBFX_PRESETS`, 5 transiciones `TRFX_PRESETS`
  (anillo de puntos, anillo de píxeles, luz rosa, destello rojo con glitch, destello blanco).
- 16 tipografías de Google Fonts (`FONTS`).

### Ventanas
- 📝 Generar subtítulos: archivo .srt/.vtt/.txt o texto pegado, borrar los que hay, acomodarlos a la voz (escucha el audio).
- ⬇ Exportar para Remotion: proyecto .zip, documento .md con todo el código, ESTILO.md, copiar.

### Guardado
localStorage `tline_v1` (proyecto), `tline_png` + IndexedDB (imágenes y audios).

## Artefacto «Creador de frames» (Previz 3D) — todo lo que tiene
- Barra: deshacer/rehacer, formato, ⬇ PNG.
- Izquierda: Añadir (Forma, Emoji, Fondo, Texto, subir PNG), Referencias (hasta 5 imágenes numeradas + pedido en texto →
  «✨ Sacar estos elementos» con IA), Vaciar cuadro, Ver código (HTML/CSS y JSON guardar/importar), lista de Capas
  (mantener presionado = selección múltiple, grupos plegables).
- Centro: escena 3D (perspectiva 1400) con capas x/y/z, giro, inclinación, escala; arrastrar y asa de tamaño.
- Derecha: Escala, Posición XYZ, Girar, Inclinar X/Y; Texto (texto, fuente, grueso, espaciado, líneas, color, cursiva);
  Emoji (20 rápidos); Forma (color, degradado, color 2); Grupo (desagrupar, lista de elementos); PNG (cambiar imagen);
  Efectos añadibles: desenfoque, brillo, sombra, contorno, mezcla.
- Órdenes por voz/texto (modo inteligente/directo/preguntar), exportar PNG con WebGL, guardado `previz3d_v2`.

## Plan de trabajo (se marca al terminar)
- [x] Fase 1: esqueleto (panel, reproductor, 8 carriles, propiedades básicas) — publicado.
- [x] Motor del artefacto copiado a `src/engine/motor.js`.
- [x] Modelo y store con el formato del artefacto + deshacer/rehacer + guardado.
- [x] Composición Remotion que pinta igual que `renderAt` (texto, frame, zoom, efectos, transiciones, video, audio).
- [x] Línea de tiempo propia como la del artefacto.
- [x] Panel: tabla de carriles + todas las pantallas (`cfg`, `font`, `lines`, `place`, `anim`, `zbox`, `curve`, `lib`, `multi`, `split`, `pcs`, `pc`, efectos).
- [x] Subtítulos (archivo, texto, alineación a la voz).
- [x] Exportar a Remotion (.zip, .md, ESTILO.md).
- [x] Piezas de un frame dibujadas en la vista previa (`pcStates`, `frmFill`, `pcExtras`) y en la exportación.
- [x] Funciones con IA vía Gemini (`src/features/ia/`): separar piezas, estilo desde una imagen (`trRun`), analizar una referencia de efecto (`analyzeRefs`, imagen o 4 cuadros de un video). Mismos textos para la IA que el artefacto.
- [ ] Creador de frames completo (pestaña).
- [ ] Pruebas de todo.


## Control por voz (pedido del usuario)
- Sin límites de órdenes: la IA ve TODO el proyecto y puede cambiar cualquier campo de cualquier pieza, crear/borrar/duplicar,
  ajustar el proyecto y pulsar cualquier botón visible (`src/features/voz/acciones.ts`). Lo nuevo que se agregue a la app queda disponible solo.
- No contesta con voz: solo obedece y muestra una frase corta. Si no existe función: aviso corto («no_se_puede»). Archivos los sube el usuario.
- Se ve "como si lo tocaran": abre la sección, ilumina la fila y las barras se deslizan (animación de 450 ms).
- Cada orden = un solo paso de deshacer (`pausarHistorial`).
- Oído (`oido.ts`): toque = manos libres con detección de voz local (solo se manda lo hablado); mantener pulsado = hablar mientras se pulsa.
- Gemini (`gemini.ts`): clave solo en el navegador; modelo `gemini-flash-latest`, reserva automática si hay límite o saturación;
  una sola petición por orden cuando se puede.
- [x] Panel: desliza hasta abajo, barras para el dedo, barras de posición X/Y.
- [x] Voz: órdenes, copiar a todos, crear, avisos. Probado con audio real.
- [x] Separar piezas de un frame por voz (abrir pcs · escribir «Qué separar» · tocar «✂ Separar con IA»).

### Voz: velocidad y precisión (dic 2026)
- [x] Modelo rápido por defecto (flash-lite, sin «pensar») → ~1,1 s por orden de texto. Si falla, sube solo a uno más preciso.
- [x] Conexión precalentada al encender el micrófono; fin de frase tras 0,6 s de silencio; animaciones visuales más cortas.
- [x] Herramienta nueva `ajustar_animacion_biblioteca` (duración, curva, entre letras, nombre, restaurar). Ya no se confunde con la entrada/salida base.
- [x] Campos validados por carril: si la IA pide un campo que no existe, se le corrige sola.
- [x] Estado compacto para la IA (estilo común por carril + lo propio de cada pieza): 60 subtítulos pasan de 23 000 a 8 700 caracteres.
- [x] Carrera de modelos: si Google tarda más de 1,5 s se lanza otro modelo; saturado/sin cupo → el siguiente al instante.
- [x] La IA escribe «Oí: …» y la burbuja muestra lo que entendió y el tiempo que tardó.
- [x] Antes de decir «no se puede», se le pide revisar otra vez. Instrucciones con ejemplos de frases reales.
- [x] Oído nuevo: dictado del iPad (Web Speech / Siri), gratis y sin clave; el texto aparece mientras hablas y sale como TEXTO a los 0,55 s de silencio. Se puede volver al audio en ⚙.
- [x] Órdenes frecuentes al instante sin IA (⚡): mover, colores, tamaño, letra, negrita, mayúsculas, borde, sombra, fondo, transparencia, centrar, aplicar a todos, n-ésimo subtítulo, zoom en el segundo X, deshacer/rehacer, play/pausa, ir al segundo, borrar/duplicar.
- [x] Tras cambiar «todos», se mantiene la pieza que estaba seleccionada.
- [x] Memoria de órdenes 🧠: lo que resuelve la IA se guarda «en general» (pieza seleccionada, factores relativos, números como huecos) y se reconoce dicho con otras palabras; cada forma nueva se añade a la receta. «Deshaz» justo después la olvida. Lista y borrado en ⚙.
- [x] Groq opcional (clave en ⚙, modelo elegido solo): compite con Gemini en la primera respuesta; gana el primero que actúe. (Probado con respuestas simuladas; falta probar con una clave real.)

### Voz: revisión a fondo (12 dic 2026)
- [x] Escucha nueva: la app graba la frase y Whisper (Groq) la pasa a texto; el micrófono se enciende en el mismo toque (regla del iPad). «Probar micrófono» en ⚙.
- [x] Gemini gratis y rápido: primero los «lite» (gemini-3.5-flash-lite, ~0,7 s, ~500 usos/día cada uno); el «flash» normal tardaba 5-13 s.
- [x] Mensaje a la IA solo con lo que la orden necesita (pieza seleccionada + resumen de carriles; listas, biblioteca y botones solo si hacen falta; campos explicados solo de los carriles implicados). Herramienta `ver_estado` si le falta algo. ~35-40 % menos.
- [x] Una orden nueva cancela la anterior (caduca). Tiempos máximos en todo: la voz no se queda colgada.
- [x] Botón ⌨: escribir o dictar con el teclado del iPad (plan B sin micrófono web).
- [x] 📋 Registro de la voz en ⚙ (micrófono, Whisper, IA, errores) para diagnosticar fallos en el iPad.
- [x] Groq descansa al llegar a su tope gratis por minuto y Gemini responde por él.
- [x] Ir a apartados por voz: herramienta `ir_a_seccion` (tabla de carriles, cada carril, atrás, biblioteca, Editor / Creador de frames) y mapa de la app en las instrucciones. Frases típicas («llévame al apartado de texto», «abre las transiciones», «vuelve atrás») al instante sin IA.
- [x] El botón de voz está en las dos pestañas (antes desaparecía en el Creador de frames).
- [x] Si la IA hizo algo y luego no dice nada, la burbuja cuenta lo hecho (antes decía «No supe qué hacer»). Pantallas de pieza inválidas se le corrigen.
- [x] La IA usa la app como el usuario: `abrir` (cualquier pantalla sin seleccionar antes; elige sola la pieza), `ver_pantalla` (casillas con valor y opciones, botones, listas), `tocar` y `escribir_campo`. Ya no depende de acciones cerradas.
- [x] Base de conocimiento `src/features/voz/mapa-app.json` (+ `mapa.ts`): qué hay en cada parte, cómo llegar y cómo se hace cada cosa. A la IA solo le llega la parte que tiene que ver con la orden.
- [x] Burbuja exacta: cada paso numerado (qué cambió, valores antes → después, piezas antes → después, mensaje de la app), ❌ lo que falló, ⚠ lo que no hizo y por qué, y el modelo que respondió.
- [x] Probado con Gemini real: dividir por letras (máx 10, mín 6), unir subtítulos, abrir configurar varios / curva / biblioteca.
- [x] Separar objetos de un frame (13 dic 2026): `src/features/frames/piezas.js` (copia de `pcsBuild`, recortes, trazado de líneas,
  borrado del fondo, `pcStates`) + `separar.ts` (Gemini mira el frame en vez de Claude; coordenadas nativas de Gemini 0-1000,
  ~2 s con gemini-3.5-flash-lite). Cargar piezas desde archivo, quitar una o todas, frame completo / solo piezas.
  Mejoras sobre el artefacto: el color del trazo se mide en la imagen; el trazado sigue también flechas gruesas; se borra la punta.

## La línea de tiempo es un PLANO (13 dic 2026)
Decisión del usuario: frames, recortes, zooms y transiciones son GUÍAS. Sirven para armar una orden completa y exacta
para que una IA haga el video profesional desde cero (no se usan los recortes como material final).
- [x] «⬇ Exportar» → «🎬 Encargo para el video final»: `src/features/exportar/prompt.js` arma PROMPT.md (cronología,
  cada elemento con tiempos en s y cuadros, curvas como cubic-bezier, entradas/salidas explicadas, posiciones en px y %,
  piezas de los frames con tamaño, color, descripción y puntos de cada línea, animaciones de la biblioteca con sus
  parámetros) + `referencias/` (frames y recortes solo para ver cómo es cada cosa).
- [x] Al separar objetos, Gemini describe cada pieza (textos, colores, estilo) → campo «Cómo es» (editable en la pieza).
- [x] El proyecto Remotion de antes queda como «Borrador».

## Guía de edición del video final (13 dic 2026)
- «⬇ Exportar» → «🎬 Guía de edición del video final»: un .zip con `GUIA-DE-EDICION.md`, `referencias/` (una imagen por gráfico, solo para comparar) y `audio/` (voz, música y sonidos).
- El documento no nombra herramientas de la app: solo valores (qué se ve, dónde en px, cuándo en segundos y cuadros, cómo se mueve con su curva exacta para `easing`).
- Se adapta al material: **video** (editar ese video), **voz en off** (motion graphics sincronizados con la voz; un audio de MÚSICA se marca como voz con la casilla «Es voz en off») o **motion graphics puros**.
- Cada gráfico trae (A) TODO lo que se ve, de atrás hacia adelante, con caja, forma, relleno, borde, esquinas, sombra, textos e íconos (Gemini lo describe una vez y queda guardado en el clip como `escena`; se vuelve a pedir si cambia la imagen o los objetos) y (B) lo que se anima, unido a su elemento de A.
- Capas explícitas: orden global (fondo/video → efectos → gráficos → textos → transiciones; la cámara agranda video, gráficos y textos) y, por elemento, encima de qué y debajo de qué queda.
- Reglas de Remotion incluidas (interpolate + easing, Sequence con fps, @remotion/media, google-fonts, sin transiciones CSS, salidas como entrada al revés) y una lista final de control.
- Separar objetos: por defecto el frame va entero (solo se animan los objetos); la voz ya no toca «Solo las piezas» si no se le pide.

## Encuadre y calidad de los frames (13 dic 2026)
- Un frame nunca queda más chico que «entero dentro del cuadro» (tocando los bordes, como Alight Motion), sea de la misma proporción del formato o de otra. Si se pide más chico, vuelve a ese mínimo con escala 1. Se puede agrandar.
- Al moverlo, no deja más hueco que el necesario: si es más chico que el cuadro en un lado, no sale del cuadro; si es más grande, no deja bordes vacíos. Vale para controles, voz y cambio de formato (`src/model/encuadre.ts`, aplicado en el store).
- Al subir, el frame entra entero en el cuadro. Si la imagen llegó con pocos píxeles y se agranda más de ×1.15, avisa y explica cómo subirla en tamaño real. «Tamaño y posición» muestra sus píxeles reales y cuánto se agranda.
- El frame se dibuja a su tamaño final (ancho × escala) en vez de chico y agrandado con transform (Safari lo veía borroso).
- El zoom ya no bajaba de ×1 y el video siempre llena el cuadro.

## Voz: objetos separados, deslizar y «📖 Órdenes de voz» (14 dic 2026)

- `abrir` ya no vuelve al principio: si la pieza seleccionada es la misma, sigue desde la pantalla abierta.
- Objetos separados por nombre: `abrir {destino:'pc'|'lib', objeto}`; con un objeto abierto, «abre la biblioteca» abre la de ese objeto.
- Herramienta `animar_objetos` (uno, varios o todos los objetos) y `deslizar` (poco / pantalla / final, o lento con pausas; se para al tocar la pantalla o al decir «para»).
- La IA recibe `objeto_abierto` y `objetos_del_frame`; regla «haz exactamente lo que dice la orden».
- ⚡ nuevas: deslizar, «selecciona el objeto X», «abre la biblioteca del objeto X / en el objeto seleccionado».
- Botón 📖 junto a la voz: catálogo ⚡ (`CATALOGO_RAPIDO` en `rapido.ts`), órdenes aprendidas 🧠 con lo que hace cada una, y «Comprobar una frase» (dice si irá por ⚡, 🧠 o 🤖 sin ejecutarla).

## Carril B-ROLL (14 dic 2026)

- Carril `brl` («B-ROLL», 🎞) entre EFECTOS y VIDEO: imágenes y videos ENCIMA del video principal (con su mismo zoom y color). Sin separar ni animar.
- Subir: «🎞 Subir imagen o video (uno o varios)» (`leerBroll` en `store/archivos.ts`; videos con id propio). Llegan ENTEROS dentro del cuadro (escala 1, sin recortar los costados); las imágenes duran 3 s y los videos lo que mida el fragmento elegido, uno detrás de otro.
- Ajustes, todos con barras (`Broll` en `Pantallas.tsx`): Escala (1 = entero dentro del cuadro, es el mínimo), X, Y (límites según la escala, sin bordes vacíos de más), Volumen (solo video). Botones «Entera en el cuadro» y «Llenar el cuadro».
- Regla en `model/encuadre.ts` (`medidasBroll`, `limitesBroll`, `encuadrarBroll`), aplicada en cada cambio igual que los frames.
- Vista previa: `Broll` en `ProjectComposition.tsx` (video en `<Sequence premountFor>`). Exportación Remotion: `public/broll-N.ext` y componente `Broll`. Guía de edición: carpeta `broll/`, capa 1 «video + B-rolls», sección «B-rolls» con px exactos.
- Voz: carril `brl` (campos s, x, y, vol, from), receta en el mapa, ⚡ «abre los b-rolls» y mover/agrandar.

## B-ROLL: recortador, recorte en la línea de tiempo y huella (15 dic 2026)

- Recortador antes de agregar un video (`features/broll/Recortador.tsx`, `recortar(id, ini?, editar?)`): vista previa, barras «Inicio (s)» / «Fin (s)», «Inicio = aquí», «Fin = aquí», «▶ Ver el fragmento», «＋ Otro fragmento» (varios trozos del mismo video, cada uno es un clip) y «Agregar…». Cancelar no agrega nada y borra el archivo.
- En la configuración del B-roll: «✂ Recortar el video» (modo editar, «Guardar el recorte») y dice qué parte del archivo se usa. «Cambiar imagen o video» con un video abre el recortador.
- En la línea de tiempo los bordes de un B-roll de video recortan como cualquier pieza: el izquierdo mueve también `from`; ninguno pasa del largo real del archivo.
- Huella de cada archivo (`huella` en `store/archivos.ts`): 16 primeras cifras hex del SHA-256 de (primer MiB + último MiB + peso en bytes como texto). Se guarda con el peso (`hu`, `bytes`).
- Guía de edición: ficha por B-roll (nombre, px, duración, peso, huella, fragmento usado, cuándo entra, `trimBefore`/`trimAfter`), cómo reconocer los archivos que el usuario pase aparte, `broll/LISTA-DE-BROLLS.json`, un solo archivo por video aunque se usen varios fragmentos. Botón «⬇ Guía sin los B-rolls (.zip liviano)». El proyecto Remotion guarda `huella` y `bytes` en `data.ts`.

## Micrófono que no se encendía + ⚡ borrar un carril (15 dic 2026)

- Causa: el encendido (`Oido.encender` en `features/voz/oido.ts`) esperaba sin tope a Safari (permiso del micrófono y arranque del sonido). Si una de esas esperas no terminaba, el botón quedaba sin la onda azul y, como la app creía tenerlo encendido (`if (this.ctx) return`), los toques siguientes no hacían nada hasta recargar. Además nadie revisaba si el iPad u otra pestaña le quitaban el micrófono después.
- Ahora: el encendido en curso se comparte (no se traba); a los 3 s sin respuesta se pide de nuevo y avisa; a los 10 s se reinicia todo y avisa para tocar 🎙 otra vez. No se espera al arranque del sonido: se despierta en cada toque o clic (también al soltar el botón).
- Vigía cada segundo mientras escucha: pista cortada, pista silenciada, ceros exactos o sin sonido → reconecta solo (hasta 3 intentos, luego avisa y apaga). Todo queda en el registro de la voz.
- El aviso «no me llega sonido» a los 5 s ya no sale en pantalla (daba falsos avisos en cuartos silenciosos): solo queda en el registro.
- ⚡ «borra los subtítulos», «elimina todos los textos de la línea de tiempo», «vacía el carril de zoom»… borra TODAS las piezas de ese carril. Si la frase dice cuáles (números, «el primero», «que dice…», «del segundo…») va a la IA. Mensaje con «deshaz» para recuperarlas; si el carril está vacío lo dice sin llamar a la IA.

## Sin órdenes aprendidas · Groq primero (22 dic 2026)

- Se quitó la memoria de órdenes 🧠 (`memoria.ts`): se guardaban solas, sin criterio, y repetían errores sin preguntarle a la IA. Al cargar se borra lo guardado (`linetime_memoria`). Quedan solo ⚡ rápidas y 🤖 IA. «📖 Órdenes de voz» ya no tiene la pestaña 🧠.
- IA: Groq va primero (más rápida). Gemini entra de relevo si Groq no contesta en 1,2 s, falla o llegó a su tope gratis por minuto. Una orden que llega como audio (sin Whisper) va directo a Gemini.
