// Piezas de un frame: separar objetos de la imagen y animarlos por separado.
// Copiado del artefacto «Línea de tiempo» (líneas 2440-2834) casi tal cual, para que recorte, trace y borre igual.
// Lo que cambia: los recortes se guardan como archivos de la web (guardarImagen) y la IA es Gemini (ver separarConIA).
import {uid,clamp,animState,txfxWhole,objfx} from '../../engine/motor.js'
import {ASSET,guardarImagen} from '../../store/archivos'
const aBlob=cv=>new Promise(res=>cv.toBlob(b=>res(b),'image/png'));
const PCS_MAX=14;
const PCTYPES={casilla:'Casilla',texto:'Texto',flecha:'Flecha',linea:'Línea',imagen:'Imagen',icono:'Ícono',boton:'Botón',fondo:'Fondo',calendario:'Calendario',grafico:'Gráfico',objeto:'Objeto'};
const normTp=t=>{t=String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  const al={box:'casilla',card:'casilla',tarjeta:'casilla',nodo:'casilla',cuadro:'casilla',panel:'casilla',caja:'casilla',text:'texto',titulo:'texto',arrow:'flecha',line:'linea',conector:'linea',cable:'linea',image:'imagen',foto:'imagen',icon:'icono',button:'boton',background:'fondo',chart:'grafico',grafica:'grafico',calendar:'calendario',fecha:'casilla',input:'casilla',campo:'casilla'};
  t=al[t]||t;return PCTYPES[t]?t:'';};
function guessTp(p,W,H){
  if(p.kind==='svg')return p.head&&p.head!=='none'?'flecha':'linea';
  if(p.bb[2]*p.bb[3]>.3)return 'fondo';
  return 'casilla';
}
const pcTypeName=p=>PCTYPES[p.tp]||'Objeto';
const urlSig=a=>a&&a.url?a.url.length+':'+a.url.slice(-24):'';
const loadImg=u=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('No pude abrir la imagen del frame.'));i.src=u;});
const mkCv=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);return c;};
const hex2=h=>{h=String(h||'').trim();const m=/^#?([0-9a-f]{6})$/i.exec(h)||/^#?([0-9a-f]{3})$/i.exec(h);if(!m)return null;let s=m[1];if(s.length===3)s=s.replace(/./g,'$&$&');return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16));};
const rgb2=a=>'#'+a.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
function rrPath(x,l,t,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));x.beginPath();
  x.moveTo(l+r,t);x.lineTo(l+w-r,t);x.arcTo(l+w,t,l+w,t+r,r);x.lineTo(l+w,t+h-r);x.arcTo(l+w,t+h,l+w-r,t+h,r);
  x.lineTo(l+r,t+h);x.arcTo(l,t+h,l,t+h-r,r);x.lineTo(l,t+r);x.arcTo(l,t,l+r,t,r);x.closePath();
}
/* curva suave que pasa por los puntos (Catmull-Rom → Bézier) */
function smoothD(p){
  if(p.length<2)return '';
  let d='M'+p[0][0].toFixed(1)+' '+p[0][1].toFixed(1);
  if(p.length===2)return d+'L'+p[1][0].toFixed(1)+' '+p[1][1].toFixed(1);
  for(let i=0;i<p.length-1;i++){
    const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],e=p[Math.min(p.length-1,i+2)];
    d+='C'+(b[0]+(c[0]-a[0])/6).toFixed(1)+' '+(b[1]+(c[1]-a[1])/6).toFixed(1)+' '+(c[0]-(e[0]-b[0])/6).toFixed(1)+' '+(c[1]-(e[1]-b[1])/6).toFixed(1)+' '+c[0].toFixed(1)+' '+c[1].toFixed(1);
  }
  return d;
}
function lumArr(d,W,H){const L=new Float32Array(W*H);for(let i=0,j=0;j<L.length;i+=4,j++)L[j]=.299*d[i]+.587*d[i+1]+.114*d[i+2];return L;}
/* ajusta el rectángulo a los bordes reales: busca, en cada lado, el borde más fuerte y más externo */
function edgeSnap(L,W,H,bb){
  let [x0,y0,w,h]=bb;const m=Math.max(6,Math.round(Math.min(W,H)*.022));
  const gx=(x,ya,yb)=>{let s=0,n=0;if(x<1||x>=W-1)return 0;for(let y=Math.max(0,ya);y<Math.min(H,yb);y+=2){s+=Math.abs(L[y*W+x+1]-L[y*W+x-1]);n++;}return n?s/n:0;};
  const gy=(y,xa,xb)=>{let s=0,n=0;if(y<1||y>=H-1)return 0;for(let x=Math.max(0,xa);x<Math.min(W,xb);x+=2){s+=Math.abs(L[(y+1)*W+x]-L[(y-1)*W+x]);n++;}return n?s/n:0;};
  const pick=(lo,hi,f,low)=>{
    const g=[];let mx=0;for(let v=lo;v<=hi;v++){const q=f(v);g.push(q);if(q>mx)mx=q;}
    if(mx<1.1)return null;
    const thr=Math.max(1.1,mx*.08),mid=(lo+hi)/2,cand=[];
    g.forEach((q,i)=>{if(q>=thr&&q>=(g[i-1]||0)&&q>=(g[i+1]||0))cand.push([lo+i,q]);});
    if(!cand.length)return null;
    let best=null,bd=1e9;
    for(const [v,q] of cand){const dd=Math.abs(v-mid)-q/mx*3;if(dd<bd){bd=dd;best=[v,q];}}
    /* si hay otro borde parecido un poco más afuera (por ejemplo el borde blanco grueso de una tarjeta), se usa ese */
    let out=best[0];
    for(const [v,q] of cand)if(q>=best[1]*.4&&(low?v<out:v>out)&&Math.abs(v-best[0])<=9)out=v;
    return out;
  };
  const ya=Math.round(y0+h*.2),yb=Math.round(y0+h*.8),xa=Math.round(x0+w*.2),xb=Math.round(x0+w*.8);
  const l=pick(Math.round(x0-m),Math.round(x0+m),x=>gx(x,ya,yb),true);
  const r=pick(Math.round(x0+w-m),Math.round(x0+w+m),x=>gx(x,ya,yb),false);
  const t=pick(Math.round(y0-m),Math.round(y0+m),y=>gy(y,xa,xb),true);
  const b=pick(Math.round(y0+h-m),Math.round(y0+h+m),y=>gy(y,xa,xb),false);
  let nx=l==null?x0:l,ny=t==null?y0:t,nr=r==null?x0+w:r,nb=b==null?y0+h:b;
  /* los lados que ya tocan el borde de la imagen se quedan en el borde */
  if(x0<3)nx=0;if(y0<3)ny=0;if(x0+w>W-3)nr=W-1;if(y0+h>H-3)nb=H-1;
  if(nr-nx<w*.6||nb-ny<h*.6||nr-nx>w*1.4||nb-ny>h*1.4)return [x0,y0,w,h];
  return [nx,ny,nr-nx+1,nb-ny+1].map(Math.round);
}
/* color del fondo justo afuera de un rectángulo (mediana) y qué tan liso es */
function ringBg(d,W,H,bb){
  const [x,y,w,h]=bb,o=Math.max(10,Math.round(Math.min(W,H)*.012)),xs=[],ys=[];
  const add=(px,py)=>{px=clamp(Math.round(px),0,W-1);py=clamp(Math.round(py),0,H-1);const i=(py*W+px)*4;xs.push([d[i],d[i+1],d[i+2]]);};
  for(let u=x-o;u<=x+w+o;u+=3){add(u,y-o);add(u,y+h+o);}
  for(let v=y-o;v<=y+h+o;v+=3){add(x-o,v);add(x+w+o,v);}
  const med=k=>{const a=xs.map(p=>p[k]).sort((p,q)=>p-q);return a[a.length>>1];};
  const col=[med(0),med(1),med(2)];
  let sd=0;for(const p of xs)sd+=Math.abs(p[0]-col[0])+Math.abs(p[1]-col[1])+Math.abs(p[2]-col[2]);
  return {col:rgb2(col),flat:sd/xs.length/3<14};
}
function bgAlong(d,W,H,pts,off){
  const xs=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];let dx=b[0]-a[0],dy=b[1]-a[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    for(const s of [-off,off]){const px=clamp(Math.round(pts[i][0]-dy*s),0,W-1),py=clamp(Math.round(pts[i][1]+dx*s),0,H-1),k=(py*W+px)*4;xs.push([d[k],d[k+1],d[k+2]]);}
  }
  const med=k=>{const a=xs.map(p=>p[k]).sort((p,q)=>p-q);return a[a.length>>1];};
  return rgb2([med(0),med(1),med(2)]);
}
/* pega cada punto de la línea al trazo real (perpendicular) y mide su grosor */
function lineSnap(d,W,H,pts,col){
  const cc=hex2(col)||[17,17,17],r=Math.max(8,Math.round(W*.007)),tol=120;
  const close=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return 0;const i=(y*W+x)*4;return Math.abs(d[i]-cc[0])+Math.abs(d[i+1]-cc[1])+Math.abs(d[i+2]-cc[2])<tol?1:0;};
  const out=[],ws=[];let hit=0;
  for(let i=0;i<pts.length;i++){
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];let dx=b[0]-a[0],dy=b[1]-a[1];const Ln=Math.hypot(dx,dy)||1;dx/=Ln;dy/=Ln;
    const nx=-dy,ny=dx,[px,py]=pts[i];
    const runs=[];let cur=null;
    for(let s=-r;s<=r;s++){
      let m=0;for(let k=-2;k<=2;k++)m+=close(px+nx*s+dx*k,py+ny*s+dy*k);
      if(m>=3){if(!cur){cur={a:s,b:s};runs.push(cur);}else cur.b=s;}else cur=null;
    }
    if(!runs.length){out.push([px,py]);continue;}
    runs.sort((p,q)=>Math.abs((p.a+p.b)/2)-Math.abs((q.a+q.b)/2));
    const run=runs[0],sh=(run.a+run.b)/2;
    out.push([px+nx*sh,py+ny*sh]);ws.push(run.b-run.a+1);hit++;
  }
  /* los extremos: se mueven a lo largo de la línea hasta donde termina el trazo */
  const lim=r*1.6;
  for(const [i,sg] of [[0,-1],[pts.length-1,1]]){
    const a=pts[i===0?0:i-1],b=pts[i===0?1:i];let dx=b[0]-a[0],dy=b[1]-a[1];const Ln=Math.hypot(dx,dy)||1;dx/=Ln;dy/=Ln;
    const [px,py]=out[i];let s=0;
    if(close(px,py)){while(s<lim&&close(px+dx*sg*(s+1),py+dy*sg*(s+1)))s++;if(s<lim)out[i]=[px+dx*sg*s,py+dy*sg*s];}
  }
  ws.sort((p,q)=>p-q);
  return {pts:out,w:ws.length?ws[ws.length>>1]:0,hit:hit/pts.length};
}
/* sigue el trazo real con un camino de costo mínimo entre los dos extremos (los puntos de Claude solo guían) */
function traceLine(d,W,H,rough,col,wEst){
  const cc=hex2(col)||[17,17,17],tol=100;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const p of rough){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1]);}
  const pad=Math.max(40,Math.round(W*.04));
  x0=Math.max(0,Math.floor(x0-pad));y0=Math.max(0,Math.floor(y0-pad));x1=Math.min(W-1,Math.ceil(x1+pad));y1=Math.min(H-1,Math.ceil(y1+pad));
  const bw=x1-x0+1,bh=y1-y0+1,N=bw*bh;
  if(N<16||N>900000)return null;
  const mk=new Uint8Array(N);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const i=((y+y0)*W+x+x0)*4;mk[y*bw+x]=(Math.abs(d[i]-cc[0])+Math.abs(d[i+1]-cc[1])+Math.abs(d[i+2]-cc[2])<tol)?1:0;}
  const iw=bw+1,ii=new Int32Array(iw*(bh+1));
  for(let y=0;y<bh;y++){let r=0;for(let x=0;x<bw;x++){r+=mk[y*bw+x];ii[(y+1)*iw+x+1]=ii[y*iw+x+1]+r;}}
  /* «fino» = trazo, no relleno. La ventana crece con el grosor de la línea (las flechas gruesas también cuentan como trazo) */
  const R=Math.max(6,Math.round((wEst||0)*1.7)),thin=new Uint8Array(N);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)if(mk[y*bw+x]){
    const ax=Math.max(0,x-R),ay=Math.max(0,y-R),bx=Math.min(bw,x+R+1),by=Math.min(bh,y+R+1);
    const cnt=ii[by*iw+bx]-ii[ay*iw+bx]-ii[by*iw+ax]+ii[ay*iw+ax];
    if(cnt/((bx-ax)*(by-ay))<.42)thin[y*bw+x]=1;
  }
  const dr=new Float32Array(N);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){
    let best=1e9;const px=x+x0,py=y+y0;
    for(let k=0;k<rough.length-1;k++){
      const a=rough[k],b=rough[k+1],vx=b[0]-a[0],vy=b[1]-a[1],L2=vx*vx+vy*vy||1;
      const t=clamp(((px-a[0])*vx+(py-a[1])*vy)/L2,0,1),dx=px-(a[0]+vx*t),dy=py-(a[1]+vy*t),q=dx*dx+dy*dy;
      if(q<best)best=q;
    }
    dr[y*bw+x]=Math.sqrt(best);
  }
  const near=(p)=>{
    const cx=Math.round(p[0]-x0),cy=Math.round(p[1]-y0),Rr=Math.round(W*.03);let bi=-1,bd=1e9;
    for(let y=Math.max(0,cy-Rr);y<=Math.min(bh-1,cy+Rr);y++)for(let x=Math.max(0,cx-Rr);x<=Math.min(bw-1,cx+Rr);x++)if(thin[y*bw+x]){const q=(x-cx)*(x-cx)+(y-cy)*(y-cy);if(q<bd){bd=q;bi=y*bw+x;}}
    return bi;
  };
  const S=near(rough[0]),E=near(rough[rough.length-1]);
  if(S<0||E<0||S===E)return null;
  const dist=new Float32Array(N).fill(1e30),prev=new Int32Array(N).fill(-1),done=new Uint8Array(N);
  const hk=[],hv=[];
  const push=(k,v)=>{let i=hk.length;hk.push(k);hv.push(v);while(i>0){const p=(i-1)>>1;if(hk[p]<=k)break;hk[i]=hk[p];hv[i]=hv[p];i=p;}hk[i]=k;hv[i]=v;};
  const pop=()=>{const k0=hk[0],v0=hv[0],k=hk.pop(),v=hv.pop();if(hk.length){let i=0;for(;;){let c=2*i+1;if(c>=hk.length)break;if(c+1<hk.length&&hk[c+1]<hk[c])c++;if(hk[c]>=k)break;hk[i]=hk[c];hv[i]=hv[c];i=c;}hk[i]=k;hv[i]=v;}return [k0,v0];};
  dist[S]=0;push(0,S);
  const nb=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
  while(hk.length){
    const [dk,u]=pop();if(done[u])continue;done[u]=1;if(u===E)break;
    const ux=u%bw,uy=(u-ux)/bw;
    for(const [ax,ay,l] of nb){
      const vx=ux+ax,vy=uy+ay;if(vx<0||vy<0||vx>=bw||vy>=bh)continue;
      const v=vy*bw+vx;if(done[v])continue;
      const c=l*((thin[v]?1:22)+dr[v]*.05),nd=dk+c;
      if(nd<dist[v]){dist[v]=nd;prev[v]=u;push(nd,v);}
    }
  }
  if(!done[E])return null;
  const path=[];for(let u=E;u>=0;u=prev[u]){path.push(u);if(u===S)break;}
  path.reverse();
  if(dist[E]/path.length>6)return null;
  let pp=path.map(u=>{const x=u%bw;return [x+x0,(u-x)/bw+y0];});
  /* suavizar y espaciar */
  const sm=pp.map((p,i)=>{let sx=0,sy=0,n=0;for(let k=Math.max(0,i-4);k<=Math.min(pp.length-1,i+4);k++){sx+=pp[k][0];sy+=pp[k][1];n++;}return [sx/n,sy/n];});
  sm[0]=pp[0];sm[sm.length-1]=pp[pp.length-1];
  const out=[sm[0]];let acc=0;
  for(let i=1;i<sm.length;i++){acc+=Math.hypot(sm[i][0]-sm[i-1][0],sm[i][1]-sm[i-1][1]);if(acc>=14&&i<sm.length-1){out.push(sm[i]);acc=0;}}
  out.push(sm[sm.length-1]);
  /* grosor: largo de la mancha perpendicular */
  const ws=[];
  for(let i=2;i<sm.length-2;i+=3){
    const a=sm[i-2],b=sm[i+2];let dx=b[0]-a[0],dy=b[1]-a[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    let n=0;for(let s=-8;s<=8;s++){const x=Math.round(sm[i][0]-dy*s)-x0,y=Math.round(sm[i][1]+dx*s)-y0;if(x>=0&&y>=0&&x<bw&&y<bh&&mk[y*bw+x])n++;}
    ws.push(n);
  }
  ws.sort((p,q)=>p-q);
  return {pts:out,w:ws.length?ws[ws.length>>1]:0,hit:1};
}
/* el color real del trazo, medido en la imagen cerca de los puntos de la IA (la IA a veces dice «negro» y es gris oscuro) */
function colorTrazo(d,W,H,pts,colIA){
  const R=Math.max(8,Math.round(Math.min(W,H)*.015)),got=[];
  for(const [px,py] of pts){
    const win=[];
    for(let y=Math.max(0,Math.round(py-R));y<=Math.min(H-1,Math.round(py+R));y+=2)for(let x=Math.max(0,Math.round(px-R));x<=Math.min(W-1,Math.round(px+R));x+=2){const i=(y*W+x)*4;win.push([d[i],d[i+1],d[i+2]]);}
    if(!win.length)continue;
    const med=k=>{const a=win.map(p=>p[k]).sort((p,q)=>p-q);return a[a.length>>1];},bg=[med(0),med(1),med(2)];
    let best=null,bd=60;for(const p of win){const q=Math.abs(p[0]-bg[0])+Math.abs(p[1]-bg[1])+Math.abs(p[2]-bg[2]);if(q>bd){bd=q;best=p;}}
    if(best)got.push(best);
  }
  if(got.length<Math.max(2,pts.length*.4))return colIA;
  const ia=hex2(colIA);
  /* entre los colores encontrados, los más parecidos al que dijo la IA (o los más repetidos si no dijo) */
  if(ia)got.sort((p,q)=>(Math.abs(p[0]-ia[0])+Math.abs(p[1]-ia[1])+Math.abs(p[2]-ia[2]))-(Math.abs(q[0]-ia[0])+Math.abs(q[1]-ia[1])+Math.abs(q[2]-ia[2])));
  const top=got.slice(0,Math.max(2,Math.ceil(got.length*.6)));
  const med=k=>{const a=top.map(p=>p[k]).sort((p,q)=>p-q);return a[a.length>>1];};
  return rgb2([med(0),med(1),med(2)]);
}
/* alarga las puntas del trazo hasta donde de verdad termina (el triángulo de una flecha no es «fino» y el trazado se paraba antes) */
function extendEnds(d,W,H,pts,col,lim){
  if(pts.length<2)return pts;
  const cc=hex2(col)||[17,17,17],tol=120,out=pts.map(p=>p.slice());
  const close=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return false;const i=(y*W+x)*4;return Math.abs(d[i]-cc[0])+Math.abs(d[i+1]-cc[1])+Math.abs(d[i+2]-cc[2])<tol;};
  for(const [i,j] of [[0,Math.min(3,pts.length-1)],[pts.length-1,Math.max(0,pts.length-4)]]){
    const a=out[j],b=out[i];let dx=b[0]-a[0],dy=b[1]-a[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    let s=0;while(s<lim&&close(b[0]+dx*(s+1),b[1]+dy*(s+1)))s++;
    if(s>1)out[i]=[b[0]+dx*s,b[1]+dy*s];
  }
  return out;
}
function lineSvg(pts,col,w,head){
  const hs=Math.max(8,w*4.2),n=pts.length;
  const dir=(p,q)=>{const dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy)||1;return [dx/L,dy/L];};
  let inner=`<path d="${smoothD(pts)}" fill="none" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const tri=(tip,d)=>{
    const bx=tip[0]-d[0]*hs,by=tip[1]-d[1]*hs,nx=-d[1]*hs*.55,ny=d[0]*hs*.55;
    xs.push(bx+nx,bx-nx);ys.push(by+ny,by-ny);
    return `<polygon points="${tip[0].toFixed(1)},${tip[1].toFixed(1)} ${(bx+nx).toFixed(1)},${(by+ny).toFixed(1)} ${(bx-nx).toFixed(1)},${(by-ny).toFixed(1)}" fill="${col}"/>`;
  };
  if(head==='end'||head==='both')inner+=tri(pts[n-1],dir(pts[n-2],pts[n-1]));
  if(head==='start'||head==='both')inner+=tri(pts[0],dir(pts[1],pts[0]));
  const pad=Math.max(w*1.5,3)+2,x0=Math.min(...xs)-pad,y0=Math.min(...ys)-pad,x1=Math.max(...xs)+pad,y1=Math.max(...ys)+pad;
  return {inner,vb:[x0,y0,x1-x0,y1-y0]};
}
function eraseWith(x,er,extra){
  x.save();
  if(er.k==='box'){
    x.fillStyle=er.col;const p=(er.pd||4)+(extra||0);rrPath(x,er.x-p,er.y-p,er.w+2*p,er.h+2*p,er.r+p);x.fill();
  }else{
    x.strokeStyle=er.col;x.lineWidth=er.w+10+(extra||0)*1.5;x.lineCap='round';x.lineJoin='round';
    x.stroke(new Path2D(smoothD(er.pts)));
    /* la punta de la flecha (triángulo) también se borra */
    const P=er.pts,n=P.length;
    if(er.hs&&n>1)for(const par of [er.head==='end'||er.head==='both'?[P[n-1],P[Math.max(0,n-3)]]:null,er.head==='start'||er.head==='both'?[P[0],P[Math.min(n-1,2)]]:null]){
      if(!par)continue;const [tip,prev]=par;let dx=tip[0]-prev[0],dy=tip[1]-prev[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
      x.fillStyle=er.col;x.beginPath();x.arc(tip[0]-dx*er.hs*.2,tip[1]-dy*er.hs*.2,er.hs*1.2+(extra||0),0,Math.PI*2);x.fill();
    }
  }
  x.restore();
}
const pcZ=p=>p.kind==='svg'?200:Math.round((1-clamp(p.bb[2]*p.bb[3],0,1))*100);
/* una pieza grande (por ejemplo el fondo) NO debe llevar dentro lo que se separó aparte: se borra de su recorte */
function pcInside(o,q){
  const a=o.bb,eps=.004;
  if(q.kind==='svg'){const v=q.bb;return v[0]>=a[0]-eps&&v[1]>=a[1]-eps&&v[0]+v[2]<=a[0]+a[2]+eps&&v[1]+v[3]<=a[1]+a[3]+eps;}
  const cx=q.bb[0]+q.bb[2]/2,cy=q.bb[1]+q.bb[3]/2;
  return cx>a[0]&&cx<a[0]+a[2]&&cy>a[1]&&cy<a[1]+a[3]&&q.bb[2]*q.bb[3]<a[2]*a[3]*.9;
}
async function rebuildCrops(c){
  const a=ASSET[c.a];if(!a)return;
  const im=await loadImg(a.url),W=im.naturalWidth,H=im.naturalHeight;
  for(const p of (c.pcs||[])){
    if(p.kind!=='img'||!p.cr)continue;
    const inn=(c.pcs||[]).filter(q=>q!==p&&q.er&&pcInside(p,q));
    let src=im;
    if(inn.length){const t=mkCv(W,H),tx=t.getContext('2d');tx.drawImage(im,0,0);for(const q of inn)eraseWith(tx,q.er,Math.max(12,Math.round(Math.min(W,H)*.018)));src=t;}
    const cr=p.cr,pc=mkCv(cr.w,cr.h),px=pc.getContext('2d');
    rrPath(px,0,0,cr.w,cr.h,cr.r);px.clip();px.drawImage(src,cr.x,cr.y,cr.w,cr.h,0,0,cr.w,cr.h);
    try{const sm=mkCv(16,16),sx2=sm.getContext('2d');sx2.drawImage(pc,0,0,16,16);const dd=sx2.getImageData(0,0,16,16).data;let r=0,g=0,b=0,n=0;for(let k=0;k<dd.length;k+=4)if(dd[k+3]>200){r+=dd[k];g+=dd[k+1];b+=dd[k+2];n++;}if(n)p.avg=rgb2([r/n,g/n,b/n]);}catch(e){}
    p.a=guardarImagen(await aBlob(pc),p.nm,cr.w,cr.h,p.a&&ASSET[p.a]?p.a:undefined);
  }
}
const pcIsBg=p=>p.tp==='fondo'||(p.kind==='img'&&p.bb[2]*p.bb[3]>.45);
async function rebuildAll(c){await rebuildCrops(c);await rebuildBase(c);}
async function rebuildBase(c){
  const a=ASSET[c.a];
  if(!a||c.pm==='only'||!(c.pcs&&c.pcs.length)){c.ab='';return;}
  const im=await loadImg(a.url),W=im.naturalWidth,H=im.naturalHeight,cv=mkCv(W,H),x=cv.getContext('2d');
  x.drawImage(im,0,0);
  for(const p of c.pcs)if(p.er&&!pcIsBg(p))eraseWith(x,p.er);
  c.ab=guardarImagen(await aBlob(cv),'frame sin las piezas',W,H,c.ab&&ASSET[c.ab]?c.ab:undefined);
}
/* ---------- crear las piezas a partir de la lista (de Claude o de un archivo) ---------- */
async function pcsBuild(c,list,suggest){
  const a=ASSET[c.a];if(!a)throw new Error('Este frame no tiene imagen.');
  const im=await loadImg(a.url),W=im.naturalWidth,H=im.naturalHeight,cv=mkCv(W,H),cx=cv.getContext('2d',{willReadFrequently:true});
  cx.drawImage(im,0,0);
  const d=cx.getImageData(0,0,W,H).data,Lm=lumArr(d,W,H),made=[];let flatAll=true;
  const have=(c.pcs||[]).length;
  for(const it of list.slice(0,PCS_MAX)){
    if(!it||typeof it!=='object')continue;
    const kind=it.kind==='line'?'line':'box',tp0=normTp(it.type);
    const nm=String(it.name||PCTYPES[tp0]||'Objeto').slice(0,40);
    const base={id:uid(),nm,tp:tp0,...(it.desc?{desc:String(it.desc).slice(0,400)}:{}),ai:'pop',ad:.45,ao:'none',od:.3,ez:'out',ds:60,o:1,dl:+(.4+.25*(have+made.length)).toFixed(2)};
    if(kind==='box'){
      const b=it.bb;if(!Array.isArray(b)||b.length<4||b.some(v=>!isFinite(+v)))continue;
      let bb=[+b[0]*W,+b[1]*H,+b[2]*W,+b[3]*H].map(Math.round);
      bb[0]=clamp(bb[0],0,W-8);bb[1]=clamp(bb[1],0,H-8);bb[2]=clamp(bb[2],8,W-bb[0]);bb[3]=clamp(bb[3],8,H-bb[1]);
      const sn=edgeSnap(Lm,W,H,bb);
      sn[0]=clamp(sn[0],0,W-8);sn[1]=clamp(sn[1],0,H-8);sn[2]=clamp(sn[2],8,W-sn[0]);sn[3]=clamp(sn[3],8,H-sn[1]);
      const r=Math.round(clamp(+it.radius||0,0,.5)*Math.min(sn[2],sn[3]));
      const rg=ringBg(d,W,H,sn);if(!rg.flat)flatAll=false;
      made.push(Object.assign(base,{kind:'img',a:'',cr:{x:sn[0],y:sn[1],w:sn[2],h:sn[3],r},bb:[sn[0]/W,sn[1]/H,sn[2]/W,sn[3]/H],er:{k:'box',x:sn[0],y:sn[1],w:sn[2],h:sn[3],r,col:rg.col,pd:Math.max(4,Math.round(Math.min(W,H)*.005))}}));
    }else{
      const pts0=(Array.isArray(it.pts)?it.pts:[]).filter(p=>Array.isArray(p)&&isFinite(+p[0])&&isFinite(+p[1])).map(p=>[clamp(+p[0],0,1)*W,clamp(+p[1],0,1)*H]);
      if(pts0.length<2)continue;
      const col=colorTrazo(d,W,H,pts0,hex2(it.col)?(it.col[0]==='#'?it.col:'#'+it.col):'#111111');
      const ls=lineSnap(d,W,H,pts0,col),tr=traceLine(d,W,H,pts0,col,ls.w),sn=tr||ls;
      const w=clamp(sn.w||+it.wd*W||Math.max(2,W*.003),1.5,26),head=['end','start','both'].includes(it.head)?it.head:'none';
      if(tr)sn.pts=extendEnds(d,W,H,sn.pts,col,Math.max(20,w*7));
      const sv=lineSvg(sn.pts,col,w,head);
      const bgc=bgAlong(d,W,H,sn.pts,Math.max(8,w*2+6));
      made.push(Object.assign(base,{kind:'svg',svg:sv.inner,vb:sv.vb.map(v=>+v.toFixed(1)),bb:[sv.vb[0]/W,sv.vb[1]/H,sv.vb[2]/W,sv.vb[3]/H],er:{k:'line',pts:sn.pts,w,col:bgc,head,hs:Math.max(8,w*4.2)},lp:sn.pts.map(q=>[+q[0].toFixed(1),+q[1].toFixed(1)]),hit:+sn.hit.toFixed(2),head}));
    }
  }
  for(const m of made){if(!m.tp)m.tp=guessTp(m,W,H);delete m.head;}
  if(!made.length)return {n:0};
  c.pcs=(c.pcs||[]).concat(made);
  if(c.pm!=='only'&&c.pm!=='full')c.pm=suggest==='only'?'only':'full';
  await rebuildAll(c);
  return {n:made.length,flat:flatAll,mode:c.pm,pcs:made};
}

/* ---------- dibujo: estado de cada pieza en el instante t ---------- */
export function pcStates(c,t,P,ASSET){
  const out=[];
  for(const p of (c.pcs||[])){
    const tf=p.tp==='texto'&&p.anim?(P.lib.txtAnim||[]).find(x=>x.id===p.anim&&x.fx):null;
    let st;
    if(tf){
      const a=ASSET[c.a],hpx=(a&&a.w?c.w*a.h/a.w:P.h)*p.bb[3],r=txfxWhole(Object.assign({},tf.fx,{dl:0}),t,c.ts+(p.dl||0),c.te);
      st=r.vis?{vis:true,o:r.o,dx:r.x*hpx,dy:r.y*hpx,sc:r.sc,bl:r.bl*hpx}:{vis:false,o:0,dx:0,dy:0,sc:1};
    }else{
      const of=p.tp!=='texto'&&p.anim?(P.lib.frmAnim||[]).find(x=>x.id===p.anim&&x.fx):null;
      if(of){
        const a=ASSET[c.a],fh=a&&a.w?c.w*a.h/a.w:P.h,pw=p.bb[2]*c.w,ph=p.bb[3]*fh,sc=c.s||1,r=objfx(of.fx,t,c.ts+(p.dl||0),c.te);
        st=r.vis?{vis:true,o:r.o,dx:r.x*pw*sc,dy:r.y*ph*sc,sc:1,sx:r.sx,sy:r.sy,ox:r.ox,oy:r.oy,bl:r.bl*ph*sc,w:r.w,dr:r.dr,wf:of.fx.wash||null,dot:!!of.fx.dot}:{vis:false,o:0,dx:0,dy:0,sc:1};
      }else st=animState({ts:c.ts+(p.dl||0),te:c.te,ai:p.ai,ad:p.ad,ao:p.ao,od:p.od,ez:p.ez,bz:p.bz,ds:p.ds},t,P.dur);
    }
    if((tf||(p.tp!=='texto'&&p.anim&&(P.lib.frmAnim||[]).some(x=>x.id===p.anim&&x.fx)))&&st.vis){
      /* la entrada la da la biblioteca; la salida del movimiento base se suma */
      const be=animState({ts:c.ts+(p.dl||0),te:c.te,ai:'none',ad:p.ad,ao:p.ao,od:p.od,ez:p.ez,bz:p.bz,ds:p.ds},t,P.dur);
      if(!be.vis)st={vis:false,o:0,dx:0,dy:0,sc:1};
      else{st.o*=be.o;st.dx+=be.dx;st.dy+=be.dy;if(st.sx!=null){st.sx*=be.sc;st.sy*=be.sc;}else st.sc*=be.sc;}
    }
    out.push([p,st]);
  }
  return out;
}
export {rgb2,PCS_MAX,PCTYPES,normTp,guessTp,loadImg,rrPath,smoothD,lineSvg,eraseWith,pcZ,pcInside,rebuildCrops,rebuildBase,rebuildAll,pcsBuild,pcIsBg,hex2};
