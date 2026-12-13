// «Prompt completo»: la línea de tiempo es un PLANO, no el video final.
// Este documento convierte cada pieza (tiempos, curvas, animaciones, posiciones, estilos) en un encargo exacto
// para que otra IA haga el video profesional desde cero. Las imágenes van solo como referencia visual.
import {LANES,EFXN,ANIM_LAB} from '../../engine/motor.js';
import {ASSET} from '../../store/archivos';
import {trDesc,txStyleMd,makeZip} from './exportar.js';

const PCTYPES={casilla:'Casilla',texto:'Texto',flecha:'Flecha',linea:'Línea',imagen:'Imagen',icono:'Ícono',boton:'Botón',fondo:'Fondo',calendario:'Calendario',grafico:'Gráfico',objeto:'Objeto'};
const f2=x=>(+x||0).toFixed(2).replace(/\.?0+$/,'')||'0';
const r1=x=>Math.round((+x||0)*10)/10;
const pc=x=>Math.round((+x||0)*1000)/10;

/* curvas: nombre de la app → definición exacta */
const CURVA={
  out:'suave al final — cubic-bezier(0.33, 1, 0.68, 1) (ease-out cúbica: 1 − (1 − p)³)',
  in:'suave al inicio — cubic-bezier(0.32, 0, 0.67, 0) (p³)',
  inout:'suave en ambos — cubic-bezier(0.65, 0, 0.35, 1)',
  linear:'lineal',
  spring:'rebote — 1 − e^(−7p)·cos(11p)',
  c1:'cubic-bezier(0.56, 0.13, 0.28, 0.84)',c2:'cubic-bezier(0.33, 0.1, 0.09, 1)',c3:'cubic-bezier(0.64, 0, 0.53, 1)',
  c4:'cubic-bezier(0, 0.4, 0.17, 1)',c5:'cubic-bezier(0.56, 0, 1, 0.31)',c6:'cubic-bezier(0.33, 0, 0.13, 1)',
  s1:'resorte suave (amortiguación 0.59, frecuencia 8.46)',s2:'resorte con rebote (amortiguación 0.456, frecuencia 8.61)',
  expo:'frenado largo — cubic-bezier(0.16, 1, 0.3, 1) (1 − 2^(−10p))',quint:'frenado fuerte — cubic-bezier(0.22, 1, 0.36, 1) (1 − (1 − p)⁵)',
  spr:'rebote suave (resorte)',
};
const curva=(ez,bz)=>ez==='bez'&&bz?`personalizada — cubic-bezier(${bz.join(', ')})`:(CURVA[ez||'out']||CURVA.out);

/* entrada / salida básica, explicada */
function mov(tipo,ds,entrada){
  const d=ds==null?80:ds;
  const T={fade:'solo opacidad 0 → 1',up:`sube ${d} px (llega desde abajo) con opacidad 0 → 1`,down:`baja ${d} px (llega desde arriba) con opacidad 0 → 1`,
    left:`se mueve ${d} px hacia la izquierda (llega desde la derecha) con opacidad 0 → 1`,right:`se mueve ${d} px hacia la derecha (llega desde la izquierda) con opacidad 0 → 1`,
    pop:'escala 0.6 → 1 con opacidad (rebote si la curva lo tiene)',zoom:'escala 1.4 → 1 con opacidad 0 → 1',type:'letra a letra (máquina de escribir)',words:'palabra a palabra'};
  if(!tipo||tipo==='none')return 'ninguna (corte seco)';
  const s=T[tipo]||ANIM_LAB[tipo]||tipo;
  return entrada?s:s.replace('0 → 1','1 → 0').replace('llega desde','se va hacia el lado contrario de').replace('0.6 → 1','1 → 0.6').replace('1.4 → 1','1 → 1.4');
}
function entradaSalida(L,abs0,abs1){
  const a=[];
  const ai=L.ai||'none',ao=L.ao||'none';
  a.push(`- Entrada: ${mov(ai,L.ds,true)}${ai!=='none'?` · dura ${f2(L.ad==null?.5:L.ad)} s (${f2(abs0)} → ${f2(abs0+(L.ad==null?.5:L.ad))} s) · curva ${curva(L.ez,L.bz)}`:''}`);
  a.push(`- Salida: ${mov(ao,L.ds,false)}${ao!=='none'?` · dura ${f2(L.od==null?.4:L.od)} s (${f2(abs1-(L.od==null?.4:L.od))} → ${f2(abs1)} s) · misma curva`:''}`);
  return a.join('\n')+'\n';
}

/* animaciones de la biblioteca: en palabras + parámetros exactos */
function estado(f){const a=[];if(!f)return '';
  if(f.x)a.push(`x ${f.x>0?'+':''}${f.x}`);if(f.y)a.push(`y ${f.y>0?'+':''}${f.y}`);if(f.sc!=null&&f.sc!==1)a.push(`escala ${f.sc}`);
  if(f.sx!=null&&f.sx!==1)a.push(`escala X ${f.sx}`);if(f.sy!=null&&f.sy!==1)a.push(`escala Y ${f.sy}`);if(f.o!=null&&f.o!==1)a.push(`opacidad ${f.o}`);if(f.bl)a.push(`desenfoque ${f.bl}`);
  return a.join(', ');}
function fxEnPalabras(fx,texto){
  if(!fx)return '';
  const a=[];
  if(texto){const u={char:'letra por letra',word:'palabra por palabra',line:'línea por línea',all:'todo junto'}[fx.u||'char']||fx.u;a.push(`se anima ${u}${fx.st?`, ${f2(fx.st)} s entre cada una`:''}`);}
  if(fx.dl)a.push(`espera ${f2(fx.dl)} s antes de empezar`);
  a.push(`cada parte tarda ${f2(fx.d||.4)} s con curva ${fx.spr?'de resorte':curva(fx.ez)}`);
  const e0=estado(fx.f);if(e0)a.push(`parte desde: ${e0} (x/y en ${texto?'em (tamaño de letra)':'fracción del tamaño de la pieza'}) y llega a su estado normal`);
  if(fx.wash)a.push(`lavado de color ${fx.wash.c==='avg'?'con su color medio':`degradado ${fx.wash.c1} → ${fx.wash.c2}`} que se va en ${f2(fx.wash.d||.4)} s`);
  if(fx.draw)a.push('la línea se DIBUJA de punta a punta'+(fx.dot?' con un punto en la punta que avanza':''));
  if(fx.zm)a.push(`después hace un zoom lento de escala ${fx.zm[0]} a ${fx.zm[1]}`);
  if(fx.ex&&fx.ex.d>0)a.push(`salida propia de ${f2(fx.ex.d)} s hacia: ${estado(fx.ex.f)||'desaparecer'}`);
  return a.join('; ');
}

/* posición en el video: píxeles desde el CENTRO del cuadro y porcentaje desde arriba a la izquierda */
const pos=(P,x,y)=>`centro en x ${r1(x)} px, y ${r1(y)} px desde el centro del video (${pc((x+P.w/2)/P.w)}% desde la izquierda, ${pc((y+P.h/2)/P.h)}% desde arriba)`;

function laneOn(P,k){return !(P.lanes[k]&&P.lanes[k].off);}

/** El documento-encargo. `refs` recibe los archivos de referencia (nombre → id del archivo). */
export function promptCompleto(P,refs={}){
  const fps=P.fps||30,fr=t=>Math.round(t*fps);
  const clips=P.clips.filter(c=>laneOn(P,c.lane)&&c.lane!=='vid').slice().sort((a,b)=>a.ts-b.ts);
  const libDe=(lista,id)=>(P.lib[lista]||[]).find(x=>x.id===id);
  /* nombres cortos para citar cada elemento */
  const ids=new Map(),cuenta={};
  const SIG={txt:'T',frm:'F',zoom:'Z',trn:'TR',efx:'E',sfx:'S',mus:'M'};
  for(const c of clips){cuenta[c.lane]=(cuenta[c.lane]||0)+1;ids.set(c.id,SIG[c.lane]+cuenta[c.lane]);}
  const usadas=new Map();
  const ref=(nombre,assetId)=>{if(assetId&&ASSET[assetId]){refs[nombre]=assetId;return `referencias/${nombre}`;}return '';};

  let m=`# Encargo: video profesional

## Cómo leer este documento (importante)
- Este documento sale de una LÍNEA DE TIEMPO que se usó como PLANO. Lo que se ve ahí (frames, recortes, zooms, transiciones) son GUÍAS, no material final.
- Tu trabajo: hacer el video final desde cero, limpio y profesional (en Remotion: componentes de React, textos reales, formas y líneas en vectores).
- NO uses los recortes ni los frames como imagen final. Las imágenes de \`referencias/\` son solo para que veas cómo es cada cosa (forma, colores, textos que lleva dentro). Recrea cada objeto con código, igual en aspecto pero nítido.
- Los NÚMEROS MANDAN: tiempos, duraciones, curvas, posiciones, tamaños, colores y orden de aparición son exactos. Respétalos al cuadro.
- Lo que este documento no diga (por ejemplo sombras finas o el pulido de una transición), decídelo con criterio profesional y de forma coherente en todo el video.
- Cada elemento tiene un nombre corto (T1, F1, F1.2, Z1…) para poder citarlo.

## Formato
- ${P.w} × ${P.h} px · ${fps} cuadros por segundo · duración ${f2(P.dur)} s (${fr(P.dur)} cuadros). Cuadro = segundos × ${fps}.
${(()=>{const fin=Math.max(0,...clips.map(c=>c.te));return fin<P.dur-0.5?`- El último elemento termina en ${f2(fin)} s; el resto (hasta ${f2(P.dur)} s) queda libre.\n`:'';})()}- Posiciones: x/y en píxeles desde el CENTRO del cuadro (derecha y abajo son positivos), y además en % desde arriba a la izquierda.
${P.video&&P.video.name?`- Video de base: «${P.video.name}» (va debajo de todo${laneOn(P,'vid')?'':', en silencio'}).\n`:'- No hay video de base: el fondo lo decides tú según el estilo del encargo (o negro).\n'}`;

  /* ---------- cronología ---------- */
  const ev=[];
  for(const c of clips){
    const id=ids.get(c.id);
    if(c.lane==='txt')ev.push([c.ts,`${id} entra el texto «${String(c.text).replace(/\n/g,' / ').slice(0,60)}»`],[c.te,`${id} sale`]);
    else if(c.lane==='frm'){
      ev.push([c.ts,`${id} entra el frame «${(ASSET[c.a]||{}).name||'frame'}»${c.pcs&&c.pcs.length?` (${c.pcs.length} objetos que se animan por separado)`:''}`]);
      (c.pcs||[]).forEach((p,i)=>ev.push([c.ts+(p.dl||0),`${id}.${i+1} entra ${(PCTYPES[p.tp]||'objeto').toLowerCase()} «${p.nm}»`]));
      ev.push([c.te,`${id} sale`]);
    }
    else if(c.lane==='zoom')ev.push([c.ts,c.zt==='cut'?`${id} corte de plano a ×${c.z1}`:`${id} zoom ×${c.z0} → ×${c.z1} (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='trn')ev.push([c.ts,`${id} transición (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='efx')ev.push([c.ts,`${id} efecto ${c.nm||EFXN[c.type]||''} (hasta ${f2(c.te)} s)`]);
    else if(c.lane==='sfx')ev.push([c.ts,`${id} sonido «${(ASSET[c.a]||{}).name||'sonido'}»`]);
    else if(c.lane==='mus')ev.push([c.ts,`${id} empieza la música «${(ASSET[c.a]||{}).name||'música'}» (hasta ${f2(c.te)} s)`]);
  }
  ev.sort((a,b)=>a[0]-b[0]);
  m+=`\n## Cronología (todo en orden)\n| Segundo | Cuadro | Qué pasa |\n|---|---|---|\n`+ev.map(([t,s])=>`| ${f2(t)} | ${fr(t)} | ${s} |`).join('\n')+'\n';

  /* ---------- detalle ---------- */
  m+='\n## Cada elemento con sus números\n';
  const durante=(c)=>{const z=clips.filter(o=>o!==c&&(o.lane==='zoom'||o.lane==='trn'||o.lane==='efx')&&o.ts<c.te&&o.te>c.ts).map(o=>ids.get(o.id));return z.length?`- Al mismo tiempo: ${z.join(', ')}\n`:'';};
  for(const ln of LANES){
    const list=clips.filter(c=>c.lane===ln.k);if(!list.length)continue;
    m+=`\n### ${ln.n}\n`;
    for(const c of list){
      const id=ids.get(c.id),t=`${f2(c.ts)} → ${f2(c.te)} s (cuadros ${fr(c.ts)} → ${fr(c.te)}, dura ${f2(c.te-c.ts)} s)`;
      if(c.lane==='txt'){
        const la=c.anim&&libDe('txtAnim',c.anim);if(la)usadas.set(la.id,la);
        m+=`\n#### ${id} · texto «${String(c.text).replace(/\n/g,' / ')}»\n- Tiempo: ${t}\n- Letra: ${c.font}, grosor ${c.weight}, ${c.size} px, espaciado ${c.ls||0} px, interlineado ${c.lh||1.1}, color ${c.color}, alineado ${({left:'a la izquierda',right:'a la derecha',center:'al centro'})[c.align]||'al centro'}\n- Posición: ${pos(P,c.x||0,c.y||0)} · escala ${c.s??1} · opacidad ${c.o??1}\n${txStyleMd(c).replace(/ Ver txCont en src\/Video\.tsx\./,'')}`;
        if(Array.isArray(c.ln)&&c.ln.length>1){const w=String(c.text).split(/\s+/).filter(Boolean);let k=0;m+='- Va en varias líneas:\n'+c.ln.map((q,i)=>{const s=w.slice(k,k+q.n).join(' ');k+=q.n;return `  - Línea ${i+1} «${s}»: ${q.size} px, grosor ${q.weight}${q.color?`, color ${q.color}`:''}, desplazada x ${q.x}, y ${q.y} px del centro del texto`;}).join('\n')+'\n';}
        m+=la?`- Animación «${la.name}»${la.note?` (${la.note})`:''}: ${fxEnPalabras(la.fx,true)}\n`+entradaSalida({...c,ai:'none'},c.ts,c.te):entradaSalida(c,c.ts,c.te);
        m+=durante(c);
      }else if(c.lane==='frm'){
        const a=ASSET[c.a]||{},w=c.w??P.w,h=a.w&&a.h?w*a.h/a.w:P.h,s=c.s??1;
        const la=c.anim&&libDe('frmAnim',c.anim);if(la)usadas.set(la.id,la);
        const rf=ref(`${id}-frame${/\.jpe?g$/i.test(a.name||'')?'.jpg':'.png'}`,c.a);
        m+=`\n#### ${id} · frame «${a.name||'frame'}»\n- Tiempo: ${t}\n- Referencia: ${rf?`\`${rf}\``:'(sin imagen)'} — el frame entero tal como lo diseñó el usuario.\n- Ocupa ${r1(w*s)} × ${r1(h*s)} px · ${pos(P,c.x||0,c.y||0)} · opacidad ${c.o??1}\n`;
        m+=la?`- Animación del frame «${la.name}»${la.note?` (${la.note})`:''}: ${fxEnPalabras(la.fx,false)}\n`:entradaSalida(c,c.ts,c.te);
        m+=durante(c);
        if(c.pcs&&c.pcs.length){
          m+=c.pm==='only'?`- Se usan SOLO los objetos de abajo. El resto del frame (por ejemplo una persona o una foto) era solo referencia: NO va.\n`:`- El frame va completo y quieto; los objetos de abajo se animan cada uno por su lado (al principio no se ven).\n`;
          const x0=(c.x||0)-w*s/2,y0=(c.y||0)-h*s/2;
          c.pcs.forEach((p,i)=>{
            const pid=`${id}.${i+1}`,cx=x0+(p.bb[0]+p.bb[2]/2)*w*s,cy=y0+(p.bb[1]+p.bb[3]/2)*h*s;
            const lp=p.anim&&libDe(p.tp==='texto'?'txtAnim':'frmAnim',p.anim);if(lp)usadas.set(lp.id,lp);
            const rfp=p.kind==='img'?ref(`${pid}-${String(p.nm||'pieza').replace(/[^a-z0-9áéíóúñ]+/gi,'-').slice(0,30)}.png`,p.a):'';
            const abs0=c.ts+(p.dl||0);
            m+=`\n##### ${pid} · ${(PCTYPES[p.tp]||'Objeto').toLowerCase()} «${p.nm}»\n`;
            if(p.desc)m+=`- Cómo es: ${p.desc}\n`;
            if(p.kind==='svg'){
              const sc=w*s/((a.w)||w)/* px de la imagen → px del video */,todos=(p.lp||[]).map(q=>[r1(x0+q[0]*sc),r1(y0+q[1]*sc)]);
              const paso=Math.max(1,Math.ceil((todos.length-1)/11)),pts=todos.filter((q,i)=>i%paso===0||i===todos.length-1);
              const mm=/stroke="([^"]+)" stroke-width="([0-9.]+)"/.exec(p.svg||'');
              m+=`- Es una línea${/polygon/.test(p.svg||'')?' con punta de flecha':''}: color ${mm?mm[1]:'?'}, grosor ${mm?r1(+mm[2]*sc):'?'} px, extremos redondeados. Recórrela por estos puntos (px desde el centro del video, en orden, curva suave que pasa por ellos): ${pts.map(q=>`(${q[0]}, ${q[1]})`).join(' → ')}\n`;
            }else{
              m+=`- Ocupa ${r1(p.bb[2]*w*s)} × ${r1(p.bb[3]*h*s)} px · ${pos(P,cx,cy)}${p.cr&&p.cr.r?` · esquinas redondeadas (≈${r1(p.cr.r*w*s/((a.w)||w))} px)`:''}${p.avg?` · color medio ${p.avg}`:''}\n- Referencia: ${rfp?`\`${rfp}\``:'(ver el frame)'} (solo para ver cómo es; recréalo)\n`;
            }
            m+=`- Aparece a los ${f2(abs0)} s del video (cuadro ${fr(abs0)}), ${f2(p.dl||0)} s después de que empieza ${id}\n`;
            m+=lp?`- Animación «${lp.name}»${lp.note?` (${lp.note})`:''}: ${fxEnPalabras(lp.fx,p.tp==='texto')}\n`+entradaSalida({...p,ai:'none'},abs0,c.te):entradaSalida({...p,ad:p.ad},abs0,c.te);
            if(p.o!=null&&p.o!==1)m+=`- Opacidad ${p.o}\n`;
          });
        }
      }else if(c.lane==='zoom'){
        m+=c.zt==='cut'
          ?`\n#### ${id} · corte de plano ×${c.z1}\n- En ${f2(c.ts)} s (cuadro ${fr(c.ts)}) pasa DE GOLPE a escala ×${c.z1} con foco en ${c.fx}% / ${c.fy}% (desde el centro). Se mantiene hasta el siguiente zoom o corte.\n- Agranda TODO (video, frames, textos), no las transiciones ni los efectos de color.\n`
          :`\n#### ${id} · zoom ×${c.z0} → ×${c.z1}\n- Tiempo: ${t}\n- Foco: ${c.fx}% / ${c.fy}% desde el centro (x, y) · curva ${curva(c.ez,c.bz)} · ${c.hold===false?'al terminar vuelve a ×1':'al terminar se queda en ×'+c.z1}\n- Agranda TODO (video, frames, textos), no las transiciones ni los efectos de color.\n`;
      }else if(c.lane==='trn'){
        const e=c.style&&libDe('trn',c.style);
        m+=`\n#### ${id} · transición${e?` «${e.name}»`:''}\n- Tiempo: ${t}\n`+(e&&e.fx?trDesc(e.fx).replace(/ Ver [^\n]*src\/Video\.tsx\./g,''):`- ${({dip:'fundido a color y vuelta',flash:'flash blanco',fadeIn:'aparece desde color',fadeOut:'se va a color',wipe:'cortina'})[c.type]||c.type} · color ${c.color}${c.type==='wipe'?' · dirección '+c.dir:''}\n`)+(e&&e.note?`- Nota del usuario: ${e.note}\n`:'');
      }else if(c.lane==='efx'){
        m+=c.ly&&c.ly.length
          ?`\n#### ${id} · efecto «${c.nm||'efecto'}»\n- Tiempo: ${t} · aparece en ${c.fi||0} s y se quita en ${c.fo||0} s (suave)\n- Capas: ${c.ly.map(L=>EFXN[L.t]||L.t).join(' + ')}\n- Valores exactos: \`${JSON.stringify(c.ly)}\`\n`
          :`\n#### ${id} · efecto ${EFXN[c.type]||c.type||''}\n- Tiempo: ${t} · aparece en ${c.fi||0} s y se quita en ${c.fo||0} s\n`;
      }else{
        const a=ASSET[c.a]||{};
        m+=`\n#### ${id} · ${c.lane==='sfx'?'sonido':'música'} «${a.name||''}»\n- Tiempo: ${t} · volumen ${c.vol??1}${c.lane==='mus'?` · entra suave en ${c.fi??1} s y sale suave en ${c.fo??1} s`:''}${c.from?` · empieza en el segundo ${c.from} del audio`:''}\n- El archivo lo pone el usuario en \`public/\` con el nombre «${a.name||''}».\n`;
      }
    }
  }

  /* ---------- animaciones usadas: parámetros exactos ---------- */
  if(usadas.size){
    m+=`\n## Animaciones de la biblioteca (definidas por el usuario)\nSon el estilo de movimiento del video. Recréalas igual: los valores van entre paréntesis.\n`;
    for(const e of usadas.values())m+=`\n- **${e.name}**${e.note?` — ${e.note}`:''}\n  - Parámetros: \`${JSON.stringify(e.fx||{})}\`\n`;
    m+=`  - Claves: d = duración (s) · st = separación entre letras/palabras (s) · dl = espera (s) · ez = curva · f = estado de partida (x, y, escala sc/sx/sy, opacidad o, desenfoque bl) · ex = salida propia · ox/oy = punto de giro/escala · wash = lavado de color · draw = se dibuja · zm = zoom lento [de, a].\n`;
  }

  m+=`\n## Lo que hay que entregar
1. Un proyecto de Remotion que haga este video, ${P.w}×${P.h}, ${fps} fps, ${fr(P.dur)} cuadros.
2. Un componente por elemento (T1, F1.2, Z1…) con sus tiempos en cuadros y sus curvas exactas.
3. Textos con su tipografía real (Google Fonts) y objetos de los frames hechos con código, iguales a sus referencias pero nítidos.
4. Antes de terminar: revisa cuadro a cuadro que cada cosa entra y sale en el segundo indicado.
`;
  return m;
}

/** .zip con PROMPT.md y las imágenes de referencia. */
export async function zipPrompt(P){
  const refs={},txt=promptCompleto(P,refs),enc=new TextEncoder(),fl=[{name:'encargo-video/PROMPT.md',data:enc.encode(txt)}];
  for(const [nm,id] of Object.entries(refs)){const a=ASSET[id];if(a&&a.blob)fl.push({name:'encargo-video/referencias/'+nm,data:new Uint8Array(await a.blob.arrayBuffer())});}
  return {zip:makeZip(fl),n:Object.keys(refs).length};
}
