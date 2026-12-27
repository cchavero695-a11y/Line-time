/* MOTOR del artefacto «Línea de tiempo», copiado tal cual (líneas 220–1020 de referencia/artefacto-linea-de-tiempo.html).
   Son las mismas funciones puras que el artefacto copia al proyecto de Remotion: NO reescribir, solo copiar. */
/* eslint-disable */
const uid=()=>Math.random().toString(36).slice(2,8);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const sn=v=>Math.round(v*10)/10;
const fmt=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1);};

/* ---- funciones puras: son las MISMAS que se copian al proyecto de Remotion ---- */
function springE(p){if(p>=1)return 1;if(p<=0)return 0;return 1-Math.exp(-7*p)*Math.cos(11*p);}
function bezE(x1,y1,x2,y2,p){
  if(p<=0)return 0;if(p>=1)return 1;
  var lo=0,hi=1,t=p,x,i;
  for(i=0;i<22;i++){
    x=3*(1-t)*(1-t)*t*x1+3*(1-t)*t*t*x2+t*t*t;
    if(x<p)lo=t;else hi=t;
    t=(lo+hi)/2;
  }
  return 3*(1-t)*(1-t)*t*y1+3*(1-t)*t*t*y2+t*t*t;
}
function easeP(name,bz,p){
  p=Math.min(1,Math.max(0,p));
  if(name==='linear')return p;
  if(name==='spring')return springE(p);
  if(name==='in')return p*p*p;
  if(name==='spr')return sprE(p*.9,[.3,15]);
  var BZ={c1:[.56,.13,.28,.84],c2:[.33,.1,.09,1],c3:[.64,0,.53,1],c4:[0,.4,.17,1],c5:[.56,0,1,.31],c6:[.33,0,.13,1]};
  if(BZ[name])return bezE(BZ[name][0],BZ[name][1],BZ[name][2],BZ[name][3],p);
  if(name==='s1')return p>=1?1:sprE(p,[.59,8.46]);
  if(name==='s2')return p>=1?1:sprE(p,[.456,8.61]);
  if(name==='expo')return p>=1?1:1-Math.pow(2,-10*p);
  if(name==='quint')return 1-Math.pow(1-p,5);
  if(name==='inout')return p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
  if(name==='bez'&&bz)return bezE(bz[0],bz[1],bz[2],bz[3],p);
  return 1-Math.pow(1-p,3);
}
function revealMode(L){return (L.ai==='words'||L.ao==='words')?'words':'chars';}
function cutIndex(text,rv,mode){
  text=String(text);
  if(rv>=1)return text.length;
  if(rv<=0)return 0;
  if(mode==='words'){
    var re=/\S+/g,m,ends=[];
    while((m=re.exec(text)))ends.push(m.index+m[0].length);
    if(!ends.length)return 0;
    var n=Math.ceil(rv*ends.length-1e-9);
    return n<=0?0:ends[Math.min(n,ends.length)-1];
  }
  var total=0;
  for(var ch of text)if(ch!=='\n')total++;
  var k=Math.ceil(rv*total-1e-9);
  if(k<=0)return 0;
  var c=0,i=0;
  for(var ch2 of text){if(ch2!=='\n')c++;i+=ch2.length;if(c>=k)return i;}
  return text.length;
}
function animState(L,t,dur){
  var st={vis:true,o:1,dx:0,dy:0,sc:1,rv:1};
  var s=L.ts||0,e=(L.te==null?dur:L.te);
  if(t<s||t>=e){st.vis=false;return st;}
  var ez=function(p){return easeP(L.ez,L.bz,p);};
  var ds=L.ds==null?80:L.ds;
  var apply=function(type,k,dirIn,p){
    var kk=Math.min(1,Math.max(0,k)),d=ds*(1-k),sg=dirIn?1:-1;
    if(type==='fade'){st.o*=kk;}
    else if(type==='up'){st.dy+=sg*d;st.o*=kk;}
    else if(type==='down'){st.dy-=sg*d;st.o*=kk;}
    else if(type==='left'){st.dx+=sg*d;st.o*=kk;}
    else if(type==='right'){st.dx-=sg*d;st.o*=kk;}
    else if(type==='pop'){st.sc*=.6+.4*k;st.o*=Math.min(1,kk*1.5);}
    else if(type==='zoom'){st.sc*=1.4-.4*k;st.o*=kk;}
    else if(type==='type'||type==='words'){st.rv=Math.min(st.rv,p);}
  };
  var ai=L.ai||'none',ad=Math.max(.01,L.ad==null?.5:L.ad);
  if(ai!=='none'){var p1=Math.min(1,Math.max(0,(t-s)/ad));apply(ai,ez(p1),true,p1);}
  var ao=L.ao||'none',od=Math.max(.01,L.od==null?.4:L.od);
  if(ao!=='none'){var p2=Math.min(1,Math.max(0,(e-t)/od));apply(ao,ez(p2),false,p2);}
  return st;
}
/* paneo: si la pieza tiene fx2/fy2, la cámara se MUEVE del foco (fx,fy) al (fx2,fy2) mientras dura.
   Con escala ×1 no hay lugar para moverse (se verían bordes negros), así que un paneo usa al menos ×ZPAN. */
var ZPAN=1.15;
function zPanea(c){return (c.fx2!=null&&+c.fx2!==(+c.fx||0))||(c.fy2!=null&&+c.fy2!==(+c.fy||0));}
function zFin(c){return {z:Math.max(zPanea(c)?ZPAN:1,c.z1),fx:c.fx2!=null?+c.fx2:(c.fx||0),fy:c.fy2!=null?+c.fy2:(c.fy||0)};}
function zoomAt(zs,t){
  var best=null,last=null;
  for(var i=0;i<zs.length;i++){
    var c=zs[i];
    if(t>=c.ts&&t<c.te){
      if(c.zt==='cut')return {z:Math.max(1,c.z1),fx:c.fx||0,fy:c.fy||0};
      var p=(t-c.ts)/Math.max(.01,c.te-c.ts);
      var k=easeP(c.ez,c.bz,p);
      var zm=zPanea(c)?ZPAN:1,f0x=c.fx||0,f0y=c.fy||0,f1=zFin(c);
      return {z:Math.max(zm,Math.max(1,c.z0)+(Math.max(1,c.z1)-Math.max(1,c.z0))*k),fx:f0x+(f1.fx-f0x)*k,fy:f0y+(f1.fy-f0y)*k};
    }
    if(t>=c.te){
      if(!last||c.ts>last.ts)last=c;
      if(c.zt!=='cut'&&c.hold!==false){if(!best||c.te>best.te)best=c;}
    }
  }
  /* un corte dura hasta que empiece otro zoom o corte, sin importar su largo en la línea */
  if(last&&last.zt==='cut')return {z:Math.max(1,last.z1),fx:last.fx||0,fy:last.fy||0};
  if(best)return zFin(best);
  return {z:1,fx:0,fy:0};
}
function trnState(c,t){
  if(c.trfx){var td=c.trfx.d||1.5;if(t<c.ts||t>=c.ts+td)return null;return {fx:c.trfx,p:(t-c.ts)/td,el:t-c.ts};}
  if(t<c.ts||t>=c.te)return null;
  var p=(t-c.ts)/Math.max(.01,c.te-c.ts),col=c.color||'#000000',ty=c.type||'dip';
  if(ty==='dip')return {color:col,op:1-Math.abs(2*p-1)};
  if(ty==='flash')return {color:'#ffffff',op:Math.pow(1-Math.abs(2*p-1),2)};
  if(ty==='fadeIn')return {color:col,op:1-p};
  if(ty==='fadeOut')return {color:col,op:p};
  if(ty==='wipe'){
    var d=c.dir||'r',a,b;
    if(p<.5){a=0;b=p*2;}else{a=(p-.5)*2;b=1-a;}
    var r={color:col,op:1,l:0,t:0,w:1,h:1};
    if(d==='r'){r.l=a;r.w=b;}else if(d==='l'){r.l=1-a-b;r.w=b;}
    else if(d==='d'){r.t=a;r.h=b;}else{r.t=1-a-b;r.h=b;}
    return r;
  }
  return null;
}
function audVol(c,t){
  var v=c.vol==null?1:c.vol,fi=c.fi||0,fo=c.fo||0,k=1;
  if(fi>0)k=Math.min(k,(t-c.ts)/fi);
  if(fo>0)k=Math.min(k,(c.te-t)/fo);
  return Math.max(0,Math.min(1,k))*v;
}

/* ---- animaciones de texto de la biblioteca (por letra / palabra / todo) ---- */
function sprE(tt,sp){
  if(tt<=0)return 0;var z=sp[0],w=sp[1],wd=w*Math.sqrt(1-z*z);
  return 1-Math.exp(-z*w*tt)*(Math.cos(wd*tt)+z*w/wd*Math.sin(wd*tt));
}
function txfxHtml(fx,text,t,ts,te,lh){
  text=String(text);fx=fx||{};
  var H=lh||1.1,u=fx.u||'char',st=fx.st||0,d=fx.d||0,dl=fx.dl||0,ez=fx.ez||'out',f=fx.f||{},ex=fx.ex||null;
  var E=function(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  var cl=function(v){return v<0?0:v>1?1:v;};
  var toks=[],m,re=/(\n)|( +)|([^ \n]+)/g;
  while((m=re.exec(text))){toks.push(m[1]?{k:'n',s:m[1]}:m[2]?{k:'s',s:m[2]}:{k:'w',s:m[3]});}
  var nW=0,nC=0,i,j,k;
  for(i=0;i<toks.length;i++)if(toks[i].k==='w'){toks[i].wi=nW++;toks[i].ci=nC;nC+=toks[i].s.length;}
  var n=u==='word'?nW:u==='char'?nC:1;
  var startOf=function(ix){return ts+dl+ix*st;};
  var inP=function(ix){var s0=startOf(ix);if(t<s0)return -1;if(fx.tw||d<=0)return 1;return cl((t-s0)/d);};
  var exP=function(ix,cnt){if(!ex||!(ex.d>0))return 0;var s0=te-ex.d-(cnt-1-ix)*(ex.st||0);if(t<=s0)return 0;return easeP('in',null,cl((t-s0)/ex.d));};
  var look=function(p,q){
    var e=p<0?0:fx.spr?sprE(p*d,fx.spr):easeP(ez,null,p),o0=f.o==null?1:f.o,ef=ex&&ex.f?ex.f:{};
    var eo=p<0?0:fx.od?easeP('out',null,cl(p*d/fx.od)):Math.min(1,e),eb=p<0?0:fx.bd?easeP('out',null,cl(p*d/fx.bd)):e;
    var r={x:(f.x||0)*(1-e),y:(f.y||0)*(1-e),sc:(f.sc==null?1:f.sc)+(1-(f.sc==null?1:f.sc))*e,bl:Math.max(0,(f.bl||0)*(1-eb)),o:p<0?0:o0+(1-o0)*eo};
    if(q>0){r.x+=(ef.x||0)*q;r.y+=(ef.y||0)*q;r.sc*=1+((ef.sc==null?1:ef.sc)-1)*q;r.bl+=(ef.bl||0)*q;r.o*=1+((ef.o==null?1:ef.o)-1)*q;}
    return r;
  };
  var sty=function(r,blk){
    var a=[];if(blk)a.push('display:inline-block');
    if(r.x||r.y||r.sc!==1)a.push('transform:translate('+r.x.toFixed(3)+'em,'+r.y.toFixed(3)+'em) scale('+r.sc.toFixed(4)+')');
    if(r.bl>.002)a.push('filter:blur('+r.bl.toFixed(3)+'em)');
    if(r.o<.999)a.push('opacity:'+Math.max(0,r.o).toFixed(3));
    return a.join(';');
  };
  var out='',last=-1,lastS=ts,shift=0,CW=fx.cw||.52;
  if(fx.rcs&&u==='word'){for(i=0;i<toks.length;i++)if(toks[i].k==='w'){var pr=inP(toks[i].wi),er=pr<0?0:easeP(ez,null,pr);shift+=(1-er)*(toks[i].s.length+1)*CW/2;}}
  var hidden=function(p){return p<0&&(fx.tw||fx.odo);};
  for(i=0;i<toks.length;i++){
    var tk=toks[i];
    if(tk.k==='n'){out+='\n';continue;}
    if(tk.k==='s'){
      if(fx.rc&&u==='word'){var nx=toks[i+1];if(!nx||nx.k!=='w'||inP(nx.wi)<0)continue;}
      out+=tk.s;continue;
    }
    if(u==='word'){
      var pw=inP(tk.wi);
      if(fx.rc&&pw<0)continue;
      var rw=look(pw,exP(tk.wi,n)),inner='';
      if(fx.sw){
        for(j=0;j<tk.s.length;j++){var s1=startOf(tk.wi)+j*fx.sw,pc=t<s1?0:cl((t-s1)/Math.max(.05,d));var o0=f.o==null?1:f.o;inner+='<span style="opacity:'+(o0+(1-o0)*easeP(ez,null,pc)).toFixed(3)+'">'+E(tk.s[j])+'</span>';}
      }else inner=E(tk.s);
      out+='<span style="'+sty(rw,true)+'">'+inner+'</span>';
      continue;
    }
    if(u==='all'){out+=E(tk.s);continue;}
    for(j=0;j<tk.s.length;j++){
      var ci=tk.ci+j,ch=tk.s[j],pp=inP(ci);
      if(pp>=0){last=ci;lastS=startOf(ci);}
      if(hidden(pp)){out+='<span style="visibility:hidden">'+E(ch)+'</span>';continue;}
      if(fx.odo&&/[0-9]/.test(ch)&&pp>=1){out+=E(ch);continue;}
      if(fx.odo&&/[0-9]/.test(ch)){
        var rk=0;for(k=ci+1;k<text.length;k++)if(/[0-9]/.test(text[k]))rk++;
        var L=Math.min(14,5+rk*2),seq='',tg=+ch,e2=easeP(ez,null,pp<0?0:pp),kk=e2*(L-1);
        for(k=0;k<L;k++){var dg=((tg-(L-1-k))%10+10)%10;seq+='<span style="display:block;height:'+H+'em;line-height:'+H+'em">'+dg+'</span>';}
        var mk='linear-gradient(to bottom,transparent 0%,#000 30%,#000 70%,transparent 100%)';
        out+='<span style="display:inline-block;position:relative;height:'+H+'em;line-height:'+H+'em;vertical-align:top"><span style="visibility:hidden">'+ch+'</span><span style="position:absolute;left:-.5em;right:-.5em;top:'+(-.6*H).toFixed(3)+'em;height:'+(2.2*H).toFixed(3)+'em;overflow:hidden;-webkit-mask-image:'+mk+';mask-image:'+mk+'"><span style="position:absolute;left:0;right:0;top:'+(.6*H).toFixed(3)+'em;text-align:center;transform:translateY('+(-kk*H).toFixed(3)+'em)">'+seq+'</span></span></span>';
        continue;
      }
      if(fx.odo){out+='<span style="opacity:'+cl(pp<0?0:pp*2).toFixed(3)+'">'+E(ch)+'</span>';continue;}
      var rc2=look(pp,exP(ci,n));
      var ss=sty(rc2,true);
      out+=ss?'<span style="'+ss+'">'+E(ch)+'</span>':E(ch);
      if(fx.cur&&pp>=0&&(ci===nC-1||inP(ci+1)<0))out+=txCur(t,lastS,ts+dl+(nC-1)*st);
    }
  }
  if(fx.cur&&last<0)out=txCur(t,ts,ts+dl+(nC-1)*st)+out;
  if(u==='all'){var ra=look(inP(0),exP(0,1));out='<span style="'+sty(ra,true)+'">'+out+'</span>';}
  if(shift>.001)out='<span style="display:inline-block;transform:translateX('+shift.toFixed(3)+'em)">'+out+'</span>';
  if(fx.zm){var zs=fx.zs==='auto'?dl+(n-1)*st+(fx.zg||.3):(fx.zs||0),zd=fx.zd||Math.max(.01,te-ts-zs),zp=fx.zez?easeP(fx.zez,null,cl((t-ts-zs)/zd)):cl((t-ts-zs)/zd),zz=fx.zm[0]+(fx.zm[1]-fx.zm[0])*zp;out='<span style="display:inline-block;transform:scale('+zz.toFixed(4)+')">'+out+'</span>';}
  return out;
}
function txCur(t,lastS,endS){
  var on=t<endS+.15?1:(Math.floor((t-endS)*2.2)%2===0?1:0);
  return '<span style="display:inline-block;width:0;position:relative;vertical-align:baseline"><span style="position:absolute;left:.06em;bottom:-.12em;width:.42em;height:1em;background:currentColor;opacity:'+on+'"></span></span>';
}
/* versión de una sola pieza (para objetos de tipo texto recortados de un frame) */
function txfxWhole(fx,t,ts,te){
  fx=fx||{};var f=fx.f||{},ex=fx.ex||null,d=fx.d||.4,s0=ts+(fx.dl||0);
  if(t<s0)return {vis:false};
  var p=Math.min(1,(t-s0)/Math.max(.01,d)),e=fx.spr?sprE(p*d,fx.spr):easeP(fx.ez||'out',null,p),o0=f.o==null?(fx.tw||fx.odo?0:1):f.o;
  var eo=fx.od?easeP('out',null,Math.min(1,p*d/fx.od)):Math.min(1,e),eb=fx.bd?easeP('out',null,Math.min(1,p*d/fx.bd)):e;
  var r={vis:true,x:(f.x||0)*(1-e),y:(f.y||0)*(1-e),sc:(f.sc==null?1:f.sc)+(1-(f.sc==null?1:f.sc))*e,bl:(f.bl||0)*(1-eb),o:o0+(1-o0)*eo};
  if(ex&&ex.d>0&&t>te-ex.d){var q=easeP('in',null,Math.min(1,(t-(te-ex.d))/ex.d)),ef=ex.f||{};r.x+=(ef.x||0)*q;r.y+=(ef.y||0)*q;r.bl+=(ef.bl||0)*q;r.o*=1+((ef.o==null?1:ef.o)-1)*q;}
  if(fx.zm){var zs=fx.zs==='auto'?(fx.zg||.3)+d*.5:(fx.zs||0),zd=fx.zd||Math.max(.01,te-ts-zs),zq=Math.min(1,Math.max(0,(t-ts-zs)/zd));r.sc*=fx.zm[0]+(fx.zm[1]-fx.zm[0])*(fx.zez?easeP(fx.zez,null,zq):zq);}
  return r;
}


/* ---- animaciones de objetos (casillas, tarjetas, flechas) ---- */
function objfx(fx,t,ts,te){
  fx=fx||{};var f=fx.f||{},d=fx.d||.4,ez=fx.ez||'out',ex=fx.ex||null;
  if(t<ts)return {vis:false};
  var cl=function(v){return v<0?0:v>1?1:v;};
  var e=easeP(ez,null,cl((t-ts)/Math.max(.01,d)));
  var eb=easeP(fx.bez||ez,null,cl((t-ts)/Math.max(.01,fx.bd||d)));
  var eo=easeP('out',null,cl((t-ts)/Math.max(.01,fx.od||d*.6)));
  var sc0=f.sc==null?1:f.sc,sx0=f.sx==null?1:f.sx,sy0=f.sy==null?1:f.sy,o0=f.o==null?1:f.o;
  var sc=sc0+(1-sc0)*e;
  var r={vis:true,x:(f.x||0)*(1-e),y:(f.y||0)*(1-e),sx:sc*(sx0+(1-sx0)*e),sy:sc*(sy0+(1-sy0)*e),bl:(f.bl||0)*(1-eb),o:o0+(1-o0)*eo,
    ox:fx.ox==null?.5:fx.ox,oy:fx.oy==null?.5:fx.oy,w:0,dr:-1};
  if(fx.wash){var wp=cl((t-ts-(fx.wash.dl||0))/Math.max(.01,fx.wash.d||.4));r.w=1-easeP('inout',null,wp);}
  if(fx.draw){r.dr=easeP(ez,null,cl((t-ts)/Math.max(.01,d)));r.sx=r.sy=1;r.o=1;r.bl=0;r.x=r.y=0;}
  if(ex&&ex.d>0&&t>te-ex.d){var q=easeP('in',null,cl((t-(te-ex.d))/ex.d)),ef=ex.f||{};
    r.x+=(ef.x||0)*q;r.y+=(ef.y||0)*q;r.bl+=(ef.bl||0)*q;r.o*=1+((ef.o==null?1:ef.o)-1)*q;var k=1+((ef.sc==null?1:ef.sc)-1)*q;r.sx*=k;r.sy*=k;}
  return r;
}
function lineTip(lp,dr){
  if(!lp||lp.length<2)return null;
  var L=0,i,seg=[];for(i=1;i<lp.length;i++){var l=Math.sqrt(Math.pow(lp[i][0]-lp[i-1][0],2)+Math.pow(lp[i][1]-lp[i-1][1],2));seg.push(l);L+=l;}
  var g=dr*L;for(i=0;i<seg.length;i++){if(g<=seg[i]||i===seg.length-1){var k=seg[i]?Math.min(1,g/seg[i]):0;return [lp[i][0]+(lp[i+1][0]-lp[i][0])*k,lp[i][1]+(lp[i+1][1]-lp[i][1])*k];}g-=seg[i];}
  return lp[lp.length-1];
}


/* ---- texto en varias líneas, cada una con su posición, tamaño y grosor ---- */
function txLines(text,ln){
  var w=String(text).split(/\s+/).filter(function(x){return x;}),out=[],k=0,i;
  for(i=0;i<ln.length;i++){var n=i===ln.length-1?w.length-k:Math.max(0,Math.round(ln[i].n||1));out.push(w.slice(k,k+n).join(' '));k+=n;}
  return out;
}
/* ---- estilo del texto: color, degradado, textura, contorno, sombra, caja ---- */
function txHexA(h,a){
  h=String(h||'#000000').replace('#','');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
  var n=parseInt(h.slice(0,6),16);if(!isFinite(n))n=0;
  return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+(a==null?1:+a)+')';
}
function txShadow(L){
  if(!(L.shadow>0)&&!L.shx&&!L.shy)return '';
  return (+L.shx||0)+'px '+(+L.shy||0)+'px '+(+L.shadow||0)+'px '+txHexA(L.shadowColor||'#000000',L.sho==null?1:L.sho);
}
function txLayers(L,col){
  var gr=L.fill==='grad',tx=L.tex&&L.tex!=='none';
  if(!gr&&!tx)return '';
  var a=[];
  var TX_GRAIN="url('"+"data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22140%22 height=%22140%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%22.85%22 numOctaves=%222%22 stitchTiles=%22stitch%22/%3E%3CfeColorMatrix values=%220 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .38 0%22/%3E%3C/filter%3E%3Crect width=%22140%22 height=%22140%22 filter=%22url(%23n)%22/%3E%3C/svg%3E"+"')";
  if(L.tex==='grano')a.push(TX_GRAIN);
  if(L.tex==='brillo')a.push('linear-gradient(180deg,rgba(255,255,255,.65) 0%,rgba(255,255,255,0) 55%)');
  a.push('linear-gradient('+(L.ga==null?180:+L.ga)+'deg,'+col+','+(gr?(L.g2||'#888888'):col)+')');
  return a.join(',');
}
function txFillP(L,col){
  var ly=txLayers(L,col);if(!ly)return [['color',col]];
  return [['color',col],['background-image',ly],['-webkit-background-clip','text'],['background-clip','text'],['-webkit-text-fill-color','transparent']];
}
/* mode 0: contenedor con el texto adentro (sin animación por partes)
   mode 1: contenedor cuyo texto animado va en hojas (el relleno va en cada hoja con txLeaf)
   mode 2: contenedor de varias líneas (cada línea lleva su propio estilo) */
function txCont(L,col,mode){
  var ly=txLayers(L,col),sh=txShadow(L),bx=mode!==2&&(L.bxon==='1'||L.bxon===1||L.bxon===true)?txHexA(L.bg||'#000000',L.bga==null?.85:L.bga):'';
  var pd=L.bgp==null?.25:+L.bgp;
  var r=[['color',col],['-webkit-text-stroke',(+L.stw>0?(+L.stw)+'px '+(L.stc||'#000000'):'0px transparent')],['paint-order','stroke fill'],
    ['font-style',(L.it==='1'||L.it===1||L.it===true)?'italic':'normal'],['text-transform',(L.up==='1'||L.up===1||L.up===true)?'uppercase':'none'],
    ['padding',bx?pd.toFixed(3)+'em '+(pd*1.5).toFixed(3)+'em':'0'],['border-radius',bx?(+L.bgr||0)+'px':'0']];
  if(mode===2){r.push(['text-shadow','none'],['filter','none'],['background-image','none'],['-webkit-background-clip','border-box'],['background-clip','border-box'],['-webkit-text-fill-color','currentcolor']);return r;}
  var box=bx?'linear-gradient('+bx+','+bx+')':'';
  r.push(['background-image',box||'none'],['-webkit-background-clip','border-box'],['background-clip','border-box'],['-webkit-text-fill-color','currentcolor']);
  if(ly)r.push(['text-shadow','none'],['filter',sh?'drop-shadow('+sh+')':'none']);
  else r.push(['text-shadow',sh||'none'],['filter','none']);
  return r;
}
function txPlainHtml(L,cut){
  var E=function(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  var t=String(L.text),col=L.color||'#ffffff';
  var h=E(t.slice(0,cut))+(cut<t.length?'<span style="opacity:0">'+E(t.slice(cut))+'</span>':'');
  return txLeaf(h,txCss(txFillP(L,col)));
}
function txCss(p){var s='',i;for(i=0;i<p.length;i++)s+=p[i][0]+':'+p[i][1]+';';return s;}
function txObj(p){var o={},i;for(i=0;i<p.length;i++){var k=p[i][0].replace(/^-webkit-/,'Webkit-').replace(/-([a-zA-Z])/g,function(m,c){return c.toUpperCase();});o[k]=p[i][1];}return o;}
function txLeaf(html,css){
  return String(html).replace(/(<[^>]*>)|([^<]+)/g,function(m,tag,txt){return tag?tag:(/\S/.test(txt)?'<span style="'+css+'">'+txt+'</span>':txt);});
}
function txLayoutHtml(L,fx,t){
  var lines=txLines(L.text,L.ln),out='',off=0,i,k;
  var E=function(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  for(i=0;i<lines.length;i++){
    var s=lines[i],q=L.ln[i];if(!s)continue;
    var inner=E(s);
    if(fx){var f2={};for(k in fx)f2[k]=fx[k];f2.dl=(fx.dl||0)+(fx.u==='all'?0:off*(fx.st||0));inner=txfxHtml(f2,s,t,L.ts,L.te,L.lh||1.1);}
    off+=fx&&fx.u==='char'?s.replace(/\s/g,'').length:s.split(/\s+/).length;
    var col=q.color||L.color||'#ffffff';
    if(txLayers(L,col))inner=txLeaf(inner,txCss(txFillP(L,col)));
    out+='<div style="position:absolute;left:'+(q.x||0)+'px;top:'+(q.y||0)+'px;transform:translate(-50%,-50%);font-size:'+(q.size||L.size)+'px;font-weight:'+(q.weight||L.weight)+';white-space:pre;line-height:'+(L.lh||1.1)+';text-align:center;'+txCss(txCont(L,col,1))+'">'+inner+'</div>';
  }
  return '<div style="position:relative;width:0;height:0">'+out+'</div>';
}

function setTxt(c,text,rv,mode){
  text=String(text);
  const i=rv>=1?text.length:cutIndex(text,rv,mode);
  const k=i>=text.length?text:text+'\u0001'+i;
  if(c._k===k)return;
  c._k=k;
  if(i>=text.length){c.textContent=text;return;}
  c.textContent='';
  c.append(document.createTextNode(text.slice(0,i)));
  const sp=document.createElement('span');sp.style.opacity='0';sp.textContent=text.slice(i);c.append(sp);
}

/* ---- datos ---- */
const FONTS={'Helvetica Neue':1,'Inter Tight':1,'Archivo':1,'Hanken Grotesk':1,'Schibsted Grotesk':1,'Instrument Sans':1,'Space Grotesk':1,'Bricolage Grotesque':1,'DM Sans':1,'Poppins':1,'Montserrat':1,'Inter':1,'Anton':1,'Bebas Neue':1,'Playfair Display':1,'Space Mono':1};
const SYS_FONTS={'Helvetica Neue':1};
const FONT_W={'Poppins':':wght@300;400;500;700;800;900','Anton':'','Bebas Neue':'','Montserrat':':wght@300;400;500;700;800;900','Inter':':wght@300;400;500;600;800','Playfair Display':':wght@400;700;900','Space Mono':':wght@400;700','Inter Tight':':wght@300;400;500;700;800;900','Archivo':':wght@300;400;500;700;800;900','Hanken Grotesk':':wght@300;400;500;700;800;900','Schibsted Grotesk':':wght@400;500;700;800;900','Instrument Sans':':wght@400;500;700','Space Grotesk':':wght@300;400;500;700','Bricolage Grotesque':':wght@300;400;500;700;800','DM Sans':':wght@300;400;500;700;800;900'};
const fam=f=>f==='Helvetica Neue'?"'Helvetica Neue',Helvetica,Arial,sans-serif":`'${f}',sans-serif`;
const ANIM_LAB={none:'Ninguna',fade:'Aparecer',up:'Sube',down:'Baja',left:'Hacia la izquierda',right:'Hacia la derecha',pop:'Pop (rebote)',zoom:'Zoom',type:'Letra a letra',words:'Palabra a palabra'};
const LANES=[
 {k:'txt',n:'TEXTO'},{k:'frm',n:'FRAME'},{k:'zoom',n:'ZOOM'},{k:'trn',n:'TRANSICIÓN'},{k:'efx',n:'EFECTOS'},
 {k:'brl',n:'B-ROLL'},{k:'vid',n:'VIDEO'},{k:'sfx',n:'SFX'},{k:'mus',n:'MÚSICA'}];
const EFXN={blur:'Desenfoque',vig:'Viñeta',color:'Corrección de color',bw:'Blanco y negro',sepia:'Sepia',grain:'Grano de película',mblur:'Desenfoque con máscara',grad:'Degradado de luz/color',bars:'Barras de cine'};
function efxAt(es,t){
  var r={f:'',sc:1,vig:0,vsz:.5,tmp:0,grain:0,ov:[]},i,j,c,env,k,a,ly,L,ty;
  for(i=0;i<es.length;i++){
    c=es[i];if(t<c.ts||t>=c.te)continue;
    env=1;
    if(c.fi>0&&t-c.ts<c.fi){k=(t-c.ts)/c.fi;env=env*k*k*(3-2*k);}
    if(c.fo>0&&c.te-t<c.fo){k=(c.te-t)/c.fo;env=env*k*k*(3-2*k);}
    ly=c.ly&&c.ly.length?c.ly:[{t:c.type,a:c.amt,sz:c.sz,br:c.br,ct:c.ct,sat:c.sat,hue:c.hue,tmp:c.tmp}];
    for(j=0;j<ly.length;j++){
      L=ly[j];ty=L.t;a=(L.a==null?.5:L.a)*env;
      if(ty==='blur'){r.f+=' blur('+(a*40).toFixed(2)+'px)';r.sc=Math.max(r.sc,1+a*40*.004);}
      else if(ty==='vig'){r.vig=Math.max(r.vig,a);r.vsz=L.sz==null?.5:L.sz;}
      else if(ty==='bw')r.f+=' grayscale('+Math.min(1,a).toFixed(3)+')';
      else if(ty==='sepia')r.f+=' sepia('+Math.min(1,a).toFixed(3)+')';
      else if(ty==='grain')r.grain=Math.max(r.grain,a);
      else if(ty==='color'){
        r.f+=' brightness('+(1+(L.br||0)*.5*env).toFixed(3)+') contrast('+(1+(L.ct||0)*.6*env).toFixed(3)+') saturate('+Math.max(0,1+(L.sat||0)*env).toFixed(3)+') hue-rotate('+((L.hue||0)*env).toFixed(1)+'deg)';
        r.tmp+=(L.tmp||0)*env;
      }
      else if(ty==='mblur'||ty==='grad'||ty==='bars')r.ov.push({t:ty,a:a,env:env,L:L});
    }
  }
  return r;
}
function efxCss(r,t){
  var g="url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
  var n=Math.floor(t*12),ov=[],i,o,L,st,A,B,p,wd,f,gr,cl=function(v,lo,hi){return Math.max(lo,Math.min(hi,v));};
  for(i=0;i<r.ov.length;i++){
    o=r.ov[i];L=o.L;
    st={position:'absolute',left:0,top:0,right:0,bottom:0,pointerEvents:'none',display:'block'};
    if(o.t==='mblur'){
      A=L.inv?'rgba(0,0,0,0)':'#000';B=L.inv?'#000':'rgba(0,0,0,0)';
      f=cl(L.ft==null?.5:L.ft,0,1);
      if(L.sh==='l'){
        p=cl(L.cx==null?.5:L.cx,0,1)*100;wd=cl(L.w==null?.2:L.w,0,1)*100;f=f*50;
        gr='linear-gradient('+(L.ang==null?0:L.ang)+'deg,'+B+' 0%,'+B+' '+Math.max(0,p-wd-f).toFixed(1)+'%,'+A+' '+Math.max(0,p-wd).toFixed(1)+'%,'+A+' '+Math.min(100,p+wd).toFixed(1)+'%,'+B+' '+Math.min(100,p+wd+f).toFixed(1)+'%,'+B+' 100%)';
      }else{
        gr='radial-gradient(ellipse '+(cl(L.w==null?.3:L.w,.01,2)*100).toFixed(1)+'% '+(cl(L.h==null?.3:L.h,.01,2)*100).toFixed(1)+'% at '+(cl(L.cx==null?.5:L.cx,0,1)*100).toFixed(1)+'% '+(cl(L.cy==null?.5:L.cy,0,1)*100).toFixed(1)+'%,'+A+' 0%,'+A+' '+((1-f)*100).toFixed(1)+'%,'+B+' 100%)';
      }
      st.backdropFilter='blur('+(o.a*40).toFixed(2)+'px)';st.WebkitBackdropFilter=st.backdropFilter;
      st.maskImage=gr;st.WebkitMaskImage=gr;
    }else if(o.t==='grad'){
      st.opacity=cl(o.a,0,1);if(L.bl)st.mixBlendMode=L.bl;
      st.background=L.sh==='r'
        ?'radial-gradient(circle at '+(cl(L.cx==null?.5:L.cx,0,1)*100).toFixed(1)+'% '+(cl(L.cy==null?.5:L.cy,0,1)*100).toFixed(1)+'%,'+(L.c1||'#fff')+' 0%,'+(L.c2||'rgba(255,255,255,0)')+' '+(cl(L.r==null?.7:L.r,.02,2)*100).toFixed(1)+'%)'
        :'linear-gradient('+(L.ang==null?180:L.ang)+'deg,'+(L.c1||'#000')+','+(L.c2||'rgba(0,0,0,0)')+')';
    }else{
      st.background='linear-gradient('+(L.col||'#000')+','+(L.col||'#000')+') 0 0/100% '+(cl(L.h==null?.1:L.h,0,.5)*100*o.env).toFixed(2)+'% no-repeat,linear-gradient('+(L.col||'#000')+','+(L.col||'#000')+') 0 100%/100% '+(cl(L.h==null?.1:L.h,0,.5)*100*o.env).toFixed(2)+'% no-repeat';
    }
    ov.push(st);
  }
  return {
    vig:{display:r.vig>.001?'block':'none',background:'radial-gradient(ellipse at center, rgba(0,0,0,0) '+(70-r.vsz*50).toFixed(1)+'%, rgba(0,0,0,'+(.95*Math.min(1,r.vig)).toFixed(3)+') 100%)'},
    tmp:{display:Math.abs(r.tmp)>.001?'block':'none',background:r.tmp>0?'rgb(255,140,40)':'rgb(40,120,255)',opacity:Math.min(.6,Math.abs(r.tmp)*.5)},
    grain:{display:r.grain>.001?'block':'none',backgroundImage:g,backgroundSize:'200px 200px',backgroundPosition:((n*53)%200)+'px '+((n*97)%200)+'px',opacity:Math.min(.8,r.grain*.6)},
    ov:ov
  };
}
/* limpia las capas que devuelve el análisis de una referencia: solo tipos y números permitidos */
function efxClean(arr){
  var out=[],i,L,o,n=function(v,lo,hi,d){v=parseFloat(v);return isFinite(v)?Math.max(lo,Math.min(hi,v)):d;},col=function(v,d){return typeof v==='string'&&/^(#[0-9a-f]{3,8}|rgba?\([0-9., %]+\)|[a-z]{3,20})$/i.test(v.trim())?v.trim():d;};
  if(!Array.isArray(arr))return out;
  for(i=0;i<arr.length&&out.length<8;i++){
    L=arr[i];if(!L||typeof L!=='object')continue;
    if(L.t==='blur'||L.t==='bw'||L.t==='sepia'||L.t==='grain')o={t:L.t,a:n(L.a,0,1,.5)};
    else if(L.t==='vig')o={t:'vig',a:n(L.a,0,1,.6),sz:n(L.sz,0,1,.5)};
    else if(L.t==='color')o={t:'color',br:n(L.br,-1,1,0),ct:n(L.ct,-1,1,0),sat:n(L.sat,-1,1,0),hue:n(L.hue,-180,180,0),tmp:n(L.tmp,-1,1,0)};
    else if(L.t==='mblur'){o={t:'mblur',a:n(L.a,0,1,.5),sh:L.sh==='l'?'l':'r',cx:n(L.cx,0,1,.5),cy:n(L.cy,0,1,.5),w:n(L.w,.01,2,.3),h:n(L.h,.01,2,.3),ft:n(L.ft,0,1,.5),inv:!!L.inv,ang:n(L.ang,-360,360,0)};}
    else if(L.t==='grad'){o={t:'grad',a:n(L.a,0,1,.5),sh:L.sh==='r'?'r':'l',c1:col(L.c1,'#000'),c2:col(L.c2,'rgba(0,0,0,0)'),ang:n(L.ang,-360,360,180),cx:n(L.cx,0,1,.5),cy:n(L.cy,0,1,.5),r:n(L.r,.02,2,.7),bl:['normal','screen','overlay','multiply','soft-light','lighten','color-dodge'].indexOf(L.bl)>=0?L.bl:'normal'};}
    else if(L.t==='bars')o={t:'bars',a:1,h:n(L.h,0,.5,.1),col:col(L.col,'#000')};
    else continue;
    out.push(o);
  }
  return out;
}
const LN=Object.fromEntries(LANES.map(l=>[l.k,l.n]));
const fontLoaded=new Set();
function ensureFont(f){
  if(SYS_FONTS[f]||fontLoaded.has(f))return;fontLoaded.add(f);
  const l=document.createElement('link');l.rel='stylesheet';
  l.href='https://fonts.googleapis.com/css2?family='+f.replace(/ /g,'+')+(FONT_W[f]||'')+'&display=swap';
  document.head.appendChild(l);
}

const TXFX_PRESETS=[
 {id:'txp1',name:'Palabras con desenfoque lateral + acercamiento',sample:'Focus on creativity',note:'Cada palabra entra desde la derecha desenfocada y frena suave; la línea se re-centra. Al final todo se acerca.',fx:{u:'word',st:.17,d:.55,ez:'expo',f:{x:1.3,bl:.14,o:0},rcs:1,zm:[1,1.2],zs:'auto',zg:.25,zd:.45,zez:'inout'}},
 {id:'txp2',name:'Letras suben con desenfoque',sample:'Type',note:'Letra por letra sube desde abajo desenfocada y frena rápido. Al final se van hacia arriba.',fx:{u:'char',st:.04,d:.38,ez:'expo',f:{y:.6,bl:.1,o:0},zm:[1,1.02],ex:{d:.25,st:.02,f:{y:-.5,bl:.1,o:0}}}},
 {id:'txp3',name:'Entra grande y desenfocado',sample:'Get started now',note:'Todo el texto llega muy grande y borroso y se encoge de golpe hasta quedar nítido. Sale bajando y desenfocándose.',fx:{u:'all',d:.4,ez:'expo',f:{sc:1.75,bl:.16,o:.5},zm:[1,.975],ex:{d:.2,f:{y:.08,bl:.05,o:0}}}},
 {id:'txp4',name:'Máquina de escribir con cursor',sample:'Create a perfect routine',note:'Se escribe rápido letra por letra con cursor de bloque; parpadea al terminar.',fx:{u:'char',st:.028,d:0,tw:1,cur:1}},
 {id:'txp5',name:'Palabras aparecen suaves',sample:'Think more. Be more.',note:'Palabras rápidas que entran desde la derecha con fundido; la línea se re-centra de forma suave.',fx:{u:'word',st:.09,d:.7,ez:'expo',f:{x:.8,o:0},rcs:1}},
 {id:'txp6',name:'Números que ruedan',sample:'$2,125.95',note:'Cada número cuenta hacia arriba como un contador, con los bordes difuminados, hasta quedar en su valor.',fx:{u:'char',st:0,d:.65,ez:'expo',odo:1}},
 {id:'txp7',name:'Escritura con estela suave',sample:'What is the best place?',note:'Escritura rápida: cada letra aparece con un fundido corto que deja una estela.',fx:{u:'char',st:.04,d:.3,ez:'linear',f:{o:0}}},
 {id:'txp8',name:'Palabras con desenfoque, línea centrada',sample:'You just speak',note:'Palabra por palabra con fundido, un poco de desenfoque y un leve deslizamiento; la línea se re-centra suave.',fx:{u:'word',st:.4,d:.45,ez:'expo',f:{x:.25,bl:.1,o:0},rcs:1}},
 {id:'txp10',name:'Palabras suben con rebote',sample:'Animate your text',note:'Cada palabra sube desde abajo, desenfocada; se pasa un poco de su lugar y vuelve con un rebote suave.',fx:{u:'word',st:.1,d:.9,ez:'spr',spr:[.3,13.5],od:.12,bd:.15,f:{y:.4,bl:.1,o:0}}},
 {id:'txp11',name:'Palabras suben lento y se oscurecen',sample:'Pre-built animations ready to use',note:'Cada palabra aparece de golpe pero tenue (30 %) y algo borrosa; mientras sube con frenado largo se va viendo más, con la misma curva, hasta verse completa.',fx:{u:'word',st:.15,d:1,ez:'expo',hb:1,bd:.15,f:{y:.3,bl:.06,o:.3}}},
 {id:'txp9',name:'Barrido de letras por palabra, línea centrada',sample:'Votre business. Piloté',note:'Cada palabra aparece con un barrido de letras de izquierda a derecha; la línea se re-centra suave.',fx:{u:'word',st:.25,d:.35,ez:'expo',f:{o:0,x:.2},sw:.03,rcs:1}}
];
function addPresets(p){
  p.lib=p.lib||{};p.lib.txtAnim=p.lib.txtAnim||[];p.libDel=p.libDel||[];
  for(const e of TXFX_PRESETS){const ex=p.lib.txtAnim.find(x=>x.id===e.id);if(ex&&ex.ed){ex.sample=e.sample;}else if(ex){ex.fx=JSON.parse(JSON.stringify(e.fx));ex.note=e.note;ex.sample=e.sample;}else if(!p.libDel.includes(e.id))p.lib.txtAnim.push(JSON.parse(JSON.stringify(e)));}
  return p;
}

const OBFX_PRESETS=[
 {id:'obp1',name:'Se expande a lo ancho con desenfoque',note:'La caja nace angosta y borrosa desde el centro y se estira a lo ancho; su contenido aparece después.',fx:{d:.45,ez:'expo',bd:.6,f:{sx:.25,bl:.12,o:0},wash:{c:'avg',dl:.25,d:.45}}},
 {id:'obp2',name:'Cae desde arriba con desenfoque',note:'Baja un poco desde arriba, borrosa, y se asienta suave.',fx:{d:.65,ez:'expo',f:{y:-.35,sc:.92,bl:.15,o:0}}},
 {id:'obp3',name:'Sube suave con desenfoque',note:'Sube un poco desde abajo mientras se aclara y se enfoca.',fx:{d:.6,ez:'expo',f:{y:.25,bl:.1,o:0}}},
 {id:'obp4',name:'Crece desde un punto con color',note:'Crece desde un punto, borrosa y cubierta de un degradado lila; luego aparece su contenido.',fx:{d:.45,ez:'out',bd:.55,f:{sc:.06,bl:.15,o:0},wash:{c1:'#a58bff',c2:'#8fd3ff',dl:.3,d:.5}}},
 {id:'obp5',name:'Crece desde la izquierda con color',note:'Se estira desde su borde izquierdo con un degradado rosa y se enfoca de a poco.',fx:{d:.38,ez:'out',bd:.65,ox:0,oy:.5,f:{sx:.1,sy:.7,bl:.15,o:0},wash:{c1:'#f2a6e8',c2:'#b9c3ff',dl:.2,d:.5}}},
 {id:'obp6',name:'Línea que se dibuja',note:'La línea o flecha se dibuja de punta a punta con un punto brillante adelante. En otros objetos es un barrido de izquierda a derecha.',line:1,fx:{d:.8,ez:'inout',draw:1,dot:1}},
 {id:'obp7',name:'Aparece de golpe desde un punto con color',note:'Crece rápido desde un punto con un degradado rosa, borrosa, y se aclara.',fx:{d:.4,ez:'expo',bd:.5,f:{sc:.3,bl:.12,o:0},wash:{c1:'#f2a6e8',c2:'#c7b5ff',dl:.2,d:.45}}},
 {id:'obp8',name:'Sale de detrás hacia la derecha',note:'Se desliza desde la izquierda, como si saliera de detrás de otro objeto, con degradado rosa.',fx:{d:.5,ez:'expo',f:{x:-.6,bl:.08,o:0},wash:{c1:'#f2a6e8',c2:'#c7b5ff',dl:.15,d:.45}}},
 {id:'obp9',name:'Se va con desenfoque',note:'Salida: al final se desenfoca, crece apenas y desaparece.',fx:{d:.01,ex:{d:.45,f:{bl:.12,o:0,sc:1.04}}}}
];
function addObjPresets(p){
  p.lib.frmAnim=p.lib.frmAnim||[];p.libDel=p.libDel||[];
  for(const e of OBFX_PRESETS){const ex=p.lib.frmAnim.find(x=>x.id===e.id);if(ex&&ex.ed){ex.line=e.line;}else if(ex){ex.fx=JSON.parse(JSON.stringify(e.fx));ex.note=e.note;ex.line=e.line;}else if(!p.libDel.includes(e.id))p.lib.frmAnim.push(JSON.parse(JSON.stringify(e)));}
  return p;
}

/* ---- transiciones de la biblioteca: anillo de puntos / de píxeles (dibujo en canvas) ---- */
function trfxPaint(ctx,W,H,fx,p,el){
  ctx.clearRect(0,0,W,H);
  if(!fx||p<0||p>=1)return;
  var R=Math.sqrt(W*W+H*H)/2,cx=W/2,cy=H/2,mn=Math.min(W,H);
  var ri=R*1.02*Math.pow(p,.55),ro=R*Math.pow(p/.46,.55),g=R*.2,gf=R*.05;
  var prof=function(r){
    if(r<ri||r>ro)return 0;
    var a=(r-ri)/g;a=a>1?1:a;a=a*a*(3-2*a);
    var b=(ro-r)/gf;b=b>1?1:b;
    return a*b;
  };
  var x,y,i,j,r,a,nx,ny,s;
  var hs=function(a,b,c){var v=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return v-Math.floor(v);};
  if(fx.k==='glow'){
    var A=(p<.45?p/.45:1)*(p>.85?(1-p)/.15:1),yc=2.2*(p-.42),gr=ctx.createLinearGradient(0,0,0,H);
    A=A*A*(3-2*A);
    for(i=0;i<=16;i++){var yy=i/16,v=A*Math.exp(-(yy-yc)*(yy-yc)/(2*.09));gr.addColorStop(yy,'rgba(150,72,125,'+v.toFixed(3)+')');}
    ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
    return;
  }
  if(fx.k==='wflash'){
    var w=p<.23?.73*p/.23:.73*Math.pow(1-(p-.23)/.77,2.6);
    ctx.fillStyle='rgba(255,255,255,'+w.toFixed(3)+')';ctx.fillRect(0,0,W,H);
    return;
  }
  if(fx.k==='flash'){
    var tq=Math.floor((el==null?p*(fx.d||.3):el)*24),RED='221,35,61';
    if(p<.25){ctx.fillStyle='rgba('+RED+','+(.9*p/.25).toFixed(3)+')';ctx.fillRect(0,0,W,H);return;}
    if(p<.45){ctx.fillStyle='rgb('+RED+')';ctx.fillRect(0,0,W,H);return;}
    var bh=H/24,nb=24;
    if(p<.7){
      ctx.fillStyle='rgb('+RED+')';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fafafa';
      for(j=0;j<nb;j++){var x1=W*(.72+.25*hs(j,3,tq)),x0=W*.03*hs(j,9,tq);ctx.fillRect(x0,j*bh,x1-x0,bh+.5);}
      return;
    }
    var q=(p-.7)/.3;nb=40;bh=H/40;
    for(j=0;j<nb;j++){
      if(hs(j,5,tq)<q)continue;
      var o=(hs(j,7,tq)-.5)*W*.12;
      ctx.fillStyle=hs(j,11,tq)<.6?'#fafafa':'rgb('+RED+')';ctx.fillRect(o,j*bh,W,bh+.5);
    }
    return;
  }
  if(fx.k==='pix'){
    s=mn/14;nx=Math.ceil(W/s/2)+1;ny=Math.ceil(H/s/2)+1;
    var tk=Math.floor((el==null?p*(fx.d||1.5):el)*15);
    for(j=-ny;j<=ny;j++)for(i=-nx;i<=nx;i++){
      x=cx+(i-.5)*s;y=cy+(j-.5)*s;r=Math.sqrt((x+s/2-cx)*(x+s/2-cx)+(y+s/2-cy)*(y+s/2-cy));
      a=prof(r);if(a<=0)continue;
      if(hs(i,j,tk)>a*.65)continue;
      ctx.fillStyle='rgba(255,255,255,'+(.3+.7*hs(j,i,tk+7)).toFixed(3)+')';
      ctx.fillRect(x,y,s+.5,s+.5);
    }
    return;
  }
  s=mn/40;nx=Math.ceil(W/s/2)+1;ny=Math.ceil(H/s/2)+1;
  ctx.fillStyle='#ffffff';
  for(j=-ny;j<=ny;j++){
    y=cy+j*s;
    for(i=-nx;i<=nx;i++){
      x=cx+i*s;r=Math.sqrt((x-cx)*(x-cx)+(y-cy)*(y-cy));
      a=prof(r);if(a<=.02)continue;
      ctx.beginPath();ctx.arc(x,y,s*.23*a,0,6.2832);ctx.fill();
    }
  }
}
function trfxBlur(fx,p){
  if(fx&&fx.k==='wflash'&&p>=0&&p<1)return p<.23?.004*p/.23:.004*Math.pow(1-(p-.23)/.77,2);
  if(!fx||fx.k!=='glow'||p<.35||p>.95)return 0;
  return .012*Math.pow(Math.sin(Math.PI*(p-.35)/.6),1.5);
}
function trfxBright(fx,p){if(!fx||fx.k!=='wflash'||p<0||p>=1)return 1;return p<.23?1+.4*p/.23:1+.5*Math.pow(1-(p-.23)/.77,.9);}
function trfxBlend(fx){return fx&&fx.k==='glow'?'screen':'normal';}
const TRFX_PRESETS=[
 {id:'trp1',name:'Anillo de puntos',note:'Un anillo de puntos blancos (semitono) nace en el centro y se abre rápido hasta salir de la pantalla; por dentro deja un hueco que crece más lento. Los puntos son más chicos hacia adentro.',fx:{k:'dots',d:1.5}},
 {id:'trp2',name:'Anillo de píxeles',note:'Un anillo de cuadritos blancos y grises que parpadean al azar nace en el centro y se abre rápido hasta salir de la pantalla, dejando un hueco que crece más lento.',fx:{k:'pix',d:1.5}},
 {id:'trp3',name:'Luz rosa con desenfoque',note:'Una luz rosa-violeta baja de arriba hacia abajo mientras el video se desenfoca un poco. Pon el corte de tu video cerca del 70 % de la transición (cuando la luz pasa por el medio).',fx:{k:'glow',d:.95}},
 {id:'trp4',name:'Destello rojo y blanco con glitch',note:'Muy rápido: la imagen se tiñe de rojo, queda roja, pasa a blanco con rayas y se rompe en franjas (glitch) que desaparecen. En el video original pasa solo dentro del ojo; aquí cubre toda la pantalla. Pon el corte cerca del 70 %.',fx:{k:'flash',d:.3}},
 {id:'trp5',name:'Destello blanco',note:'Al entrar el clip nuevo, la pantalla se pone casi blanca y desenfocada en un instante, y luego se aclara suave hasta verse normal. Pon el corte justo al inicio de la transición.',fx:{k:'wflash',d:.52}}
];
function addTrnPresets(p){
  p.lib.trn=p.lib.trn||[];p.libDel=p.libDel||[];
  for(const e of TRFX_PRESETS){const ex=p.lib.trn.find(x=>x.id===e.id);if(ex&&ex.ed){}else if(ex){ex.fx=JSON.parse(JSON.stringify(e.fx));ex.note=e.note;}else if(!p.libDel.includes(e.id))p.lib.trn.push(JSON.parse(JSON.stringify(e)));}
  return p;
}

/* ---------- detector de voz y alineación de subtítulos (JS puro) ---------- */
function vzBiquad(x,fs,type,f0){
  var w=2*Math.PI*f0/fs,c=Math.cos(w),s=Math.sin(w),al=s/(2*.7071),b0,b1,b2,a0=1+al,a1=-2*c,a2=1-al;
  if(type==='hp'){b0=(1+c)/2;b1=-(1+c);b2=(1+c)/2;}else{b0=(1-c)/2;b1=1-c;b2=(1-c)/2;}
  b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0;
  var y=new Float32Array(x.length),x1=0,x2=0,y1=0,y2=0,i,xi,yi;
  for(i=0;i<x.length;i++){xi=x[i];yi=b0*xi+b1*x1+b2*x2-a1*y1-a2*y2;y[i]=yi;x2=x1;x1=xi;y2=y1;y1=yi;}
  return y;
}
/* x: audio mono (Float32) a fs Hz → lista [[inicio,fin],…] en segundos donde hay voz */
var VZGAP=.25,VZFGAP=.1;function vzSegments(x,fs){
  var y=vzBiquad(vzBiquad(x,fs,'hp',180),fs,'lp',4000),N=Math.floor(fs*.025),H=Math.floor(fs*.01);
  var n=Math.max(0,Math.floor((y.length-N)/H)+1),db=new Float32Array(n),f,i,s,k;
  if(n<5)return {segs:[],db:db,hop:.01,thr:0};
  for(f=0;f<n;f++){s=0;for(i=f*H,k=0;k<N;k++,i++)s+=y[i]*y[i];db[f]=10*Math.log10(s/N+1e-10);}
  var sm=new Float32Array(n);
  for(f=0;f<n;f++){var a=db[Math.max(0,f-1)],b=db[f],c=db[Math.min(n-1,f+1)];sm[f]=(a+b+c)/3;}
  var so=Array.prototype.slice.call(sm).sort(function(p,q){return p-q;});
  var p95=so[Math.floor(n*.95)],p50=so[Math.floor(n*.5)],p10=so[Math.floor(n*.1)];
  /* la voz va bastante más fuerte que el fondo: el umbral queda entre el piso y el nivel de la voz */
  var hi=Math.max(p10+9,p95-17),lo=Math.max(p10+6,p95-21),on=false,st=0,segs=[];
  for(f=0;f<n;f++){
    if(!on&&sm[f]>=hi){on=true;st=f;while(st>0&&sm[st-1]>lo)st--;}
    else if(on&&sm[f]<lo){on=false;segs.push([st*.01,(f)*.01+.025]);}
  }
  if(on)segs.push([st*.01,n*.01]);
  /* juntar huecos cortos (entre palabras) y quitar ruidos muy cortos */
  var m=[],g;
  for(i=0;i<segs.length;i++){
    if(m.length&&segs[i][0]-m[m.length-1][1]<VZGAP)m[m.length-1][1]=segs[i][1];else m.push([segs[i][0],segs[i][1]]);
  }
  var FS=[];for(i=0;i<segs.length;i++){if(FS.length&&segs[i][0]-FS[FS.length-1][1]<(VZFGAP)){FS[FS.length-1][1]=segs[i][1];}else FS.push([segs[i][0],segs[i][1]]);}
  FS=FS.filter(function(q){return q[1]-q[0]>=.06;});
  m=m.filter(function(q){return q[1]-q[0]>=.1;});
  for(i=0;i<m.length;i++){m[i][1]=Math.min(m[i][1]+.1,i<m.length-1?m[i+1][0]-.05:n*.01);m[i][0]=Math.max(0,m[i][0]-.02);}
  /* picos de energía en banda de vocales ≈ sílabas (se usa para repartir bien el texto, no para el tiempo exacto) */
  var yv=vzBiquad(vzBiquad(x,fs,'hp',300),fs,'lp',2500),ev=new Float32Array(n),sv=new Float32Array(n),d,cc;
  for(f=0;f<n;f++){s=0;for(i=f*H,k=0;k<N;k++,i++)s+=yv[i]*yv[i];ev[f]=10*Math.log10(s/N+1e-10);}
  for(f=0;f<n;f++){s=0;cc=0;for(d=-2;d<=2;d++){if(f+d>=0&&f+d<n){s+=ev[f+d];cc++;}}sv[f]=s/cc;}
  var q,PKT=[];
  for(q=0;q<m.length;q++){
    var a0=Math.floor(m[q][0]*100),b0=Math.min(n-3,Math.floor(m[q][1]*100)),cnt=0,lastf=-99,j,l2,r2,pm;
    for(f=Math.max(2,a0);f<b0;f++){
      if(sv[f]>sv[f-1]&&sv[f]>=sv[f+1]&&sv[f]>sv[f-2]&&sv[f]>=sv[f+2]){
        l2=sv[f];j=f;while(j>a0&&sv[j-1]<=sv[j]+.01&&f-j<30){j--;l2=Math.min(l2,sv[j]);}
        r2=sv[f];k=f;while(k<b0&&sv[k+1]<=sv[k]+.01&&k-f<30){k++;r2=Math.min(r2,sv[k]);}
        pm=sv[f]-Math.max(l2,r2);
        if(pm>=2.2&&f-lastf>=8){cnt++;lastf=f;PKT.push(f*.01);}
      }
    }
    m[q][2]=cnt;
  }
  /* valles entre sílabas (posibles cortes entre palabras dentro de una frase) */
  var VAL=[];
  for(q=0;q<m.length;q++){
    var pk=PKT.filter(function(t){return t>=m[q][0]&&t<=m[q][1];});
    for(i=0;i<pk.length-1;i++){
      var fa=Math.round(pk[i]*100),fb=Math.round(pk[i+1]*100),bf=fa,bv=1e9;
      for(f=fa;f<=fb;f++)if(sv[f]<bv){bv=sv[f];bf=f;}
      VAL.push([bf*.01,Math.min(sv[fa],sv[fb])-bv]);
    }
  }
  return {segs:m,fsegs:FS,peaks:PKT,vals:VAL,db:sm,hop:.01,thr:hi,p10:p10,p50:p50,p95:p95};
}
/* sílabas aproximadas (español e inglés) para repartir el tiempo entre subtítulos */
function vzWeight(t){
  var w=String(t).toLowerCase().split(/\s+/).filter(Boolean),tot=0,i,v,d;
  for(i=0;i<w.length;i++){
    d=(w[i].match(/\d/g)||[]).length;
    if(d){tot+=d*(d<=3?2.3:1.5);continue;}
    v=(w[i].match(/[aeiouyáéíóúüàèìòùâêîôû]+/g)||[]).length;tot+=Math.max(1,v)+.15;
  }
  return Math.max(.5,tot);
}
/* textos en orden + tramos con voz → tiempos [{s,e}] (cada subtítulo cae donde de verdad se habla).
   opts.prior = tiempos aproximados (de un .srt) de cada subtítulo [{s,e}] para ayudar a elegir las pausas correctas */
function vzAlign(texts,segs,opts){
  opts=opts||{};
  var n=texts.length,m=segs.length,i,k,j,q;
  if(!n||!m)return null;
  var W=[0],cum=[0];
  for(i=0;i<n;i++)W.push(W[i]+vzWeight(texts[i]));
  var PK=[0],hasPk=true;
  for(k=0;k<m;k++){cum.push(cum[k]+segs[k][1]-segs[k][0]);if(segs[k][2]==null)hasPk=false;PK.push(PK[k]+(segs[k][2]||0));}
  var V=cum[m],Wt=W[n],rho=V/Wt,pr=opts.prior,kap=hasPk&&PK[m]>0?PK[m]/Wt:0;
  /* pausas entre tramos: cuanto más larga, más probable que ahí termine un subtítulo */
  var P=[0,0];
  for(k=1;k<m;k++)P[k+1]=P[k]+12*Math.max(0,Math.min(1.5,segs[k][0]-segs[k-1][1])-.3);
  /* DP: elegir qué pausas coinciden con cortes entre subtítulos */
  var IW=Math.min(n,80),KW=Math.min(m,12),INF=1e18,cost={},from={},key=function(a,b){return a*(m+1)+b;};
  cost[key(0,0)]=0;
  function trans(ia,ka,ib,kb){
    var Ea=cum[ka],Eb=cum[kb],dev=(Eb-Ea)-rho*(W[ib]-W[ia]),sg=.3+.2*rho*(W[ib]-W[ia]);
    var c=dev*dev/(sg*sg)+(P[kb]-P[ka+1]>0?P[kb]-P[ka+1]:0);
    if(kb<m)c+=4*Math.max(0,.7-(segs[kb][0]-segs[kb-1][1]));
    if(kap){var dc=(PK[kb]-PK[ka])-kap*(W[ib]-W[ia]),sc=1.2+.2*kap*(W[ib]-W[ia]);c+=dc*dc/(sc*sc);}
    if(pr&&ib<n&&pr[ib-1]&&pr[ib]){var tp=(pr[ib-1].e+pr[ib].s)/2,d2=(segs[kb][0]-tp)/.8;c+=2*d2*d2;}
    return c;
  }
  for(i=1;i<=n;i++){
    for(k=(i===n?m:1);k<=(i===n?m:m-1);k++){
      var bc=INF,bf=-1,ia0,ka0,kk;
      for(ia0=Math.max(0,i-IW);ia0<i;ia0++){
        for(ka0=Math.max(0,k-KW);ka0<k;ka0++){
          kk=key(ia0,ka0);if(cost[kk]===undefined)continue;
          var c=cost[kk]+trans(ia0,ka0,i,k);
          if(c<bc){bc=c;bf=kk;}
        }
      }
      if(bf>=0){cost[key(i,k)]=bc;from[key(i,k)]=bf;}
    }
  }
  var fk=key(n,m),anchors=[];
  if(cost[fk]!==undefined){
    while(fk!==key(0,0)){var ii=Math.floor(fk/(m+1)),kq=fk%(m+1);if(ii<n)anchors.unshift([ii,kq]);fk=from[fk];}
  }
  anchors.push([n,m]);
  var pks=opts.peaks||[],bs=[],be=[],ap=[0,0],an,Ta,Tb,np,nodes,u,fr,lo,t0,tb,z;
  bs[0]=segs[0][0];be[n]=segs[m-1][1];
  for(q=0;q<anchors.length;q++){
    an=anchors[q];
    Ta=segs[ap[1]][0];Tb=segs[an[1]-1][1];
    if(an[0]<n){be[an[0]]=segs[an[1]-1][1];bs[an[0]]=segs[an[1]][0];}
    if(an[0]-ap[0]>1){
      np=[];for(z=0;z<pks.length;z++)if(pks[z]>=Ta&&pks[z]<=Tb)np.push(pks[z]);
      nodes=[Ta];for(z=0;z<np.length-1;z++)nodes.push((np[z]+np[z+1])/2);nodes.push(Tb);
      for(j=ap[0]+1;j<an[0];j++){
        fr=(W[j]-W[ap[0]])/(W[an[0]]-W[ap[0]]);
        if(np.length>=2){u=fr*np.length;lo=Math.min(np.length-1,Math.floor(u));tb=nodes[lo]+(u-lo)*(nodes[lo+1]-nodes[lo]);}
        else{
          /* sin picos: repartir por tiempo con voz */
          var tv=cum[ap[1]]+(cum[an[1]]-cum[ap[1]])*fr;tb=null;
          for(z=0;z<m;z++)if(tv<=cum[z+1]+1e-6){tb=segs[z][0]+Math.min(Math.max(0,tv-cum[z]),segs[z][1]-segs[z][0]);break;}
          if(tb==null)tb=Tb;
        }
        if(pr&&pr[j-1]&&pr[j]){var pm2=(pr[j-1].e+pr[j].s)/2;tb=(1-(opts.pw==null?.5:opts.pw))*tb+(opts.pw==null?.5:opts.pw)*Math.min(Tb,Math.max(Ta,pm2));}
        be[j]=tb;bs[j]=tb;
        /* si el corte cae en una pausa, el subtítulo termina donde acaba la voz y el siguiente empieza cuando vuelve */
        for(z=0;z<m-1;z++)if(tb>segs[z][1]&&tb<segs[z+1][0]){be[j]=segs[z][1];bs[j]=segs[z+1][0];break;}
      }
    }
    ap=an;
  }
  var out=[],lead=opts.lead==null?.04:opts.lead,hold=opts.hold==null?.25:opts.hold,minD=opts.minD==null?.5:opts.minD;
  for(i=0;i<n;i++)out.push({s:Math.max(0,bs[i]-lead),e:be[i+1]});
  for(i=0;i<n;i++){
    var nx=i<n-1?out[i+1].s:(opts.dur||1e9),room=Math.max(0,nx-out[i].e);
    if(out[i].e>nx)out[i].e=nx;
    out[i].e+=Math.min(hold,room);
    if(out[i].e-out[i].s<minD)out[i].e=Math.min(nx-.01,out[i].s+minD);
    if(out[i].e<=out[i].s)out[i].e=out[i].s+.2;
  }
  out.anchors=anchors.length-1;
  return out;
}
/* afinar tiempos que ya existen (de un .srt o de subtítulos puestos) usando dónde hay voz de verdad.
   items [{s,e,t}] en orden → [{s,e}] con inicios pegados al comienzo de la voz, finales al final de la voz y sin choques */
function vzRefine(items,segs,opts){
  opts=opts||{};
  var n=items.length,m=segs.length,R=opts.range||.8,lead=opts.lead==null?.04:opts.lead,hold=opts.hold==null?.18:opts.hold,minD=opts.minD==null?.5:opts.minD;
  var i,k,s,e,out=[];
  if(!n||!m)return null;
  function segAt(t){for(var z=0;z<m;z++)if(t>=segs[z][0]-.02&&t<=segs[z][1]+.02)return z;return -1;}
  function nextOn(t,lim){for(var z=0;z<m;z++)if(segs[z][0]>=t-.05&&segs[z][0]-t<=lim)return segs[z][0];return null;}
  function prevOff(t,lim){for(var z=m-1;z>=0;z--)if(segs[z][1]<=t+.05&&t-segs[z][1]<=lim)return segs[z][1];return null;}
  for(i=0;i<n;i++){
    s=items[i].s;e=items[i].e;
    var ks=segAt(s),on,off;
    if(ks<0){on=nextOn(s,R);if(on!=null)s=on-lead;}
    else if(s-segs[ks][0]<=.3&&(i===0||items[i-1].e<=segs[ks][0]+.2))s=segs[ks][0]-lead;
    var ke=segAt(e);
    if(ke<0){off=prevOff(e,R);if(off!=null&&off>s)e=off+hold;}
    else{
      var nxs=i<n-1?items[i+1].s:1e9;
      if(segs[ke][1]-e<=.45&&nxs>=segs[ke][1]-.15)e=segs[ke][1]+hold;
    }
    out.push({s:Math.max(0,s),e:Math.max(e,s+.1)});
  }
  for(i=0;i<n-1;i++){
    if(out[i+1].s<out[i].s+.1)out[i+1].s=out[i].s+.1;
    if(out[i].e>out[i+1].s)out[i].e=out[i+1].s;
  }
  for(i=0;i<n;i++){
    var nx=i<n-1?out[i+1].s:(opts.dur||1e9);
    if(out[i].e-out[i].s<minD)out[i].e=Math.min(Math.max(out[i].e,nx-.02),out[i].s+minD);
    if(out[i].e<=out[i].s)out[i].e=out[i].s+.15;
  }
  return out;
}

/* ajuste fino a la voz: elige dónde corta cada subtítulo entre pausas y valles entre sílabas,
   respetando cuántas sílabas tiene cada texto. items [{t,s,e}] (s/e pueden ser aproximados o faltar) */
function vzFit(items,R,opts){
  opts=opts||{};
  var segs=R.fsegs||R.segs,pks=R.peaks||[],vals=R.vals||[],n=items.length,m=segs.length,i,j,k,c;
  if(!n||!m)return null;
  var timed=items.every(function(q){return q.s!=null&&q.e!=null&&q.e>q.s;});
  var V0=segs[0][0],V1=segs[m-1][1];
  if(timed){V0=Math.max(0,items[0].s-1);V1=items[n-1].e+1;}
  /* candidatos: pausas (entre tramos con voz) y valles entre sílabas */
  var C=[];
  for(k=0;k<m-1;k++)C.push({t:(segs[k][1]+segs[k+1][0])/2,p:1,e:segs[k][1],s:segs[k+1][0],g:segs[k+1][0]-segs[k][1]});
  for(k=0;k<vals.length;k++)C.push({t:vals[k][0],p:0,e:vals[k][0],s:vals[k][0],d:vals[k][1]});
  C.sort(function(a,b){return a.t-b.t;});
  var pkBefore=function(t){var lo=0,hi=pks.length;while(lo<hi){var md=(lo+hi)>>1;if(pks[md]<t)lo=md+1;else hi=md;}return lo;};
  for(c=0;c<C.length;c++)C[c].k=pkBefore(C[c].t);
  /* inicio del primero y fin del último: donde empieza / termina la voz */
  var startT=null,endT=null;
  for(k=0;k<m;k++)if(segs[k][1]>(timed?items[0].s-.6:-1)){startT=segs[k][0];break;}
  for(k=m-1;k>=0;k--)if(segs[k][0]<(timed?items[n-1].e+.6:1e9)){endT=segs[k][1];break;}
  if(startT==null)startT=segs[0][0];if(endT==null)endT=segs[m-1][1];
  var w=items.map(function(q){return vzWeight(q.t);}),Wt=0;for(i=0;i<n;i++)Wt+=w[i];
  var kS=pkBefore(startT),kE=pkBefore(endT+.001),ratio=Math.max(.3,(kE-kS)/Wt);
  /* tiempo esperado de cada corte */
  var pri=[],sig;
  if(timed){for(j=1;j<n;j++)pri[j]=(items[j-1].e+items[j].s)/2;sig=opts.sig||.45;}
  else{
    var cum=[0],tot=0;for(k=0;k<m;k++){if(segs[k][1]<startT||segs[k][0]>endT)continue;tot+=segs[k][1]-segs[k][0];}
    var acc=0;for(j=1;j<n;j++){acc+=w[j-1];var tv=tot*acc/Wt,z;for(k=0;k<m;k++){var L=segs[k][1]-segs[k][0];if(tv<=L){pri[j]=segs[k][0]+tv;break;}tv-=L;}if(pri[j]==null)pri[j]=endT;}
    sig=opts.sig||2.5;
  }
  var INF=1e18,cost=[],from=[],cand=C.filter(function(q){return q.t>startT+.08&&q.t<endT-.08;});
  var nc=cand.length;if(nc<n-1)return null;
  var KS=opts.ks==null?.3:opts.ks,KP=opts.kp==null?6:opts.kp,KG=opts.kg==null?4:opts.kg,KV=opts.kv==null?.75:opts.kv;
  var syl=function(obs,exp){var d=obs-exp;return KS*d*d/(.8+.3*exp);};
  var bon=function(q){return q.p?-(KP+Math.min(3,q.g*KG)):-Math.min(KV,q.d/4);};
  for(j=1;j<n;j++){
    cost[j]=new Float64Array(nc).fill(INF);from[j]=new Int32Array(nc).fill(-1);
    for(c=0;c<nc;c++){
      var q=cand[c],dp=(q.t-pri[j])/sig;if(Math.abs(dp)>4)continue;
      var base=dp*dp+bon(q),best=INF,bf=-1;
      if(j===1){best=syl(q.k-kS,ratio*w[0]);}
      else{for(var c2=c-1;c2>=0;c2--){if(cost[j-1][c2]>=INF)continue;if(q.t-cand[c2].t>12)break;var v=cost[j-1][c2]+syl(q.k-cand[c2].k,ratio*w[j-1]);if(v<best){best=v;bf=c2;}}}
      if(best<INF){cost[j][c]=best+base;from[j][c]=bf;}
    }
  }
  var pick=[],bc=INF,bi=-1;
  if(n===1){pick=[];}
  else{
    for(c=0;c<nc;c++){if(cost[n-1][c]>=INF)continue;var v2=cost[n-1][c]+syl(kE-cand[c].k,ratio*w[n-1]);if(v2<bc){bc=v2;bi=c;}}
    if(bi<0)return null;
    for(j=n-1;j>=1;j--){pick[j]=cand[bi];bi=from[j][bi];}
  }
  var lead=opts.lead==null?.04:opts.lead,hold=opts.hold==null?.15:opts.hold,minD=opts.minD==null?.4:opts.minD,out=[];
  for(i=0;i<n;i++){
    var s=i===0?startT:pick[i].s,e=i===n-1?endT:pick[i+1].e;
    out.push({s:Math.max(0,s-(i===0||pick[i].p?lead:0)),e:e+(i===n-1||pick[i+1].p?hold:0)});
  }
  for(i=0;i<n;i++){
    var nx=i<n-1?out[i+1].s:(opts.dur||1e9);
    if(out[i].e>nx)out[i].e=nx;
    if(out[i].e-out[i].s<minD)out[i].e=Math.min(Math.max(out[i].e,nx-.01),out[i].s+minD);
    if(out[i].e<=out[i].s)out[i].e=out[i].s+.15;
  }
  return out;
}

export {uid,clamp,esc,sn,fmt,springE,bezE,easeP,revealMode,cutIndex,animState,zoomAt,trnState,audVol,sprE,txfxHtml,txCur,txfxWhole,objfx,lineTip,txLines,txHexA,txShadow,txLayers,txFillP,txCont,txPlainHtml,txCss,txObj,txLeaf,txLayoutHtml,setTxt,FONTS,SYS_FONTS,FONT_W,fam,ANIM_LAB,LANES,EFXN,efxAt,efxCss,efxClean,LN,ensureFont,TXFX_PRESETS,addPresets,OBFX_PRESETS,addObjPresets,trfxPaint,trfxBlur,trfxBright,trfxBlend,TRFX_PRESETS,addTrnPresets,vzBiquad,vzSegments,vzWeight,vzAlign,vzRefine,vzFit};
