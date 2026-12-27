// Guía de edición del video final. Convierte lo armado (tiempos, curvas, movimientos, posiciones, diseño de cada
// gráfico y sus capas) en instrucciones exactas para hacer el video en Remotion. El documento NO nombra las
// herramientas con que se armó: solo dice qué se ve, dónde, cuándo y cómo se mueve.
import {LANES,EFXN,SYS_FONTS} from '../../engine/motor.js';
import {ASSET} from '../../store/archivos';
import {trDesc,txStyleMd,makeZip} from './exportar.js';

/* ---------- números ---------- */
const f2=x=>String(Math.round((+x||0)*100)/100);
const px=x=>Math.round(+x||0);
const r1=x=>Math.round((+x||0)*10)/10;
const cita=s=>String(s==null?'':s).replace(/\n/g,' / ');
const sg=v=>(v>0?'+':v<0?'−':'')+Math.abs(v);

/* ---------- curvas: nombre → [en palabras, código exacto para `easing`] ---------- */
const CURVAS={
  out:['frena al final','(p) => 1 - Math.pow(1 - p, 3)'],
  in:['acelera al inicio','(p) => p * p * p'],
  inout:['suave al inicio y al final','(p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)'],
  linear:['constante','(p) => p'],
  spring:['con rebote','(p) => (p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(11 * p))'],
  spr:['rebote suave','(p) => (p >= 1 ? 1 : resorte(p * 0.9, 0.3, 15))'],
  s1:['resorte suave','(p) => (p >= 1 ? 1 : resorte(p, 0.59, 8.46))'],
  s2:['resorte con rebote','(p) => (p >= 1 ? 1 : resorte(p, 0.456, 8.61))'],
  expo:['frenado largo','(p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p))'],
  quint:['frenado fuerte','(p) => 1 - Math.pow(1 - p, 5)'],
  c1:['suave en S','Easing.bezier(0.56, 0.13, 0.28, 0.84)'],
  c2:['arranque rápido y llegada muy suave','Easing.bezier(0.33, 0.1, 0.09, 1)'],
  c3:['en S marcada','Easing.bezier(0.64, 0, 0.53, 1)'],
  c4:['salida explosiva y frenado largo','Easing.bezier(0, 0.4, 0.17, 1)'],
  c5:['arranque lento y final brusco','Easing.bezier(0.56, 0, 1, 0.31)'],
  c6:['arranque suave y frenado largo','Easing.bezier(0.33, 0, 0.13, 1)'],
};
const curva=(ez,bz)=>{
  if(ez==='bez'&&Array.isArray(bz))return `personalizada — \`Easing.bezier(${bz.join(', ')})\``;
  const c=CURVAS[ez||'out']||CURVAS.out;return `${c[0]} — \`${c[1]}\``;
};

/* ---------- entrada / salida simples, con valores exactos ---------- */
function simple(tipo,ds,e){
  const d=ds==null?80:ds;
  const T={
    fade:'opacidad '+(e?'0 → 1':'1 → 0'),
    up:e?`sube: \`translate\` y +${d} px → 0 y opacidad 0 → 1`:`sigue subiendo: \`translate\` y 0 → −${d} px y opacidad 1 → 0`,
    down:e?`baja: \`translate\` y −${d} px → 0 y opacidad 0 → 1`:`sigue bajando: \`translate\` y 0 → +${d} px y opacidad 1 → 0`,
    left:e?`va hacia la izquierda: \`translate\` x +${d} px → 0 y opacidad 0 → 1`:`sigue a la izquierda: \`translate\` x 0 → −${d} px y opacidad 1 → 0`,
    right:e?`va hacia la derecha: \`translate\` x −${d} px → 0 y opacidad 0 → 1`:`sigue a la derecha: \`translate\` x 0 → +${d} px y opacidad 1 → 0`,
    pop:e?'crece: `scale` 0.6 → 1 y opacidad 0 → 1 (la opacidad llega a 1 a los 2/3 del tiempo)':'se encoge: `scale` 1 → 0.6 y opacidad 1 → 0',
    zoom:e?'se acerca: `scale` 1.4 → 1 y opacidad 0 → 1':'se aleja: `scale` 1 → 1.4 y opacidad 1 → 0',
    type:e?'se escribe letra por letra (las letras visibles aumentan en línea recta con el tiempo, sin curva)':'se borra letra por letra, de la última a la primera (en línea recta)',
    words:e?'aparece palabra por palabra (las palabras visibles aumentan en línea recta con el tiempo)':'se borra palabra por palabra, de la última a la primera',
  };
  return T[tipo]||tipo;
}
function entradaSalida(L,ini,fin,fps,soloSalida){
  const fr=t=>Math.round(t*fps),a=[],ai=L.ai||'none',ao=L.ao||'none';
  const ad=L.ad==null?.5:L.ad,od=L.od==null?.4:L.od;
  if(!soloSalida)a.push(ai==='none'?`- Entrada: aparece de golpe a los ${f2(ini)} s (cuadro ${fr(ini)}).`
    :`- Entrada: ${simple(ai,L.ds,true)} · de ${f2(ini)} a ${f2(ini+ad)} s (cuadros ${fr(ini)} → ${fr(ini+ad)}) · curva ${curva(L.ez,L.bz)}`);
  a.push(ao==='none'?`- Salida: desaparece de golpe a los ${f2(fin)} s (cuadro ${fr(fin)}).`
    :`- Salida: ${simple(ao,L.ds,false)} · de ${f2(fin-od)} a ${f2(fin)} s (cuadros ${fr(fin-od)} → ${fr(fin)}) · misma curva, al revés en el tiempo (ver «Salidas» en la sección 6)`);
  return a.join('\n')+'\n';
}

/* ---------- movimientos detallados ---------- */
/** Estado de partida/llegada. ux, uy: px por unidad de x / y; ub: px por unidad de desenfoque. */
function estado(f,ux,uy,ub){
  const a=[];if(!f)return '';
  if(f.x)a.push(`desplazado x ${sg(px(f.x*ux))} px`);
  if(f.y)a.push(`desplazado y ${sg(px(f.y*uy))} px`);
  if(f.sc!=null&&f.sc!==1)a.push(`escala ${f.sc}`);
  if(f.sx!=null&&f.sx!==1)a.push(`escala horizontal ${f.sx}`);
  if(f.sy!=null&&f.sy!==1)a.push(`escala vertical ${f.sy}`);
  if(f.o!=null&&f.o!==1)a.push(`opacidad ${f.o}`);
  if(f.bl)a.push(`desenfoque ${r1(f.bl*ub)} px`);
  return a.join(', ');
}
/** Movimiento de un objeto o gráfico. w, h: su tamaño en px del video. */
function movObjeto(fx,w,h,ini,fin,fps,esLinea){
  const fr=t=>Math.round(t*fps),d=fx.d||.4,a=[],f=fx.f||{};
  if(fx.draw){
    a.push(esLinea
      ?`- Se DIBUJA de punta a punta: el trazo crece desde el primer punto hasta el último de ${f2(ini)} a ${f2(ini+d)} s (cuadros ${fr(ini)} → ${fr(ini+d)}), curva ${curva(fx.ez)}. Hazlo con \`strokeDasharray\`/\`strokeDashoffset\` (o \`evolvePath\` de \`@remotion/paths\`). La punta de flecha aparece recién cuando el trazo llega al 98 %.${fx.dot?' Mientras se dibuja, un círculo lleno del color del trazo (radio = 1.7 × grosor) va en la punta que avanza.':''}`
      :`- Aparece con un barrido de izquierda a derecha (un recorte que se abre) de ${f2(ini)} a ${f2(ini+d)} s, curva ${curva(fx.ez)}.`);
  }else if(d>.02){
    const e0=estado(f,w,h,h);
    a.push(`- Entra de ${f2(ini)} a ${f2(ini+d)} s (cuadros ${fr(ini)} → ${fr(ini+d)}), curva ${curva(fx.ez)}.`);
    if(e0)a.push(`- Parte de: ${e0}. Llega a su estado normal (en su lugar, escala 1, opacidad 1, nítido).`);
    if(f.o!=null&&f.o!==1)a.push(`- La opacidad llega a 1 en ${f2(fx.od||d*.6)} s (curva ${curva('out')}).`);
    if(f.bl)a.push(`- El desenfoque se va en ${f2(fx.bd||d)} s (curva ${curva(fx.bez||fx.ez)}).`);
    if(f.sx!=null||f.sy!=null||f.sc!=null)a.push(`- Punto de escala (transform-origin): ${px((fx.ox==null?.5:fx.ox)*100)}% ${px((fx.oy==null?.5:fx.oy)*100)}% del objeto.`);
  }else a.push(`- Aparece de golpe a los ${f2(ini)} s (cuadro ${fr(ini)}).`);
  if(fx.wash){
    const c=fx.wash.c==='avg'?'su color medio (liso)':`un degradado a 135° de ${fx.wash.c1} a ${fx.wash.c2}`;
    a.push(`- Lavado de color: el objeto empieza cubierto por ${c}, con su misma forma exacta (máscara del objeto). Esa capa de color va de opacidad 1 a 0 entre ${f2(ini+(fx.wash.dl||0))} y ${f2(ini+(fx.wash.dl||0)+(fx.wash.d||.4))} s, curva ${curva('inout')}. Así primero se ve la silueta de color y después aparece su contenido.`);
  }
  if(fx.ex&&fx.ex.d>0)a.push(`- Salida propia: de ${f2(fin-fx.ex.d)} a ${f2(fin)} s va hacia: ${estado(fx.ex.f,w,h,h)||'desaparecer'} (curva ${curva('in')}).`);
  return a.join('\n')+'\n';
}
/** Movimiento de un texto por letras / palabras / todo junto. em = px por unidad (tamaño de letra). */
function movTexto(fx,em,ini,fin,fps,nU){
  const fr=t=>Math.round(t*fps),u=fx.u||'char',st=fx.st||0,d=fx.d||0,dl=fx.dl||0,a=[];
  const nom={char:'letra',word:'palabra'}[u]||'parte',t0=ini+dl;
  const cur=fx.spr?`resorte con el tiempo en SEGUNDOS desde que empieza: \`(seg) => resorte(seg, ${fx.spr[0]}, ${fx.spr[1]})\``:curva(fx.ez);
  if(u==='all')a.push(`- Se anima todo junto: empieza a los ${f2(t0)} s (cuadro ${fr(t0)}) y dura ${f2(d)} s, curva ${cur}.`);
  else a.push(`- Se anima ${nom} por ${nom}: la primera empieza a los ${f2(t0)} s (cuadro ${fr(t0)}) y cada ${nom} siguiente ${f2(st)} s después${nU>1?` (la última, n.º ${nU}, a los ${f2(t0+(nU-1)*st)} s)`:''}. ${fx.tw||d<=0?`Cada ${nom} aparece de golpe.`:`Cada ${nom} tarda ${f2(d)} s, curva ${cur}.`} Antes de su momento, cada ${nom} no se ve pero ya ocupa su lugar${fx.rc||fx.rcs?' (salvo lo que se dice abajo del centrado)':''}.`);
  const e0=estado(fx.f,em,em,em);
  if(e0&&!fx.odo)a.push(`- ${u==='all'?'Parte':`Cada ${nom} parte`} de: ${e0} y llega a su estado normal.`);
  if(fx.od)a.push(`- La opacidad llega a 1 en ${f2(fx.od)} s (curva ${curva('out')}).`);
  if(fx.bd)a.push(`- El desenfoque se va en ${f2(fx.bd)} s (curva ${curva('out')}).`);
  if(fx.sw)a.push(`- Dentro de cada palabra, las letras aparecen una tras otra cada ${f2(fx.sw)} s con un fundido de ${f2(Math.max(.05,d))} s.`);
  if(fx.rcs)a.push('- La línea se mantiene centrada mientras entran las palabras: las que todavía no entraron no ocupan lugar y el centrado se corre suave, con la misma curva.');
  else if(fx.rc)a.push('- Las palabras que todavía no entraron no ocupan lugar (la línea crece a medida que entran).');
  if(fx.cur)a.push('- Cursor de bloque del color del texto (0.42 em de ancho, 1 em de alto) justo después de la última letra visible. Al terminar de escribirse (más 0.15 s) parpadea: 2.2 cambios por segundo.');
  if(fx.odo)a.push(`- Cada cifra RUEDA como un contador (una columna de números que sube) hasta quedar en su valor, en ${f2(d)} s con curva ${cur}; arriba y abajo se difumina. Las cifras de la izquierda recorren más números (5 + 2 por cada cifra a su derecha, máx. 14). Lo que no es número aparece con fundido.`);
  if(fx.zm){
    const zs=fx.zs==='auto'?dl+(Math.max(1,nU)-1)*st+(fx.zg||.3):(fx.zs||0),zd=fx.zd||Math.max(.01,fin-ini-zs);
    a.push(`- Además todo el texto hace un zoom lento de escala ${fx.zm[0]} a ${fx.zm[1]} entre ${f2(ini+zs)} y ${f2(Math.min(fin,ini+zs+zd))} s (curva ${curva(fx.zez||'linear')}).`);
  }
  if(fx.ex&&fx.ex.d>0){
    const e1=estado(fx.ex.f,em,em,em)||'desaparecer';
    a.push(u==='all'||!fx.ex.st
      ?`- Salida propia: de ${f2(fin-fx.ex.d)} a ${f2(fin)} s va hacia: ${e1} (curva ${curva('in')}).`
      :`- Salida propia: cada ${nom} va hacia: ${e1} en ${f2(fx.ex.d)} s (curva ${curva('in')}); la primera empieza a salir antes y cada siguiente ${f2(fx.ex.st)} s después, de modo que la última termina justo a los ${f2(fin)} s.`);
  }
  return a.join('\n')+'\n';
}

/* ---------- efectos de imagen: qué hace cada capa, con valores ---------- */
function efxCapa(L){
  const a=L.a==null?.5:L.a;
  switch(L.t){
    case 'blur':return `desenfoque del video de base: \`blur(${r1(a*40)}px)\` y el video se agranda ×${f2(1+a*40*.004)} para que no se vean bordes`;
    case 'vig':return `viñeta: capa encima del video con \`radial-gradient(ellipse at center, rgba(0,0,0,0) ${r1(70-(L.sz==null?.5:L.sz)*50)}%, rgba(0,0,0,${f2(.95*Math.min(1,a))}) 100%)\``;
    case 'bw':return `blanco y negro: \`grayscale(${f2(Math.min(1,a))})\` en el video de base`;
    case 'sepia':return `sepia: \`sepia(${f2(Math.min(1,a))})\` en el video de base`;
    case 'grain':return `grano de película: ruido gris (fractal noise, frecuencia 0.9) en mosaico de 200 px que cambia de lugar 12 veces por segundo, modo de mezcla overlay, opacidad ${f2(Math.min(.8,a*.6))}`;
    case 'color':{
      let s=`corrección de color del video de base: \`brightness(${f2(1+(L.br||0)*.5)}) contrast(${f2(1+(L.ct||0)*.6)}) saturate(${f2(Math.max(0,1+(L.sat||0)))}) hue-rotate(${r1(L.hue||0)}deg)\``;
      if(L.tmp)s+=` y temperatura: capa ${L.tmp>0?'naranja rgb(255,140,40) (más cálido)':'azul rgb(40,120,255) (más frío)'} en modo overlay, opacidad ${f2(Math.min(.6,Math.abs(L.tmp)*.5))}`;
      return s;}
    case 'mblur':return `desenfoque con máscara: \`backdrop-filter: blur(${r1(a*40)}px)\` en ${L.sh==='l'?`una banda (ángulo ${L.ang||0}°, centro ${px((L.cx??.5)*100)}%, medio ancho ${px((L.w??.2)*100)}%, borde suave ${px((L.ft??.5)*50)}%)`:`una elipse (centro ${px((L.cx??.5)*100)}% / ${px((L.cy??.5)*100)}%, tamaño ${px((L.w??.3)*100)}% × ${px((L.h??.3)*100)}%, borde suave ${px((L.ft??.5)*100)}%)`}${L.inv?' — invertido: se desenfoca TODO MENOS esa zona':' — se desenfoca solo esa zona'}`;
    case 'grad':return `luz o color: capa ${L.sh==='r'?`\`radial-gradient(circle at ${px((L.cx??.5)*100)}% ${px((L.cy??.5)*100)}%, ${L.c1||'#fff'} 0%, ${L.c2||'rgba(255,255,255,0)'} ${px((L.r??.7)*100)}%)\``:`\`linear-gradient(${L.ang??180}deg, ${L.c1||'#000'}, ${L.c2||'rgba(0,0,0,0)'})\``}, opacidad ${f2(a)}${L.bl&&L.bl!=='normal'?`, mezcla ${L.bl}`:''}`;
    case 'bars':return `barras de cine: franja ${L.col||'#000'} arriba y otra abajo, cada una de ${px((L.h??.1)*100)}% del alto`;
    default:return `${EFXN[L.t]||L.t}: ${JSON.stringify(L)}`;
  }
}

/* ---------- utilidades ---------- */
const SIG={txt:'T',frm:'G',zoom:'C',trn:'TR',efx:'E',brl:'B',sfx:'S',mus:'M'};
export const esVoz=c=>c.lane==='mus'&&(c.voz===true||(c.voz==null&&/voz|voice|narra|locu|off|(^|[^a-z])vo([^a-z]|$)/i.test((ASSET[c.a]||{}).name||'')));
const fuente=f=>!f?'Inter':SYS_FONTS[f]?`${f} (no está en Google Fonts: usa «Inter Tight», la más parecida)`:f;
const fuenteGoogle=f=>!f||SYS_FONTS[f]?'Inter Tight':f;
const escalarPx=(s,k)=>String(s).replace(/(-?\d+(?:\.\d+)?)\s*px/g,(m0,n)=>`${r1(+n*k)} px`);
function laneOn(P,k){return !(P.lanes[k]&&P.lanes[k].off);}

/** Caja de un gráfico en el video: esquina superior izquierda, tamaño y escala imagen → video. */
function cajaGrafico(P,c){
  const a=ASSET[c.a]||{},w=c.w??P.w,s=c.s??1,iw=a.w||w,ih=a.h||(a.w?a.w*P.h/P.w:P.h),h=w*ih/iw;
  return {x0:P.w/2+(c.x||0)-w*s/2,y0:P.h/2+(c.y||0)-h*s/2,W:w*s,H:h*s,k:w*s/iw,iw,ih};
}

/** El documento. `refs` recibe las imágenes de referencia (nombre → id del archivo) y `aud` los audios. */
export function promptCompleto(P,refs={},aud={},brs={}){
  const fps=P.fps||30,fr=t=>Math.round(t*fps),W=P.w,H=P.h;
  const clips=P.clips.filter(c=>laneOn(P,c.lane)&&c.lane!=='vid').slice().sort((a,b)=>a.ts-b.ts);
  const libDe=(lista,id)=>id?(P.lib[lista]||[]).find(x=>x.id===id&&x.fx):null;
  const hayVideo=!!(P.video&&P.video.name);
  const voces=clips.filter(esVoz);
  const modo=hayVideo?'video':voces.length?'voz':'mg';
  const limpio=n=>String(n||'audio').replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ]+/g,'_');

  /* nombres cortos */
  const ids=new Map(),cuenta={};
  for(const c of clips){const s=esVoz(c)?'V':SIG[c.lane];cuenta[s]=(cuenta[s]||0)+1;ids.set(c.id,s+cuenta[s]);}
  const ref=(nombre,assetId)=>{if(assetId&&ASSET[assetId]){refs[nombre]=assetId;return `referencias/${nombre}`;}return '';};
  const audio=c=>{const a=ASSET[c.a];if(!a)return '';const n=`${ids.get(c.id)}-${limpio(a.name)}`;aud[n]=c.a;return n;};
  const brolls=clips.filter(c=>c.lane==='brl'&&ASSET[c.a]);
  const fichasB=[];
  const nomB={};// un archivo por video subido, aunque se usen varios fragmentos
  const archB=c=>{const a=ASSET[c.a];if(!a)return '';if(nomB[c.a])return nomB[c.a];const n=`${ids.get(c.id)}-${limpio(a.name)}`;brs[n]=c.a;return nomB[c.a]=n;};
  const fin=clips.length?Math.max(...clips.map(c=>c.te)):0;
  const orden=P.clips.filter(c=>c.lane==='frm'&&laneOn(P,'frm')).concat(P.clips.filter(c=>c.lane==='txt'&&laneOn(P,'txt')));
  const capaDe=c=>orden.indexOf(c); // mayor = más arriba
  const visibles=clips.filter(c=>c.lane==='frm'||c.lane==='txt');

  /* ---------- encabezado según el material ---------- */
  const vNom=hayVideo?P.video.name:'';
  let m='';
  if(modo==='video')m+=`# Guía de edición del video «${vNom}»

Este documento es la edición COMPLETA del video «${vNom}», que se envía junto con él. Tu trabajo: editar ese video en Remotion aplicando TODO lo que dice aquí, en los segundos exactos. Del video original no cambies nada que no se mencione (mismo corte, misma velocidad${laneOn(P,'vid')?', mismo sonido':'; va SIN su sonido'}).
`;
  else if(modo==='voz')m+=`# Guía del video de motion graphics sobre la voz en off «${(ASSET[voces[0].a]||{}).name||'voz'}»

Este video NO tiene imagen de base: todo lo que se ve se crea desde cero con código y va SINCRONIZADO con la voz en off (su archivo está en \`audio/\`). Los segundos de este documento son los segundos de esa voz: cada gráfico y cada texto entra cuando se dice lo que le corresponde.
`;
  else m+=`# Guía del video de motion graphics

Este video se crea desde cero con código: no hay video de base. Hazlo en Remotion con todo lo que dice este documento, en los segundos exactos.
`;
  m+=`
## Cómo usar este documento
- Hazlo en **Remotion** siguiendo la sección 6 «Reglas de Remotion» (así sale bien a la primera).
- **Los números mandan**: tiempos, duraciones, curvas, posiciones, tamaños, colores y orden de capas son exactos. No los redondees ni los «mejores».
- **Todo lo gráfico se dibuja con código** (textos reales, formas, sombras, íconos en SVG), nítido a ${W}×${H}. Las imágenes de \`referencias/\` sirven para COMPARAR cómo debe verse; no se pegan en el video. Única excepción: si un elemento es una foto real (tipo «foto»), recórtalo de su referencia.
- **Nada puede faltar**: cada gráfico trae la lista completa de lo que se ve (A) y de lo que se mueve (B). Lo que no se mueve está quieto y visible todo el tiempo que dura su gráfico.
- **Capas**: lo que dice «encima de» debe taparlo de verdad. Ante cualquier duda manda la sección 3.
- Cada elemento tiene un nombre corto (G1, G1.2, T1, C1…) para citarlo.
- Lo que no esté definido (por ejemplo el detalle fino de una sombra), decídelo con criterio profesional y de forma coherente en todo el video.

## 1. Formato
| | |
|---|---|
| Tamaño | ${W} × ${H} px |
| Cuadros por segundo | ${fps} |
| Duración | ${f2(P.dur)} s = ${fr(P.dur)} cuadros${clips.length&&fin<P.dur-0.5?` (el último elemento termina en ${f2(fin)} s)`:''} |
| Cuadro de un momento | cuadro = segundos × ${fps} (redondeado) |
| Posiciones | en px desde la esquina SUPERIOR IZQUIERDA del cuadro: x hacia la derecha, y hacia abajo |
${modo==='video'?`| Video de base | «${vNom}»${P.video.w?` (${P.video.w}×${P.video.h}${P.video.dur?`, ${f2(P.video.dur)} s`:''})`:''}, ocupa todo el cuadro (cubrir, sin bordes)${laneOn(P,'vid')?', con su sonido':', SIN sonido'} |`:`| Fondo | liso #000000 (negro), debajo de todo${modo==='voz'?' (salvo que un gráfico lo tape)':''} |`}
${modo==='video'?`\nSi el video que recibes mide distinto de ${W}×${H}, escala todas las posiciones y tamaños en la misma proporción. Si dura distinto, los segundos de este documento siguen mandando.\n`:''}
## 2. Archivos
${modo==='video'?`- El video «${vNom}» lo envía el usuario: cópialo a \`public/\`.\n`:''}${brolls.length?'- **B-rolls** (%%NB%% archivos): %%BROLLS%%\n  - Cada uno tiene su **ficha** en la sección 5 y en `broll/LISTA-DE-BROLLS.json`: nombre, tamaño, duración, peso, **huella**, el **fragmento usado** y en qué segundo entra.\n  - Si el usuario te los pasa aparte (o con otro nombre, por ejemplo IMG_1234.MOV), reconócelos así: 1) por el nombre; 2) si no coincide, por duración + resolución + peso; 3) para estar seguro, por la huella = primeras 16 cifras hexadecimales del SHA-256 de (el primer MiB del archivo + el último MiB + su peso en bytes escrito como texto). Con node: `crypto.createHash("sha256")`. Si hay un archivo que no reconoces, pregúntale al usuario antes de seguir.\n  - Usa SOLO el fragmento indicado de cada video.\n':''}- \`audio/\`: %%AUDIOS%%
- \`referencias/\`: una imagen por gráfico para comparar (no se usan en el video).
`;

  /* ---------- capas ---------- */
  const efs=clips.filter(c=>c.lane==='efx'),zms=clips.filter(c=>c.lane==='zoom'),trs=clips.filter(c=>c.lane==='trn');
  const lista=k=>clips.filter(c=>c.lane===k).sort((a,b)=>capaDe(a)-capaDe(b)).map(c=>ids.get(c.id));
  const gs=lista('frm'),tx=lista('txt');
  const tiñen=efs.filter(c=>(c.ly&&c.ly.length?c.ly.map(L=>L.t):[c.type]).some(t=>['blur','bw','sepia','color'].includes(t))).map(c=>ids.get(c.id));
  m+=`
## 3. Capas: qué va encima de qué (de abajo hacia arriba)
1. **${modo==='video'?`Video de base «${vNom}»`:'Fondo #000000'}**${brolls.length?` y, encima de él, los **B-rolls** ${brolls.map(c=>ids.get(c.id)).join(', ')} (imágenes o videos reales que lo tapan mientras duran)`:''}${tiñen.length?`. Los efectos de color y desenfoque de ${tiñen.join(', ')} se aplican SOLO a esta capa${brolls.length?' (video de base y B-rolls)':''}`:''}.
2. **Efectos encima del video** (viñeta, grano, temperatura, luces, barras, desenfoque con máscara)${efs.length?`: ${efs.map(c=>ids.get(c.id)).join(', ')}`:': ninguno'}. Tapan el video pero quedan DEBAJO de gráficos y textos.
3. **Gráficos**${gs.length?`: ${gs.join(' → ')} (cada uno encima del anterior)`:': ninguno'}. Dentro de cada gráfico, sus elementos van en el orden de su sección A.
4. **Textos**${tx.length?`: ${tx.join(' → ')} (cada uno encima del anterior); todos encima de todos los gráficos`:': ninguno'}.
5. **Transiciones**${trs.length?`: ${trs.map(c=>ids.get(c.id)).join(', ')}`:': ninguna'}: encima de TODO.
- **Cámara (zoom)**${zms.length?` ${zms.map(c=>ids.get(c.id)).join(', ')}`:': ninguna'}: no es una capa; agranda JUNTAS las capas 1, 3 y 4 (video, B-rolls, gráficos y textos), como si se acercara la cámara. NO agranda la capa 2 ni las transiciones.
`;

  /* ---------- cronología ---------- */
  const ev=[];
  for(const c of clips){
    const id=ids.get(c.id);
    if(c.lane==='txt')ev.push([c.ts,`${id} entra el texto «${cita(c.text).slice(0,60)}»`],[c.te,`${id} termina`]);
    else if(c.lane==='frm'){
      ev.push([c.ts,`${id} entra el gráfico «${(ASSET[c.a]||{}).name||'gráfico'}»`]);
      (c.pcs||[]).forEach((p,i)=>ev.push([c.ts+(p.dl||0),`${id}.${i+1} se anima «${p.nm}»`]));
      ev.push([c.te,`${id} termina`]);
    }
    else if(c.lane==='zoom')ev.push([c.ts,c.zt==='cut'?`${id} la cámara salta a ×${c.z1}`:`${id} la cámara va de ×${c.z0} a ×${c.z1} (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='trn'){const e=libDe('trn',c.style);ev.push([c.ts,`${id} transición (hasta ${f2(e?c.ts+(e.fx.d||1.5):c.te)} s)`]);}
    else if(c.lane==='efx')ev.push([c.ts,`${id} efecto «${c.nm||EFXN[c.type]||''}» (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='brl')ev.push([c.ts,`${id} entra el B-roll «${(ASSET[c.a]||{}).name||''}» (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='sfx')ev.push([c.ts,`${id} suena «${(ASSET[c.a]||{}).name||'sonido'}»`]);
    else if(c.lane==='mus')ev.push([c.ts,`${id} empieza ${esVoz(c)?'la voz en off':'la música'} «${(ASSET[c.a]||{}).name||''}» (hasta ${f2(c.te)} s)`]);
  }
  ev.sort((a,b)=>a[0]-b[0]);
  m+=`\n## 4. Cronología (todo en orden)\n| Segundo | Cuadro | Qué pasa |\n|---|---|---|\n`+(ev.length?ev.map(([t,s])=>`| ${f2(t)} | ${fr(t)} | ${s} |`).join('\n'):'| — | — | (nada) |')+'\n';

  /* ---------- cruces: encima / debajo ---------- */
  const cajaDe=c=>{
    if(c.lane==='frm'){const b=cajaGrafico(P,c);return [b.x0,b.y0,b.W,b.H];}
    const sz=(c.size||60)*(c.s??1),ls=String(c.text||'').split('\n'),wq=Math.max(...ls.map(l=>l.length))*sz*.55,hq=ls.length*sz*(c.lh||1.1);
    return [W/2+(c.x||0)-wq/2,H/2+(c.y||0)-hq/2,wq,hq];
  };
  const cruza=(a,b)=>{const A=cajaDe(a),B=cajaDe(b);return A[0]<B[0]+B[2]&&B[0]<A[0]+A[2]&&A[1]<B[1]+B[3]&&B[1]<A[1]+A[3];};
  const relacion=c=>{
    const enc=[],deb=[];
    for(const o of visibles){
      if(o===c||!(o.ts<c.te&&o.te>c.ts)||!cruza(c,o))continue;
      const t=`${ids.get(o.id)} (se cruzan de ${f2(Math.max(o.ts,c.ts))} a ${f2(Math.min(o.te,c.te))} s)`;
      (capaDe(o)<capaDe(c)?enc:deb).push(t);
    }
    const base=[modo==='video'?'el video de base':'el fondo',...efs.filter(e=>e.ts<c.te&&e.te>c.ts).map(e=>ids.get(e.id)),...enc];
    return `- Capa: queda encima de: ${base.join(', ')}${deb.length?`. Queda DEBAJO de: ${deb.join(', ')}`:''}.\n`;
  };
  const durante=c=>{
    const z=clips.filter(o=>(o.lane==='zoom'&&o.ts<c.te&&(o.te>c.ts||o.hold!==false||o.zt==='cut'))||(o.lane==='trn'&&o.ts<c.te&&o.te>c.ts)).map(o=>ids.get(o.id));
    return z.length?`- También le afectan: ${z.join(', ')}.\n`:'';
  };

  /* ---------- elementos ---------- */
  m+='\n## 5. Cada elemento con todos sus datos\n';
  const TIT={txt:'Textos',frm:'Gráficos',zoom:'Cámara (zoom)',trn:'Transiciones',efx:'Efectos de imagen',brl:'B-rolls (imágenes y videos reales)',sfx:'Sonidos',mus:'Música y voz'};
  for(const ln of LANES){
    const list=clips.filter(c=>c.lane===ln.k);if(!list.length)continue;
    m+=`\n### ${TIT[ln.k]||ln.n}\n`;
    for(const c of list){
      const id=ids.get(c.id),tiempo=`de ${f2(c.ts)} a ${f2(c.te)} s (cuadros ${fr(c.ts)} → ${fr(c.te)}, dura ${f2(c.te-c.ts)} s)`;

      if(c.lane==='txt'){
        const la=libDe('txtAnim',c.anim),em=c.size||60,txt=String(c.text??'');
        const nU=la?(la.fx.u==='word'?txt.split(/\s+/).filter(Boolean).length:la.fx.u==='all'?1:txt.replace(/\s/g,'').length):0;
        m+=`\n#### ${id} · texto «${cita(txt)}»\n- Tiempo: ${tiempo}\n- Contenido EXACTO: «${txt}»${/\n/.test(txt)?' (los saltos de línea van tal cual)':''}\n- Letra: **${fuente(c.font)}** (Google Fonts: \`${fuenteGoogle(c.font)}\`), grosor ${c.weight||400}, ${em} px, color ${c.color||'#ffffff'}, espaciado entre letras ${c.ls||0} px, interlineado ${c.lh||1.1}, alineado ${({left:'a la izquierda',right:'a la derecha',center:'al centro'})[c.align]||'al centro'}\n- Posición: el CENTRO del texto en x ${px(W/2+(c.x||0))} px, y ${px(H/2+(c.y||0))} px (pon \`left\`/\`top\` en ese punto y \`translate: '-50% -50%'\`). Escala ${c.s??1}, opacidad ${c.o??1}.\n${txStyleMd(c).replace(/ Ver txCont en src\/Video\.tsx\./,'')}`;
        if(Array.isArray(c.ln)&&c.ln.length>1){const w=txt.split(/\s+/).filter(Boolean);let k=0;m+='- Va en varias líneas, cada una con su tamaño y lugar:\n'+c.ln.map((q,i)=>{const n=i===c.ln.length-1?w.length-k:Math.max(0,Math.round(q.n||1));const s=w.slice(k,k+n).join(' ');k+=n;return `  - Línea ${i+1} «${s}»: ${q.size} px, grosor ${q.weight}${q.color?`, color ${q.color}`:''}, su centro corrido x ${sg(q.x||0)} px, y ${sg(q.y||0)} px respecto del centro del texto`;}).join('\n')+'\n';}
        if(la)m+=`- Movimiento${la.note?` (intención: ${la.note})`:''}:\n`+movTexto(la.fx,em,c.ts,c.te,fps,nU)+entradaSalida(c,c.ts,c.te,fps,true);
        else m+=entradaSalida(c,c.ts,c.te,fps);
        m+=relacion(c)+durante(c);
      }

      else if(c.lane==='frm'){
        const a=ASSET[c.a]||{},b=cajaGrafico(P,c),esc=c.escena&&Array.isArray(c.escena.elementos)?c.escena:null,pcs=c.pcs||[];
        const la=libDe('frmAnim',c.anim),kk=b.k;
        const rf=ref(`${id}${/\.jpe?g$/i.test(a.name||'')?'.jpg':'.png'}`,c.a);
        const bx=e=>[px(b.x0+e[0]*b.W),px(b.y0+e[1]*b.H),px(e[2]*b.W),px(e[3]*b.H)];
        m+=`\n#### ${id} · gráfico «${a.name||'gráfico'}»\n- Tiempo: ${tiempo}\n- Ocupa x ${px(b.x0)}, y ${px(b.y0)} (esquina superior izquierda), ${px(b.W)} × ${px(b.H)} px${px(b.W)>=W&&px(b.H)>=H?' (pantalla completa)':''}. Opacidad ${c.o??1}.\n- Referencia para comparar: ${rf?`\`${rf}\``:'(no hay)'}\n`;
        if(la)m+=`- Movimiento del gráfico entero${la.note?` (intención: ${la.note})`:''}:\n`+movObjeto(la.fx,b.W,b.H,c.ts,c.te,fps,false)+entradaSalida(c,c.ts,c.te,fps,true);
        else m+=entradaSalida(c,c.ts,c.te,fps).replace('- Entrada:','- Entrada del gráfico entero:').replace('- Salida:','- Salida del gráfico entero:');
        m+=relacion(c)+durante(c);
        const solo=pcs.length&&c.pm==='only';
        /* A. cómo es */
        m+=`\n##### ${id} · A. Cómo es (TODO lo que se ve)\n`;
        m+=solo?`> En el video van SOLO los elementos marcados **ANIMADO**. Los demás se describen para que entiendas el diseño, pero NO aparecen.\n\n`
          :pcs.length?`> Todo esto está en pantalla durante todo el gráfico. Los marcados **ANIMADO** no se ven hasta su entrada (sección B); el resto está quieto desde el principio.\n\n`
          :`> Todo esto está en pantalla durante todo el gráfico y quieto (solo se mueve el gráfico entero, como dice arriba).\n\n`;
        if(esc){
          m+=`- **Fondo del gráfico**: ${esc.transparente?'transparente (se ve lo que hay debajo)':escalarPx(esc.fondo||'(ver la referencia)',kk)}\n`;
          m+=`- **Elementos** (${esc.elementos.length}), de atrás hacia adelante: el 1 es el más atrás y cada uno tapa a los anteriores. Medidas ya en px del video:\n`;
          const porN=new Map(esc.elementos.map(e=>[e.n,e]));
          for(const e of esc.elementos){
            const q=bx(e.box),anim=e.objeto?`${id}.${e.objeto}`:'',det=[];
            if(e.forma)det.push(`forma: ${escalarPx(e.forma,kk)}`);
            if(e.relleno)det.push(`relleno: ${escalarPx(e.relleno,kk)}`);
            if(e.borde)det.push(`borde: ${escalarPx(e.borde,kk)}`);
            if(e.esquinas!=null)det.push(`esquinas: ${e.esquinas>=999?'redondas del todo (píldora o círculo)':e.esquinas<=0?'rectas':`radio ${r1(e.esquinas*kk)} px`}`);
            if(e.sombra)det.push(`sombra: ${escalarPx(e.sombra,kk)}`);
            if(e.efectos)det.push(`efectos: ${escalarPx(e.efectos,kk)}`);
            if(e.textos&&e.textos.length)det.push('textos: '+e.textos.map(t=>{const cap=t.alto?t.alto/100*b.ih*kk:0;return `«${t.texto}» (${t.letra||'Inter'} ${t.grosor||400}${cap?`, mayúsculas de ${r1(cap)} px de alto → font-size ≈ ${px(cap/.7)} px`:''}${t.color?`, ${t.color}`:''}${t.alineado?`, ${t.alineado}`:''}${t.donde?`, ${t.donde}`:''})`;}).join('; '));
            if(e.iconos)det.push(`íconos: ${escalarPx(e.iconos,kk)}`);
            if(e.notas)det.push(escalarPx(e.notas,kk));
            const padre=e.dentro&&porN.get(e.dentro);
            m+=`  ${e.capa}. **${e.nombre}** (${e.tipo}) — caja x ${q[0]}, y ${q[1]}, ${q[2]} × ${q[3]} px${padre?` · va dentro de «${padre.nombre}»`:''} — ${anim?`**ANIMADO → ${anim}**`:solo?'NO VA':'quieto'}\n${det.map(s=>`     - ${s}`).join('\n')}${det.length?'\n':''}`;
          }
          const sueltos=pcs.map((p,i)=>i+1).filter(n=>!esc.elementos.some(e=>e.objeto===n));
          if(sueltos.length)m+=`- Además se anima${sueltos.length>1?'n':''} ${sueltos.map(n=>`${id}.${n}`).join(', ')} (ver B), encima de todos los elementos de arriba.\n`;
        }else{
          m+=`- Recréalo IDÉNTICO a \`${rf||'su referencia'}\`: el mismo fondo y cada elemento con su forma, colores, bordes, esquinas, sombras, textos e íconos, en su mismo lugar y tamaño. La imagen mide ${b.iw}×${b.ih} px y en el video ocupa ${px(b.W)}×${px(b.H)} px: multiplica sus medidas por ${f2(kk)}.\n`;
          if(c.desc)m+=`- Descripción: ${escalarPx(c.desc,kk)}\n`;
        }
        /* B. lo que se anima */
        if(pcs.length){
          m+=`\n##### ${id} · B. Lo que se anima\n`;
          pcs.forEach((p,i)=>{
            const pid=`${id}.${i+1}`,el=esc?esc.elementos.find(e=>e.objeto===i+1):null;
            const q=bx(p.bb),abs0=c.ts+(p.dl||0),pw=p.bb[2]*b.W,ph=p.bb[3]*b.H;
            const lp=libDe(p.tp==='texto'?'txtAnim':'frmAnim',p.anim);
            m+=`\n###### ${pid} · «${p.nm}»${el?` = elemento ${el.capa} de A («${el.nombre}»)`:''}\n`;
            if(p.kind==='svg'){
              const todos=(p.lp||[]).map(v=>[px(b.x0+v[0]*kk),px(b.y0+v[1]*kk)]);
              const paso=Math.max(1,Math.ceil((todos.length-1)/15)),pts=todos.filter((v,j)=>j%paso===0||j===todos.length-1);
              const mm=/stroke="([^"]+)" stroke-width="([0-9.]+)"/.exec(p.svg||'');
              m+=`- Es una línea${/polygon/.test(p.svg||'')?' con punta de flecha al final (triángulo lleno del mismo color)':''}: color ${mm?mm[1]:'(ver la referencia)'}, grosor ${mm?r1(+mm[2]*kk):'?'} px, puntas redondeadas. Recorrido (px del video, en orden; curva suave que pasa por todos): ${pts.map(v=>`(${v[0]}, ${v[1]})`).join(' → ')}\n`;
            }else{
              m+=`- Caja: x ${q[0]}, y ${q[1]}, ${q[2]} × ${q[3]} px${el?' (su diseño completo está en A)':''}${p.avg?` · color medio ${p.avg}`:''}\n`;
              if(!el&&p.desc)m+=`- Cómo es: ${p.desc}\n`;
            }
            m+=`- Antes de ${f2(abs0)} s no se ve${solo?'':' (el resto del gráfico sí)'}.\n`;
            if(lp)m+=`- Movimiento${lp.note?` (intención: ${lp.note})`:''}:\n`+(p.tp==='texto'?movTexto({...lp.fx,u:'all',dl:0},ph,abs0,c.te,fps,1):movObjeto(lp.fx,pw,ph,abs0,c.te,fps,p.kind==='svg'))+entradaSalida(p,abs0,c.te,fps,true);
            else m+=entradaSalida(p,abs0,c.te,fps);
            if(p.o!=null&&p.o!==1)m+=`- Opacidad final ${p.o}\n`;
          });
        }
      }

      else if(c.lane==='zoom'){
        const ox=px(W*(50+(c.fx||0))/100),oy=px(H*(50+(c.fy||0))/100);
        m+=c.zt==='cut'
          ?`\n#### ${id} · la cámara salta a ×${c.z1}\n- A los ${f2(c.ts)} s (cuadro ${fr(c.ts)}) la escala pasa DE GOLPE a ×${c.z1}, sin transición, y se queda así hasta que empiece el siguiente movimiento de cámara.\n- Punto fijo del zoom (transform-origin): x ${ox} px, y ${oy} px.\n- Agranda juntos video, gráficos y textos (capas 1, 3 y 4).\n`
          :`\n#### ${id} · cámara: zoom de ×${c.z0} a ×${c.z1}\n- Tiempo: ${tiempo}\n- Escala ${c.z0} → ${c.z1}, curva ${curva(c.ez,c.bz)}. ${c.hold===false?`Al terminar (${f2(c.te)} s) vuelve DE GOLPE a ×1.`:`Al terminar se queda en ×${c.z1} hasta el siguiente movimiento de cámara.`}\n${((c.fx2!=null&&+c.fx2!==(+c.fx||0))||(c.fy2!=null&&+c.fy2!==(+c.fy||0)))?`- PANEO: la cámara se mueve. El punto del zoom (transform-origin) va de x ${ox} px, y ${oy} px a x ${px(W*(50+(+(c.fx2??c.fx)||0))/100)} px, y ${px(H*(50+(+(c.fy2??c.fy)||0))/100)} px con la misma curva. Escala mínima ×1.15 mientras se mueve (con ×1 no hay lugar).\n`:`- Punto fijo del zoom (transform-origin): x ${ox} px, y ${oy} px.\n`}- Agranda juntos video, gráficos y textos (capas 1, 3 y 4) como una sola cámara. No agranda la capa 2 ni las transiciones.\n`;
      }

      else if(c.lane==='trn'){
        const e=libDe('trn',c.style);
        if(e){const d=e.fx.d||1.5;
          m+=`\n#### ${id} · transición\n- Tiempo: de ${f2(c.ts)} a ${f2(c.ts+d)} s (cuadros ${fr(c.ts)} → ${fr(c.ts+d)}); p va de 0 a 1 en ese tiempo.\n${e.note?`- Intención: ${e.note}\n`:''}`
            +trDesc(e.fx).replace(/ Ver [^\n]*src\/Video\.tsx\./g,'').replace(/El corte entre tus dos clips (debe quedar|va)/g,'Si en ese momento hay un cambio de plano, $1')
            +'- Va como capa encima de todo (no corta ni reemplaza el video). Lo que dice «desenfoque» o «brillo» del video se aplica solo al video de base.\n';
        }else{
          const col=c.color||'#000000',ty=c.type||'dip';
          const T={dip:`capa de color ${col} a pantalla completa cuya opacidad sube y baja: opacidad = 1 − |2p − 1| (p va de 0 a 1 en la duración; tapa todo justo a la mitad)`,
            flash:'capa blanca #ffffff a pantalla completa: opacidad = (1 − |2p − 1|)² (destello corto)',
            fadeIn:`capa ${col} a pantalla completa que se va: opacidad = 1 − p (la imagen aparece desde ${col})`,
            fadeOut:`capa ${col} a pantalla completa que llega: opacidad = p (la imagen se va a ${col})`,
            wipe:`cortina ${col} opaca que cruza la pantalla hacia ${({r:'la derecha',l:'la izquierda',d:'abajo',u:'arriba'})[c.dir||'r']}: en la primera mitad crece desde el borde hasta cubrir todo; en la segunda se retira por el borde opuesto (bordes rectos, en línea recta con el tiempo)`};
          m+=`\n#### ${id} · transición\n- Tiempo: ${tiempo}\n- ${T[ty]||ty}\n- Va encima de todo.\n`;
        }
      }

      else if(c.lane==='efx'){
        const ly=c.ly&&c.ly.length?c.ly:[{t:c.type,a:c.amt,sz:c.sz,br:c.br,ct:c.ct,sat:c.sat,hue:c.hue,tmp:c.tmp}];
        m+=`\n#### ${id} · efecto «${c.nm||EFXN[c.type]||'efecto'}»\n- Tiempo: ${tiempo}${c.fi||c.fo?` · entra suave en ${f2(c.fi||0)} s y se va suave en ${f2(c.fo||0)} s (cada cantidad se multiplica por k = 3x² − 2x³, con x de 0 a 1 en la entrada y de 1 a 0 en la salida)`:''}\n- Todo a la vez:\n${ly.map(L=>`  - ${efxCapa(L)}`).join('\n')}\n- Solo afecta al ${modo==='video'?'video de base':'fondo'} (capas 1 y 2). Gráficos y textos quedan limpios.\n- En Remotion puedes usar \`@remotion/effects\` en \`<Video effects={[...]}>\` (\`blur()\`, \`vignette()\`, \`grayscale()\`, \`colorCorrection()\`, \`noise()\`…) si da el mismo resultado; si no, CSS con estos valores.\n`;
      }

      else if(c.lane==='brl'){
        const a=ASSET[c.a]||{},arch=archB(c),vid=a.kind==='video';
        const base=a.w&&a.h?Math.min(W,H*a.w/a.h):W,Wb=base*(c.s||1),Hb=a.w&&a.h?Wb*a.h/a.w:H;
        const x0=W/2-Wb/2+(c.x||0),y0=H/2-Hb/2+(c.y||0);
        const desde=+(c.from||0),hasta=+(desde+(c.te-c.ts));
        fichasB.push({id,archivo:a.name||'',en_la_carpeta:arch?`broll/${arch}`:'',tipo:vid?'video':'imagen',huella:a.hu||'',peso_bytes:a.bytes||null,ancho_px:a.w||null,alto_px:a.h||null,duracion_archivo_s:vid?(a.dur||null):null,
          fragmento_del_archivo:vid?{desde_s:+f2(desde),hasta_s:+f2(hasta)}:null,en_el_video_final:{entra_s:+f2(c.ts),sale_s:+f2(c.te),entra_cuadro:fr(c.ts),sale_cuadro:fr(c.te)},
          tamano_px:{ancho:px(Wb),alto:px(Hb)},esquina_sup_izq_px:{x:px(x0),y:px(y0)},volumen:vid?(c.vol??1):null});
        m+=`\n#### ${id} · B-roll (${vid?'video':'imagen'}) «${a.name||''}»\n`+
          `- **Ficha del archivo** (para reconocerlo aunque llegue con otro nombre): «${a.name||''}»${a.w?` · ${a.w}×${a.h} px`:''}${vid&&a.dur?` · dura ${f2(a.dur)} s`:''}${a.bytes?` · pesa ${a.bytes} bytes`:''}${a.hu?` · huella \`${a.hu}\``:''}.${arch?` Si viene en el .zip: \`broll/${arch}\`.`:''} Es material REAL: se usa tal cual, no se redibuja.\n`+
          (vid?`- **Fragmento usado**: del segundo ${f2(desde)} al ${f2(hasta)} del archivo (dura ${f2(hasta-desde)} s). Lo demás del archivo NO se usa.\n`:'')+
          `- **En el video final**: ${tiempo}. Aparece y desaparece de golpe (corte seco).\n`+
          `- Tamaño en el video: ${px(Wb)} × ${px(Hb)} px; su esquina superior izquierda en x ${px(x0)} px, y ${px(y0)} px${Wb>=W-0.5&&Hb>=H-0.5?' (llena todo el cuadro)':Wb<W-0.5||Hb<H-0.5?' (entero dentro del cuadro: lo que sobra se ve del video de base o del fondo)':''}. Nunca más chico que «entero dentro del cuadro» (${px(base)} px de ancho) y sin recortar nada que no esté fuera del cuadro.\n`+
          (vid?`- Su sonido: volumen ${c.vol??1}.\n- En Remotion: \`<Video src={staticFile('<archivo>')} trimBefore={${f2(desde)} * fps} trimAfter={${f2(hasta)} * fps} volume={${c.vol??1}} />\` de \`@remotion/media\` dentro de su \`<Sequence from={${f2(c.ts)} * fps} durationInFrames={${f2(c.te-c.ts)} * fps}>\`, con \`position: 'absolute'\` y esos left/top/width/height.\n`:`- En Remotion: \`<Img src={staticFile('<archivo>')} />\` dentro de su \`<Sequence>\`, con \`position: 'absolute'\` y esos left/top/width/height.\n`)+
          `- Capa: encima del ${modo==='video'?'video de base':'fondo'} y debajo de efectos, gráficos, textos y transiciones (sección 3).\n`;
      }

      else{
        const a=ASSET[c.a]||{},arch=audio(c),voz=esVoz(c);
        m+=`\n#### ${id} · ${c.lane==='sfx'?'sonido':voz?'voz en off':'música'} «${a.name||''}»\n- Archivo: ${arch?`\`audio/${arch}\``:'(falta el archivo)'}\n- Suena ${tiempo}${c.from?`, empezando en el segundo ${f2(c.from)} del archivo (\`trimBefore={${f2(c.from)} * fps}\`)`:''}\n- Volumen ${c.vol??1}${c.lane==='mus'&&(c.fi||c.fo)?`; sube de 0 a ${c.vol??1} en ${f2(c.fi||0)} s al empezar y baja a 0 en ${f2(c.fo||0)} s al terminar (en línea recta)`:''}\n${voz?'- Es la VOZ: manda el ritmo de todo. No la cortes y que la música no la tape.\n':''}`;
      }
    }
  }

  /* ---------- reglas de Remotion ---------- */
  m+=`
## 6. Reglas de Remotion (síguelas tal cual)
- Instala lo que haga falta con \`npx remotion add\` (\`@remotion/media\`, \`@remotion/google-fonts\`, \`@remotion/effects\`, \`@remotion/paths\`).
- Composición de ${W}×${H}, ${fps} fps, \`durationInFrames={${fr(P.dur)}}\`. Saca \`fps\` de \`useVideoConfig()\` y escribe los tiempos como \`segundos * fps\` (ej. \`from={2.4 * fps}\`).
- Cada elemento va en su propio \`<Sequence from={inicio * fps} durationInFrames={dura * fps} name="G1">\` (con su nombre corto).
${modo==='video'?`- Video de base: \`<Video src={staticFile('${vNom}')} />\` de \`@remotion/media\`, a pantalla completa con \`objectFit: 'cover'\`${laneOn(P,'vid')?'':' y `muted`'}.\n`:''}- Audios: \`<Audio src={staticFile('…')} />\` de \`@remotion/media\` dentro de su \`<Sequence>\`; el volumen con \`volume={(f) => interpolate(…)}\`.
- Imágenes (solo fotos reales recortadas): \`<Img>\` con \`staticFile()\`.
- TODO movimiento se calcula con \`useCurrentFrame()\` + \`interpolate()\` con \`extrapolateLeft: 'clamp', extrapolateRight: 'clamp'\`. PROHIBIDO usar \`transition\` o \`animation\` de CSS o clases \`animate-*\` de Tailwind: no se renderizan.
- Curvas: pasa en \`easing\` exactamente la función que indica cada elemento (\`Easing.bezier(...)\` o la función escrita). Para los resortes, define una vez:
\`\`\`ts
const resorte = (t: number, z: number, w: number) => {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
};
\`\`\`
- Entradas: \`k = interpolate(frame, [ini * fps, (ini + dura) * fps], [0, 1], { easing: curva, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })\`; cada propiedad va de su valor de partida a su valor normal según \`k\` (los resortes pueden pasarse de 1: está bien, es el rebote).
- **Salidas**: son la entrada al revés en el tiempo: \`k = interpolate(frame, [(fin - dura) * fps, fin * fps], [1, 0], { easing: (p) => 1 - curva(1 - p), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })\`.
- Usa \`translate\`, \`scale\`, \`rotate\` y \`opacity\` como propiedades separadas (no un \`transform\` armado a mano) y \`filter: 'blur(…px)'\` para los desenfoques.
- Letras: carga cada fuente con \`loadFont\` de \`@remotion/google-fonts/<Fuente>\`, solo con los grosores usados. Para animar por letra o palabra, parte el texto en \`<span style={{display: 'inline-block'}}>\` (los espacios con \`whiteSpace: 'pre'\`).
- Capas: el orden del JSX ES el orden de capas (lo que va después queda encima). Respeta la sección 3 y el orden de los elementos de cada gráfico.
- Cámara: un solo contenedor \`<AbsoluteFill>\` con video, B-rolls, gráficos y textos dentro, al que se le aplican \`scale\` y \`transformOrigin\` del zoom. La capa 2 y las transiciones van FUERA de ese contenedor.
- Formas y sombras con CSS (\`borderRadius\`, \`boxShadow\`, \`backdropFilter\` para el cristal, \`linear-gradient\`/\`radial-gradient\`); líneas, flechas e íconos con SVG en línea.
- Al terminar: abre Remotion Studio y revisa cada momento de la cronología (sección 4) cuadro a cuadro; compara cada gráfico con su referencia en un cuadro donde ya esté todo quieto.

## 7. Lista final de control
- [ ] Cada elemento entra y sale en su cuadro exacto (sección 4).
- [ ] Cada gráfico tiene TODOS los elementos de su sección A (cuéntalos) y se ve igual a su referencia.
- [ ] Lo que se anima (secciones B) no se ve antes de su entrada.
- [ ] El orden de capas es el de la sección 3: nada queda tapado ni encima de lo que no debe.
- [ ] Desenfoques, sombras, tamaños y colores con los valores indicados.
- [ ] ${modo==='video'?'El video original no se recortó ni cambió de velocidad.':modo==='voz'?'Todo va sincronizado con la voz.':'El video dura exactamente lo indicado.'}
`;
  const la=Object.keys(aud),lb=Object.keys(brs);
  brs.__fichas=fichasB;
  return m.replace('%%NB%%',String(lb.length)).replace('%%BROLLS%%',lb.map(n=>`\`broll/${n}\``).join(', ')+' (cópialos a `public/`; si no vienen en el .zip, el usuario te los pasa aparte)').replace('%%AUDIOS%%',la.length?la.map(n=>`\`${n}\``).join(', ')+' (cópialos a `public/`).':'no hay audios.');
}

/** .zip con GUIA-DE-EDICION.md, las referencias y los audios. */
export async function zipPrompt(P,sinBrolls=false){
  const refs={},aud={},brs={},txt=promptCompleto(P,refs,aud,brs),enc=new TextEncoder(),fl=[{name:'guia-de-edicion/GUIA-DE-EDICION.md',data:enc.encode(txt)}];
  for(const [nm,id] of Object.entries(refs)){const a=ASSET[id];if(a&&a.blob)fl.push({name:'guia-de-edicion/referencias/'+nm,data:new Uint8Array(await a.blob.arrayBuffer())});}
  let na=0;
  for(const [nm,id] of Object.entries(aud)){const a=ASSET[id];if(a&&a.blob){fl.push({name:'guia-de-edicion/audio/'+nm,data:new Uint8Array(await a.blob.arrayBuffer())});na++;}}
  const fichas=brs.__fichas||[];delete brs.__fichas;
  if(fichas.length)fl.push({name:'guia-de-edicion/broll/LISTA-DE-BROLLS.json',data:enc.encode(JSON.stringify({como_reconocer:'nombre; si no, duración + resolución + peso; para estar seguro, huella = 16 primeras cifras hex del SHA-256 de (primer MiB + último MiB + peso en bytes como texto)',brolls:fichas},null,2)+'\n')});
  if(!sinBrolls)for(const [nm,id] of Object.entries(brs)){const a=ASSET[id];if(a&&a.blob){fl.push({name:'guia-de-edicion/broll/'+nm,data:new Uint8Array(await a.blob.arrayBuffer())});na++;}}
  return {zip:makeZip(fl),n:Object.keys(refs).length,na};
}
