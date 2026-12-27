/* Exportar para Remotion: copiado tal cual del artefacto (líneas 3187–3565 de referencia/artefacto-linea-de-tiempo.html).
   Cambios mínimos: P y ASSET llegan de la app, las imágenes son blobs (se pasan a data URL antes) y
   las funciones de animación se copian desde el archivo del motor. */
/* eslint-disable */
import MOTOR_RAW from '../../engine/motor.js?raw';
import {LANES,EFXN,SYS_FONTS,FONT_W} from '../../engine/motor.js';
import {ASSET} from '../../store/archivos';

const MOTOR_TXT=MOTOR_RAW.replace(/\nexport \{[^}]*\};?\s*$/,'\n');
let P=null;
const laneOn=k=>!(P.lanes[k]&&P.lanes[k].off);
const LIBMAP={frm:['frmAnim','anim'],trn:['trn','style'],txt:['txtAnim','anim']};
const PCTYPES={casilla:'Casilla',texto:'Texto',flecha:'Flecha',linea:'Línea',imagen:'Imagen',icono:'Ícono',boton:'Botón',fondo:'Fondo',calendario:'Calendario',grafico:'Gráfico',objeto:'Objeto'};
const DURL=new Map();
const du=a=>(a&&(/^data:/.test(a.url||'')?a.url:DURL.get(a)))||'';
/** Antes de exportar: guarda el proyecto y pasa las imágenes a data URL. */
export async function prepararExport(proyecto){
  P=proyecto;
  for(const a of Object.values(ASSET)){
    if(a.kind!=='png'||DURL.has(a)||!a.blob)continue;
    DURL.set(a,await new Promise(res=>{const r=new FileReader();r.onload=()=>res(String(r.result));r.onerror=()=>res('');r.readAsDataURL(a.blob);}));
  }
}

const crcT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=crcT[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
export function makeZip(files){
  const enc=new TextEncoder(),parts=[],cd=[];let off=0;
  for(const f of files){
    const nm=enc.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    const h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);
    h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);h.setUint16(26,nm.length,true);
    parts.push(new Uint8Array(h.buffer),nm,f.data);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);
    c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
    cd.push(new Uint8Array(c.buffer),nm);
    off+=30+nm.length+sz;
  }
  const cdSize=cd.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cdSize,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/zip'});
}
const b64u8=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};


export async function saveBlob(blob,name){
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),5000);return true;
}
const TSX_VIDEO=`// @ts-nocheck
import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig, delayRender, continueRender} from 'remotion';
import {PROJECT} from './data';

// ---- Animaciones: son EXACTAMENTE las mismas funciones que usa la línea de tiempo ----
/*ANIM*/

const FAM = (f) => (f === 'Helvetica Neue' ? "'Helvetica Neue',Helvetica,Arial,sans-serif" : "'" + f + "',sans-serif");

const useFonts = () => {
  const [handle] = React.useState(() => (PROJECT.fontsUrl ? delayRender('Cargando tipografias') : null));
  React.useEffect(() => {
    if (handle === null) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = PROJECT.fontsUrl;
    const done = () => continueRender(handle);
    link.onload = () => Promise.all(PROJECT.fontLoads.map((f) => document.fonts.load(f))).then(done, done);
    link.onerror = done;
    document.head.appendChild(link);
  }, [handle]);
};

const pcZ = (p) => (p.kind === 'svg' ? 200 : Math.round((1 - Math.min(1, Math.max(0, p.bb[2] * p.bb[3]))) * 100));

const drawSvg = (p, dr, dot) => {
  if (dr == null || dr < 0) return p.svg;
  let s = p.svg.replace('<path ', '<path pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="' + (1 - dr).toFixed(4) + '" ');
  if (dr < 0.98) s = s.split('<polygon ').join('<polygon opacity="0" ');
  if (dot && dr < 1) {
    const tip = lineTip(p.lp, dr);
    const m = /stroke="([^"]+)" stroke-width="([0-9.]+)"/.exec(p.svg);
    if (tip) s += '<circle cx="' + tip[0] + '" cy="' + tip[1] + '" r="' + ((m ? +m[2] : 3) * 1.7).toFixed(1) + '" fill="' + (m ? m[1] : '#888') + '"/>';
  }
  return s;
};

const FrameParts = ({L, t}) => {
  const st = animState(L, t, PROJECT.duration);
  if (!st.vis) return null;
  const sc = L.s || 1;
  const baseSrc = L.fileBase ? staticFile(L.fileBase) : L.srcBase;
  return (
    <div style={{
      position: 'absolute', left: '50%', top: '50%', transformOrigin: '0 0', width: L.w, height: L.w * L.ratio,
      transform: 'translate(' + (L.x + st.dx) + 'px,' + (L.y + st.dy) + 'px) scale(' + (L.s * st.sc) + ') translate(-50%,-50%)',
      opacity: Math.min(1, Math.max(0, (L.o == null ? 1 : L.o) * st.o)),
    }}>
      {L.pm !== 'only' && baseSrc ? <Img src={baseSrc} style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%'}} /> : null}
      {[...L.pcs].sort((a, b) => pcZ(a) - pcZ(b)).map((p) => {
        const hpx = L.w * L.ratio * p.bb[3];
        const tw = p.tfx ? txfxWhole({...p.tfx, dl: 0}, t, L.ts + (p.dl || 0), L.te) : null;
        const wpx = L.w * p.bb[2] * sc;
        const of = !tw && p.ofx ? objfx(p.ofx, t, L.ts + (p.dl || 0), L.te) : null;
        const ps: any = tw ? (tw.vis ? {vis: true, o: tw.o, dx: tw.x * hpx, dy: tw.y * hpx, sc: tw.sc, bl: tw.bl * hpx} : {vis: false})
          : of ? (of.vis ? {vis: true, o: of.o, dx: of.x * wpx, dy: of.y * hpx * sc, sc: 1, sx: of.sx, sy: of.sy, ox: of.ox, oy: of.oy, bl: of.bl * hpx * sc, w: of.w, dr: of.dr} : {vis: false})
          : animState({ts: L.ts + (p.dl || 0), te: L.te, ai: p.ai, ad: p.ad, ao: p.ao, od: p.od, ez: p.ez, bz: p.bz, ds: p.ds}, t, PROJECT.duration);
        if (!ps.vis) return null;
        if (tw || of) {
          const be = animState({ts: L.ts + (p.dl || 0), te: L.te, ai: 'none', ad: p.ad, ao: p.ao, od: p.od, ez: p.ez, bz: p.bz, ds: p.ds}, t, PROJECT.duration);
          if (!be.vis) return null;
          ps.o *= be.o; ps.dx += be.dx; ps.dy += be.dy;
          if (ps.sx != null) { ps.sx *= be.sc; ps.sy *= be.sc; } else ps.sc *= be.sc;
        }
        const box = {
          position: 'absolute', left: p.bb[0] * 100 + '%', top: p.bb[1] * 100 + '%', width: p.bb[2] * 100 + '%', height: p.bb[3] * 100 + '%',
          transformOrigin: (ps.ox == null ? 50 : ps.ox * 100) + '% ' + (ps.oy == null ? 50 : ps.oy * 100) + '%',
          transform: 'translate(' + (ps.dx / sc) + 'px,' + (ps.dy / sc) + 'px) scale(' + (ps.sx == null ? ps.sc : ps.sx) + ',' + (ps.sy == null ? ps.sc : ps.sy) + ')',
          clipPath: p.kind !== 'svg' && ps.dr >= 0 && ps.dr < 1 ? 'inset(0 ' + ((1 - ps.dr) * 100).toFixed(2) + '% 0 0)' : undefined,
          opacity: Math.min(1, Math.max(0, (p.o == null ? 1 : p.o) * ps.o)),
          filter: ps.bl > 0.3 ? 'blur(' + (ps.bl / sc).toFixed(1) + 'px)' : undefined,
        };
        return p.kind === 'svg' ? (
          <div key={p.id} style={box}>
            <svg viewBox={p.vb.join(' ')} preserveAspectRatio="none" style={{display: 'block', width: '100%', height: '100%', overflow: 'visible'}}
              dangerouslySetInnerHTML={{__html: drawSvg(p, ps.dr, p.ofx && p.ofx.dot)}} />
          </div>
        ) : (
          <div key={p.id} style={box}>
            <Img src={p.file ? staticFile(p.file) : p.src} style={{display: 'block', width: '100%', height: '100%'}} />
            {ps.w > 0.002 && p.ofx && p.ofx.wash ? (
              <div style={{position: 'absolute', inset: 0, opacity: ps.w,
                background: p.ofx.wash.c === 'avg' ? (p.avg || '#888') : 'linear-gradient(135deg,' + p.ofx.wash.c1 + ',' + p.ofx.wash.c2 + ')',
                WebkitMaskImage: 'url(' + (p.file ? staticFile(p.file) : p.src) + ')', maskImage: 'url(' + (p.file ? staticFile(p.file) : p.src) + ')',
                WebkitMaskSize: '100% 100%', maskSize: '100% 100%'}} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

// B-roll: imagen o video ENCIMA del video principal. Escala 1 = entero dentro del cuadro (base = ese ancho en px).
const Broll = ({L, t, fps, filter}) => {
  const W = L.base * (L.s || 1), H = W * L.ratio;
  const st = {position: 'absolute', left: PROJECT.width / 2 - W / 2 + (L.x || 0), top: PROJECT.height / 2 - H / 2 + (L.y || 0), width: W, height: H, filter: filter};
  const src = L.file ? staticFile(L.file) : L.src;
  if (!src) return null;
  if (L.kind !== 'video') return t >= L.ts && t < L.te ? <Img src={src} style={st} /> : null;
  return (
    <Sequence from={Math.round(L.ts * fps)} durationInFrames={Math.max(1, Math.round((L.te - L.ts) * fps))} premountFor={fps}>
      <OffthreadVideo src={src} trimBefore={Math.round((L.from || 0) * fps)} volume={L.vol == null ? 1 : L.vol} style={st} />
    </Sequence>
  );
};

const Node = ({L, t}) => {
  if (L.lane === 'frm' && L.pcs && L.pcs.length) return <FrameParts L={L} t={t} />;
  const st = animState(L, t, PROJECT.duration);
  if (!st.vis) return null;
  const base = {
    position: 'absolute', left: '50%', top: '50%', transformOrigin: '0 0', width: 'max-content',
    transform: 'translate(' + (L.x + st.dx) + 'px,' + (L.y + st.dy) + 'px) scale(' + (L.s * st.sc) + ') translate(-50%,-50%)',
    opacity: Math.min(1, Math.max(0, (L.o == null ? 1 : L.o) * st.o)),
  };
  if (L.lane === 'txt' && L.ln) {
    return (
      <div style={{...base, whiteSpace: 'pre', fontFamily: FAM(L.font), fontSize: L.size, fontWeight: L.weight,
        letterSpacing: L.ls, lineHeight: L.lh || 1.1, ...txObj(txCont(L, L.color || '#ffffff', 2))}}
        dangerouslySetInnerHTML={{__html: txLayoutHtml(L, L.tfx || null, t)}} />
    );
  }
  if (L.lane === 'txt' && L.tfx) {
    return (
      <div style={{...base, whiteSpace: 'pre', fontFamily: FAM(L.font), fontSize: L.size, fontWeight: L.weight,
        textAlign: L.align, letterSpacing: L.ls, lineHeight: L.lh || 1.1, ...txObj(txCont(L, L.color || '#ffffff', 1))}}
        dangerouslySetInnerHTML={{__html: txLayers(L, L.color || '#ffffff') ? txLeaf(txfxHtml(L.tfx, L.text, t, L.ts, L.te, L.lh || 1.1), txCss(txFillP(L, L.color || '#ffffff'))) : txfxHtml(L.tfx, L.text, t, L.ts, L.te, L.lh || 1.1)}} />
    );
  }
  if (L.lane === 'txt') {
    const cut = cutIndex(L.text, st.rv, revealMode(L));
    return (
      <div style={{...base, whiteSpace: 'pre', fontFamily: FAM(L.font), fontSize: L.size, fontWeight: L.weight,
        textAlign: L.align, letterSpacing: L.ls, lineHeight: L.lh || 1.1, ...txObj(txCont(L, L.color || '#ffffff', 0))}}
        {...(txLayers(L, L.color || '#ffffff') ? {dangerouslySetInnerHTML: {__html: txPlainHtml(L, cut)}} : {children: <>{L.text.slice(0, cut)}<span style={{opacity: 0}}>{L.text.slice(cut)}</span></>})} />
    );
  }
  return <Img src={L.file ? staticFile(L.file) : L.src} style={{...base, width: L.w}} />;
};

const TrCanvas: React.FC<{fx: any; p: number; el: number}> = ({fx, p, el}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const {width, height} = useVideoConfig();
  useLayoutEffect(() => {
    const cv = ref.current;
    if (cv) trfxPaint(cv.getContext('2d'), width, height, fx, p, el);
  }, [fx, p, el, width, height]);
  return <canvas ref={ref} width={width} height={height} style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', mixBlendMode: trfxBlend(fx) as any}} />;
};

export const Video = () => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const t = frame / fps;
  useFonts();
  const C = PROJECT.clips;
  const z = zoomAt(C.filter((c) => c.lane === 'zoom'), t);
  let tr = null;
  for (const c of C) {
    if (c.lane === 'trn') { const r = trnState(c, t); if (r) { tr = r; break; } }
  }
  const V = PROJECT.video;
  const E = efxAt(C.filter((c) => c.lane === 'efx'), t);
  const EC = efxCss(E, t);
  const VF = ((E.f || '') + (tr && tr.fx && trfxBright(tr.fx, tr.p) !== 1 ? ' brightness(' + trfxBright(tr.fx, tr.p).toFixed(3) + ')' : '') + (tr && tr.fx && trfxBlur(tr.fx, tr.p) > 0 ? ' blur(' + (trfxBlur(tr.fx, tr.p) * width).toFixed(1) + 'px)' : '')).trim() || 'none';
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%',
        transformOrigin: (50 + z.fx) + '% ' + (50 + z.fy) + '%', transform: 'scale(' + z.z + ')'}}>
        {V.on ? (
          <OffthreadVideo src={staticFile('video.mp4')} volume={V.mute ? 0 : 1}
            style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: 'cover',
              filter: VF, transform: E.sc > 1 ? 'scale(' + E.sc + ')' : undefined}} />
        ) : null}
        {C.filter((c) => c.lane === 'brl').map((c) => <Broll key={c.id} L={c} t={t} fps={fps} filter={VF} />)}
      </div>
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', ...EC.vig}} />
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'overlay', ...EC.tmp}} />
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'overlay', ...EC.grain}} />
      {EC.ov.map((st, i) => <div key={i} style={st} />)}
      {/* el zoom y los cortes agrandan TODO: video, frames, motions y textos */}
      <div style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%',
        transformOrigin: (50 + z.fx) + '% ' + (50 + z.fy) + '%', transform: 'scale(' + z.z + ')'}}>
        {C.filter((c) => c.lane === 'frm').map((c) => <Node key={c.id} L={c} t={t} />)}
        {C.filter((c) => c.lane === 'txt').map((c) => <Node key={c.id} L={c} t={t} />)}
      </div>
      {tr && tr.fx ? <TrCanvas fx={tr.fx} p={tr.p} el={tr.el} /> : tr ? (
        <div style={{position: 'absolute', background: tr.color, opacity: tr.op,
          left: (tr.l || 0) * 100 + '%', top: (tr.t || 0) * 100 + '%',
          width: (tr.w == null ? 1 : tr.w) * 100 + '%', height: (tr.h == null ? 1 : tr.h) * 100 + '%'}} />
      ) : null}
      {C.filter((c) => c.lane === 'sfx' || c.lane === 'mus').map((c) => (
        <Sequence key={c.id} from={Math.round(c.ts * fps)} durationInFrames={Math.max(1, Math.round((c.te - c.ts) * fps))}>
          <Audio src={staticFile(c.file)} trimBefore={Math.round((c.from || 0) * fps)} volume={(f) => audVol(c, c.ts + f / fps)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
`;
export function trDesc(f){
  const d=fmtS(f.d),k=f.k;
  if(k==='glow')return `- Capa de luz encima del video (modo de mezcla "screen", color rgb(150,72,125)) + desenfoque del video. p = 0→1 en ${d} s.\n- La luz es una banda horizontal suave (alto ≈ 30 % del video) cuyo centro va de arriba hacia abajo: centro = 2.2·(p − 0.42) del alto; aparece en el primer 45 % y se apaga en el último 15 %.\n- Desenfoque del video: máximo 1.2 % del ancho, entre p = 0.35 y 0.95 (pico cerca de p = 0.65).\n- El corte entre tus dos clips debe quedar cerca de p = 0.7. Ver trfxPaint y trfxBlur en src/Video.tsx.\n`;
  if(k==='wflash')return `- Capa blanca encima del video + desenfoque del video. p = 0→1 en ${d} s.\n- Blanco: sube de 0 a 73 % en el primer 23 % (muy rápido) y baja suave: 73 %·(1 − s)^2.6, con s = (p − 0.23)/0.77.\n- Además el video se sobreexpone: brillo ×1.4 en p = 0.23, hasta ×1.5 justo después, y vuelve a ×1 como 1 + 0.5·(1 − s)^0.9 (las luces se queman).\n- Desenfoque: hasta 0.4 % del ancho en p = 0.23 y baja como (1 − s)².\n- El corte entre tus dos clips va justo al inicio (p = 0). Ver trfxPaint y trfxBlur en src/Video.tsx.\n`;
  if(k==='flash')return `- Capa encima del video, muy rápida (${d} s). Rojo = rgb(221,35,61).\n- p 0→0.25: se tiñe de rojo (0 → 90 %). 0.25→0.45: rojo sólido. 0.45→0.7: blanco en 24 franjas horizontales con bordes irregulares (se ve rojo al costado). 0.7→1: las franjas (blancas o rojas, corridas a los lados) desaparecen al azar (glitch, 24 cambios por segundo).\n- El corte entre tus dos clips debe quedar cerca de p = 0.7. Ver trfxPaint en src/Video.tsx.\n`;
  return `- Es una capa ENCIMA del video (no cambia de clip). ${k==='pix'?'Cuadritos blancos y grises (lado = lado corto del video ÷ 14) que parpadean al azar unas 15 veces por segundo':'Puntos blancos en cuadrícula (separación = lado corto del video ÷ 40, diámetro máximo 46 % de la separación), más chicos hacia adentro del anillo'}.\n- Movimiento (p = 0→1 en ${d} s; R = media diagonal): borde de afuera = R·(p/0.46)^0.55 (sale de pantalla en el 46 % del tiempo); hueco de adentro = 1.02·R·p^0.55. Ver trfxPaint en src/Video.tsx.\n`;
}
export function txStyleMd(c){
  const a=[];
  if(c.fill==='grad')a.push(`degradado ${c.color} → ${c.g2||'#888888'} a ${c.ga==null?180:c.ga}°`);
  if(c.tex&&c.tex!=='none')a.push('textura '+(c.tex==='grano'?'de grano':'con brillo arriba'));
  if(+c.stw>0)a.push(`contorno ${c.stw}px ${c.stc||'#000000'}`);
  if(+c.shx||+c.shy)a.push(`sombra desplazada ${+c.shx||0}px, ${+c.shy||0}px, desenfoque ${+c.shadow||0}px, ${c.shadowColor||'#000000'} al ${Math.round((c.sho==null?1:c.sho)*100)} %`);
  if(c.bxon==='1')a.push(`caja de fondo ${c.bg||'#000000'} al ${Math.round((c.bga==null?.85:c.bga)*100)} %, margen ${c.bgp==null?.25:c.bgp} em, esquinas ${c.bgr||0}px`);
  if(c.it==='1')a.push('cursiva');if(c.up==='1')a.push('todo en mayúsculas');
  if(c.ln&&c.ln.some(q=>q.color))a.push('colores por línea: '+c.ln.map((q,i)=>`línea ${i+1} ${q.color||c.color}`).join(', '));
  return a.length?`- Estilo: ${a.join(' · ')}. Ver txCont en src/Video.tsx.\n`:'';
}
function fmtS(x){return (+x).toFixed(2).replace(/\.?0+$/,'')||'0';}
export function buildRemotion(inline){
  const D=P.dur,fps=P.fps||30;
  const clips=JSON.parse(JSON.stringify(P.clips.filter(c=>laneOn(c.lane)))).sort((a,b)=>a.ts-b.ts);
  const bin=[];let n=0;const cnt={sfx:0,mus:0,brl:0},yaB={};
  for(const c of clips){
    if(c.lane==='trn'){const e=(P.lib.trn||[]).find(x=>x.id===c.style&&x.fx);if(e){c.trfx=e.fx;c.te=+(c.ts+e.fx.d).toFixed(2);}}
    if(c.lane==='txt'){const e=(P.lib.txtAnim||[]).find(x=>x.id===c.anim&&x.fx);if(e){c.tfx=e.fx;c.ai='none';}if(!(c.ln&&c.ln.length>1))delete c.ln;}
    if(c.lane==='frm'){
      const a=ASSET[c.a];if(!a)continue;
      const m=/^data:image\/(png|jpeg|webp|gif);base64,(.*)$/.exec(du(a));
      const hasP=c.pcs&&c.pcs.length;
      if(hasP){
        n++;c.ratio=a.h/a.w;
        const put=(as,nm)=>{const mm=/^data:image\/(png|jpeg|webp|gif);base64,(.*)$/.exec(du(as));if(!mm)return {};if(inline)return {src:du(as)};bin.push({name:'public/'+nm,data:b64u8(mm[2])});return {file:nm};};
        if(c.pm!=='only'){const r=put(ASSET[c.ab]||a,`frame-${n}-fondo.png`);if(r.file)c.fileBase=r.file;if(r.src)c.srcBase=r.src;}
        c.pcs=c.pcs.map((p,k)=>{const q=Object.assign({},p);delete q.er;delete q.hit;
          if(q.kind==='img'){const r=put(ASSET[q.a],`frame-${n}-pieza-${k+1}.png`);Object.assign(q,r);}
          delete q.cr;q.tipo=PCTYPES[q.tp]||'Objeto';if(q.tp==='texto'){const te2=(P.lib.txtAnim||[]).find(x=>x.id===q.anim&&x.fx);if(te2){q.tfx=te2.fx;q.ai='none';}}else{const oe=(P.lib.frmAnim||[]).find(x=>x.id===q.anim&&x.fx);if(oe){q.ofx=oe.fx;q.animName=oe.name;q.ai='none';}}const le=(P.lib.frmAnim||[]).find(x=>x.id===q.anim);if(le){q.animName=le.name;q.animNote=le.note||'';}
          delete q.a;return q;});
      }else if(inline&&du(a))c.src=du(a);
      else if(m){n++;const ext=m[1]==='jpeg'?'jpg':m[1],nm=`frame-${n}.${ext}`;bin.push({name:'public/'+nm,data:b64u8(m[2])});c.file=nm;}
      c.asset=a.name;delete c.ab;
    }else if(c.lane==='brl'){
      const a=ASSET[c.a];if(!a||!a.w||!a.h)continue;
      const ext=((a.name||'').split('.').pop()||(a.kind==='video'?'mp4':'png')).toLowerCase().replace(/[^a-z0-9]/g,'')||(a.kind==='video'?'mp4':'png');
      c.kind=a.kind==='video'?'video':'imagen';c.base=Math.round(Math.min(P.w,P.h*a.w/a.h)*100)/100;c.ratio=a.h/a.w;
      const nuevo=!yaB[c.a];if(nuevo)yaB[c.a]=`broll-${++cnt.brl}.${ext}`;
      c.file=yaB[c.a];c.asset=a.name;if(a.hu)c.huella=a.hu;if(a.bytes)c.bytes=a.bytes;
      if(inline&&a.kind!=='video'&&du(a)){c.src=du(a);delete c.file;}
      else if(nuevo&&a.blob&&!inline)bin.push({name:'public/'+c.file,blob:a.blob});
    }else if(c.lane==='sfx'||c.lane==='mus'){
      const a=ASSET[c.a];if(!a)continue;
      cnt[c.lane]++;const ext=((a.name||'').split('.').pop()||'mp3').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp3';
      c.file=`${c.lane==='sfx'?'sfx':'musica'}-${cnt[c.lane]}.${ext}`;c.asset=a.name;
      if(a.blob&&!inline)bin.push({name:'public/'+c.file,blob:a.blob});
    }
    delete c.a;
    const lm=LIBMAP[c.lane];
    if(lm){const f=lm[1],en=(P.lib[lm[0]]||[]).find(x=>x.id===c[f]);delete c[f];if(en){c[f==='anim'?'animName':'styleName']=en.name;if(en.note)c[f==='anim'?'animNote':'styleNote']=en.note;}}
  }
  const tx=clips.filter(c=>c.lane==='txt');
  const fams=[...new Set(tx.map(l=>l.font))].filter(f=>!SYS_FONTS[f]);
  const fontsUrl=fams.length?'https://fonts.googleapis.com/css2?'+fams.map(f=>'family='+f.replace(/ /g,'+')+(FONT_W[f]||'')).join('&')+'&display=swap':'';
  const fontLoads=[...new Set(tx.filter(l=>!SYS_FONTS[l.font]).map(l=>`${l.weight} 40px "${l.font}"`))];
  const proj={width:P.w,height:P.h,fps,duration:D,fontsUrl,fontLoads,video:{on:!!P.video.name,name:P.video.name||'',mute:!laneOn('vid')},library:(()=>{const L=JSON.parse(JSON.stringify(P.lib));if(L.efx)L.efx=L.efx.map(x=>({id:x.id,name:x.name,ly:x.ly,fi:x.fi,fo:x.fo}));return L;})(),clips};
  const out=[];const add=(name,text)=>out.push({name,text});
  add('package.json',JSON.stringify({name:'linea-de-tiempo-remotion',version:'1.0.0',private:true,
    scripts:{studio:'remotion studio src/index.ts',render:'remotion render src/index.ts Main out/video.mp4',still:'remotion still src/index.ts Main out/frame.png --frame=30'},
    dependencies:{'@remotion/cli':'4.0.548',react:'^18.3.1','react-dom':'^18.3.1',remotion:'4.0.548'},
    devDependencies:{'@types/react':'^18.3.0',typescript:'^5.5.0'}},null,2)+'\n');
  add('tsconfig.json',JSON.stringify({compilerOptions:{target:'ES2018',module:'ESNext',moduleResolution:'Bundler',jsx:'react-jsx',strict:false,skipLibCheck:true,esModuleInterop:true,lib:['ES2019','DOM']},include:['src']},null,2)+'\n');
  add('remotion.config.ts',"import {Config} from '@remotion/cli/config';\n\nConfig.setVideoImageFormat('jpeg');\nConfig.setOverwriteOutput(true);\n");
  add('src/index.ts',"import {registerRoot} from 'remotion';\nimport {RemotionRoot} from './Root';\n\nregisterRoot(RemotionRoot);\n");
  add('src/Root.tsx',"import React from 'react';\nimport {Composition} from 'remotion';\nimport {Video} from './Video';\nimport {PROJECT} from './data';\n\nexport const RemotionRoot: React.FC = () => (\n  <Composition\n    id=\"Main\"\n    component={Video}\n    durationInFrames={Math.round(PROJECT.duration * PROJECT.fps)}\n    fps={PROJECT.fps}\n    width={PROJECT.width}\n    height={PROJECT.height}\n  />\n);\n");
  add('src/data.ts','// Datos de TODO el video, pieza por pieza (texto, frames, zooms, transiciones, sonidos, música).\n// Los tiempos están en segundos. Puedes editar números y textos directamente aquí.\nexport const PROJECT: any = '+JSON.stringify(proj,null,2)+';\n');
  add('src/Video.tsx',TSX_VIDEO.replace('/*ANIM*/',()=>MOTOR_TXT));
  add('LEEME.md',leeme(proj,inline));
  add('ESTILO.md',estilo(proj));
  if(proj.video.on)add('public/PON-AQUI-TU-VIDEO.txt','Copia aquí tu video y llámalo exactamente: video.mp4\n');
  return {proj,text:out,bin};
}
export function leeme(P_,inline){
  const au=P_.clips.filter((c,i,L)=>c.file&&(c.lane==='sfx'||c.lane==='mus'||c.lane==='brl')&&L.findIndex(o=>o.file===c.file)===i);
  return `# Proyecto Remotion (creado con la Línea de tiempo)

## Cómo empezar
1. Instala Node.js (versión 18 o más nueva) si no lo tienes.
2. Abre una terminal dentro de esta carpeta y escribe:
   - \`npm install\`
   - \`npm run studio\`   → abre el editor de Remotion en el navegador
3. Para sacar el video final: \`npm run render\` (queda en \`out/video.mp4\`).
   Para sacar un solo cuadro de prueba: \`npm run still\`.
${P_.video.on?'\n## Tu video\nCopia tu video dentro de la carpeta `public/` y llámalo `video.mp4`.\n':''}${au.length?`\n## Audios y B-rolls\n${inline?'En este documento NO van los audios. Pon tus archivos en `public/` con estos nombres:':'Ya están en `public/` con estos nombres:'}\n${au.map(c=>`- \`${c.file}\` ← ${c.asset||''}`).join('\n')}\n`:''}${inline?'\n## Imágenes (frames)\nVan incrustadas dentro de `src/data.ts`.\n':''}
## Dónde está cada cosa
- \`src/data.ts\` → todas las piezas: texto, tipografía, tamaño, color, posición, **cuándo aparece y desaparece**, animaciones, zooms, transiciones, sonidos y música.
- \`src/Video.tsx\` → dibuja todo. Las animaciones son las mismas que ves en la línea de tiempo.
- \`ESTILO.md\` → la lista de todo en palabras (para leer rápido o para pasársela a otra persona/IA).

## Notas
- La tipografía **Helvetica Neue** es del sistema de Mac/iPad: en Windows o Linux se verá como Arial. Las demás se descargan de Google Fonts (hace falta internet al renderizar).
- Los tiempos están en segundos. Cuadros = segundos × fps.
- Posiciones X/Y: píxeles desde el **centro** del cuadro (derecha y abajo son positivos).
`;
}
export function estilo(Q){
  const fps=Q.fps,fr=t=>Math.round(t*fps);
  const A={none:'ninguna',fade:'aparecer',up:'sube',down:'baja',left:'hacia la izquierda',right:'hacia la derecha',pop:'pop (rebote)',zoom:'zoom',type:'letra a letra',words:'palabra a palabra'};
  const E={out:'suave',spring:'rebote',linear:'lineal'};
  const TT={dip:'fundido a color',flash:'flash blanco',fadeIn:'aparece desde color',fadeOut:'se va a color',wipe:'cortina'};
  let m=`# Estilo y tiempos del video\n\n- Formato: ${Q.width}×${Q.height} px · ${fps} cuadros por segundo · duración ${fmtS(Q.duration)} s (${fr(Q.duration)} cuadros)\n${Q.video.on?`- Video base: ${Q.video.name||'video.mp4'} (se usa como public/video.mp4)\n`:''}\n`;
  const LL={frmAnim:'Animaciones de frames',trn:'Estilos de transición',txtAnim:'Animaciones de texto'};
  const anyLib=Object.keys(LL).some(k=>(Q.library[k]||[]).length);
  if(anyLib){m+='## Biblioteca (lo que tú definiste)\n';for(const k of Object.keys(LL)){const l=Q.library[k]||[];if(!l.length)continue;m+=`\n**${LL[k]}**\n`;for(const x of l)m+=`- ${x.name}${x.note?' — '+x.note:''}\n`;}m+='\n';}
  const curv={out:'suave al final',in:'suave al inicio',inout:'suave en ambos',linear:'lineal',spring:'rebote'};
  const cv=c=>c.ez==='bez'?`personalizada (${(c.bz||[]).join(', ')})`:(curv[c.ez]||'suave al final');
  const lib=c=>[c.styleName?` · estilo: ${c.styleName}${c.styleNote?' ('+c.styleNote+')':''}`:'',c.animName?` · animación de la biblioteca: ${c.animName}${c.animNote?' ('+c.animNote+')':''}`:''].join('');
  for(const ln of LANES){
    if(ln.k==='vid')continue;
    const list=Q.clips.filter(c=>c.lane===ln.k);
    if(!list.length)continue;
    m+=`## ${ln.n} (${list.length})\n`;
    for(const c of list){
      const t=`${fmtS(c.ts)} s → ${fmtS(c.te)} s (cuadros ${fr(c.ts)} → ${fr(c.te)})`;
      if(ln.k==='txt'){
        m+=`\n### «${String(c.text).replace(/\n/g,' / ')}»\n- Tiempo: ${t}\n- Animación: ${c.animName?c.animName+(c.animNote?' ('+c.animNote+')':''):'ninguna'}\n- Letra: ${c.font} ${c.weight}, ${c.size} px, espaciado ${c.ls}, interlineado ${c.lh}, color ${c.color}${c.shadow>0?`, brillo ${c.shadow}px ${c.shadowColor}`:''}\n- Posición: x ${c.x}, y ${c.y} · escala ${c.s}\n${txStyleMd(c)}`;
      }else if(ln.k==='frm'){
        m+=`\n### Frame ${c.asset||''}\n- Tiempo: ${t}\n- Entrada: ${A[c.ai]||'ninguna'} · Salida: ${A[c.ao]||'ninguna'}${lib(c)}\n- Tamaño: ${c.w} px de ancho · posición x ${c.x}, y ${c.y} · escala ${c.s}${c.file?` · archivo public/${c.file}`:''}\n`;
        if(c.pcs&&c.pcs.length){
          m+=`- Objetos separados (${c.pcs.length}): ${c.pm==='only'?'SOLO se usan estas piezas; el resto de la imagen de referencia NO se usa (por ejemplo la persona).':'el frame se usa completo y el fondo SIEMPRE está visible'+(c.fileBase?` (public/${c.fileBase}: el frame sin los objetos que se animan)`:'')+'; lo que no está en esta lista se queda quieto y solo se animan las piezas.'}\n`;
          for(const p of c.pcs){
            const pc=x=>Math.round(x*1000)/10;
            m+=`  - ${p.tipo||"Objeto"} «${p.nm}» (${p.kind==='svg'?'línea o flecha dibujada en vectores':'recorte de la imagen'}${p.file?`, public/${p.file}`:''}): entra a los ${fmtS(p.dl||0)} s del frame · ${p.animName?`animación de la biblioteca «${p.animName}»`:`entrada ${A[p.ai]||'ninguna'}`} (dura ${fmtS(p.ad)} s) · salida ${A[p.ao]||'ninguna'} (${fmtS(p.od)} s) · está en el frame a ${pc(p.bb[0])}% de la izquierda y ${pc(p.bb[1])}% de arriba, mide ${pc(p.bb[2])}% × ${pc(p.bb[3])}% del frame\n`;
          }
        }
      }else if(ln.k==='zoom'){
        if(c.zt==='cut')m+=`\n### Corte (plano) ×${c.z1}\n- Tiempo: ${t}\n- Cambio BRUSCO de plano: al empezar el video pasa de golpe a escala ×${c.z1} con foco ${c.fx}% / ${c.fy}%, sin animación; se mantiene así (aunque su barra termine antes) hasta que empiece el siguiente zoom o corte\n- Agranda TODO: el video, los frames, los motions y los textos (no las transiciones ni los efectos de color).\n`;
        else m+=`\n### Zoom ×${c.z0} → ×${c.z1}\n- Tiempo: ${t}\n- Foco: ${c.fx}% / ${c.fy}%${((c.fx2!=null&&+c.fx2!==(+c.fx||0))||(c.fy2!=null&&+c.fy2!==(+c.fy||0)))?` → se mueve hasta ${c.fx2??c.fx}% / ${c.fy2??c.fy}% (paneo, escala mínima ×1.15)`:''} · curva: ${cv(c)} · ${c.hold===false?'vuelve al normal al terminar':'se mantiene al terminar'}\n- Agranda TODO: el video, los frames, los motions y los textos (no las transiciones ni los efectos de color).\n`;
      }else if(ln.k==='efx'){
        if(c.ly&&c.ly.length)m+=`\n### Efecto: ${c.nm||'(sin nombre)'}\n- Tiempo: ${t}\n- Capas: ${c.ly.map(L=>EFXN[L.t]||L.t).join(' + ')}\n- Detalle: ${JSON.stringify(c.ly)}\n- Aparece en ${c.fi} s y se quita en ${c.fo} s · se aplica sobre el video\n`;
        else{
        const pr=c.type==='color'?`brillo ${c.br}, contraste ${c.ct}, saturación ${c.sat}, matiz ${c.hue}°, temperatura ${c.tmp} (negativo frío, positivo cálido)`:`intensidad ${c.amt}${c.type==='vig'?`, tamaño ${c.sz}`:''}`;
        m+=`\n### Efecto: ${EFXN[c.type]||c.type||'(sin elegir)'}\n- Tiempo: ${t}\n- ${pr}\n- Aparece en ${c.fi} s y se quita en ${c.fo} s (suave) · solo sobre el video\n`;}
      }else if(ln.k==='trn'){
        if(c.trfx)m+=`\n### Transición: ${({pix:'anillo de píxeles',dots:'anillo de puntos',glow:'luz rosa con desenfoque',flash:'destello rojo y blanco con glitch',wflash:'destello blanco'})[c.trfx.k]||c.trfx.k}${c.styleName?' («'+c.styleName+'»)':''}\n- Tiempo: ${t} · dura ${fmtS(c.trfx.d)} s\n${trDesc(c.trfx)}`;
        else m+=`\n### Transición: ${TT[c.type]||c.type}\n- Tiempo: ${t}\n- Color: ${c.color}${c.type==='wipe'?' · dirección '+c.dir:''}${lib(c)}\n`;
      }else if(ln.k==='brl'){
        m+=`\n### B-roll (${c.kind||'imagen'}) ${c.asset||''}\n- Tiempo: ${t}\n- Encima del video principal (con su mismo zoom y color). Escala ${c.s} (1 = entero dentro del cuadro: ${Math.round(c.base||0)} px de ancho; nunca más chico) · posición x ${c.x}, y ${c.y} px desde el centro${c.kind==='video'?` · volumen ${c.vol==null?1:c.vol}`:''}${c.file?` · archivo public/${c.file}`:''}\n`;
      }else{
        m+=`\n### ${ln.k==='sfx'?'Sonido':'Música'} ${c.asset||''}\n- Tiempo: ${t}\n- Intensidad ${c.vol}${ln.k==='mus'?` · fundido de entrada ${c.fi} s, de salida ${c.fo} s`:''}${lib(c)}${c.from?` · empieza en el segundo ${c.from} del audio`:''}${c.file?` · archivo public/${c.file}`:''}\n`;
      }
    }
    m+='\n';
  }
  return m;
}
export async function zipBlob(){
  const r=buildRemotion(false),enc=new TextEncoder(),fl=[];
  for(const f of r.text)fl.push({name:'linea-de-tiempo-remotion/'+f.name,data:enc.encode(f.text)});
  for(const f of r.bin)fl.push({name:'linea-de-tiempo-remotion/'+f.name,data:f.data||new Uint8Array(await f.blob.arrayBuffer())});
  return makeZip(fl);
}
export function remotionDoc(){
  const r=buildRemotion(true);
  let m=`# Proyecto Remotion — documento completo\n\nCrea una carpeta, y dentro cada archivo de abajo con el nombre y contenido indicados. Después: \`npm install\` y \`npm run studio\`.\n(Si prefieres no copiar a mano, usa el botón del .zip: trae todo ya armado.)\n\n`;
  for(const f of r.text){
    const lang=/\.tsx?$/.test(f.name)?'tsx':/\.json$/.test(f.name)?'json':'md';
    const fence=lang==='md'?'~~~~':'```';
    m+=`\n## 📄 ${f.name}\n\n${fence}${lang}\n${f.text}${f.text.endsWith('\n')?'':'\n'}${fence}\n`;
  }
  return m;
}
