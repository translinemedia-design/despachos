/* Transline · Alistar pedidos (almacén, computadora). Usa la sesión del portal y el motor de Despachos. */
(function(){
const $ = s => document.querySelector(s);
const esc = s => String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const PORTAL = TL.PORTAL_URL || "../transline/";
$("#inicio").href = PORTAL;

let portal=null; try{ portal=JSON.parse(localStorage.getItem("tl_portal")||"null"); }catch(e){}
if(!portal||!portal.pin){ location.replace(PORTAL); return; }
const PIN=portal.pin;
let U=null, ordenes=[], previo=null, vista="alistar";

function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove("show"),3500)}
let audio=null;
document.addEventListener("pointerdown",()=>{ try{ if(!audio) audio=new (window.AudioContext||window.webkitAudioContext)(); if(audio.state==="suspended") audio.resume(); }catch(e){} },{passive:true});
function sonar(tonos){ try{ if(!audio) return; const t=audio.currentTime;
  tonos.forEach(([f,d])=>{const o=audio.createOscillator(),g=audio.createGain();o.type="sine";o.frequency.value=f;
    g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.4,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.35);
    o.connect(g).connect(audio.destination);o.start(t+d);o.stop(t+d+.4)}); }catch(e){} }
const SONIDO_NUEVO=[[660,0],[880,.2],[660,.4],[880,.6]];      // pedido nuevo
const SONIDO_ETIQ=[[1047,0],[1319,.18],[1568,.36]];            // etiquetas listas

async function api(body){
  const r=await fetch(TL.API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(Object.assign({pin:PIN},body))});
  const j=await r.json(); if(!j.ok){const e=new Error(j.error||"error");throw e} return j;
}
const hoyTxt=()=>{const d=new Date();return String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear();};

/* ---------- textos ---------- */
function destino(o){
  const c=o.c, d=c?c.destino:(o.destinoPrev||"");
  if(d==="Provincia"){
    if(!c) return "📍 Provincia · agencia por confirmar";
    return "📍 Provincia – "+c.ciudad+" · "+c.agencia+(c.entrega==="Entrega a domicilio"?" · a domicilio":"");
  }
  if(d==="Lima"){ if(!c) return "📍 Lima"; return "📍 Lima · "+(c.entrega==="Recojo en tienda"?"Recojo en tienda":(c.distrito||"")); }
  return "📍 Destino por confirmar";
}
function tarjeta(o,clase){
  const total=o.productos.reduce((a,x)=>a+(+x.q||0),0);
  return '<div class="cab"><span class="od">'+esc(o.codigo)+'</span><span class="quien">Vendedor: '+esc(o.vendedor)+'</span></div>'+
    '<div class="dest">'+esc(destino(o))+'</div>'+
    '<div class="chips">'+(o.tipo==="OM"?'<span class="chip tipo muestra">🧪 MUESTRA · NO FACTURAR</span>':o.tipo&&o.tipo!=="OD"?'<span class="chip tipo">🔁 '+(o.tipo==="OCA"?"CAMBIO ANTICIPADO":"ENVÍO POR GARANTÍA")+(o.caso?' · '+esc(o.caso):'')+'</span>':'')+(o.embalaje?'<span class="chip emb">'+esc(o.embalaje.toUpperCase())+'</span>':'')+
      (o.pago==="Contraentrega"?'<span class="chip cobrar">CONTRAENTREGA · COBRAR</span>':'')+
      (PAGO_BLOQUEA.includes(o.pago)?'<span class="chip cobrar">⛔ FALTA EL PAGO: AÚN NO PUEDE SALIR</span>':'')+
      (o.guia?'<span class="chip">🚚 GUÍA '+esc(o.guia.numero)+'</span>':'')+
      (o.guia&&o.guia.bultos&&o.bultos&&+o.guia.bultos!==+o.bultos?'<span class="chip cobrar">⚠️ LA GUÍA DICE '+o.guia.bultos+' BULTOS</span>':'')+
      (o.clave?'<span class="chip emb">🔑 CLAVE AGENCIA: '+esc(o.clave)+'</span>':'')+
      (!o.c?'<span class="chip espera">Cliente aún no envía sus datos</span>':'')+
      (o.corregida?'<span class="chip cobrar">⚠️ PEDIDO CORREGIDO: REVISA LOS PRODUCTOS</span>':'')+
      (bloqueada(o)?'<span class="chip cobrar">⏳ ESPERA: SE PIDIÓ '+(o.sol.tipo==="anulacion"?"ANULAR":"CORREGIR")+' ESTE PEDIDO</span>':'')+
      (o.bultos&&o.estado!=="Pendiente"&&o.estado!=="Alistado"?'<span class="chip">'+o.bultos+(sinEmb(o)?' pieza':' bulto')+(o.bultos>1?'s':'')+'</span>':'')+'</div>'+
    '<ul class="prod">'+o.productos.map(x=>'<li><span class="q">'+x.q+' ×</span><span>'+esc(x.p)+(x.s?'<small>'+esc(x.s)+'</small>':'')+(x.tubo?'<span class="tubo-al'+(x.tubo.q?'':' no')+'">'+esc(TLtubo(x))+'</span>':'')+'</span></li>').join("")+'</ul>'+
    '<div class="total">'+total+' producto'+(total===1?'':'s')+' en total</div>'+
    (horarioTxt(o)&&o.estado!=="Entregado"?'<div class="obs hor">🕒 <b>Entregar: '+esc(horarioTxt(o))+'</b></div>':'')+
    (o.obs?'<div class="obs">📝 '+esc(o.obs)+'</div>':'')+
    (o.config&&o.config.fabrica?'<div class="cfg-box hecho"><b>⚙️ Va con la configuración de fábrica</b></div>':'')+
    (o.config&&!o.config.fabrica?'<div class="cfg-box'+(o.config.hecho?' hecho':'')+'"><b>⚙️ Configuración de drivers '+(o.config.hecho?'✓ hecha por '+esc(o.config.hechoPor):'pendiente')+'</b>'+
      '<button type="button" class="alm-btn sec chico ver-cfg" style="margin:6px 0 0">Ver configuración</button></div>':'');
}
const PAGO_BLOQUEA=["Pendiente","Adelanto · saldo antes de despachar"];
const horarioTxt=o=>[o.fechaEntrega?o.fechaEntrega.split("-").reverse().join("/"):"",o.horario||""].filter(Boolean).join(" · ");
const sinEmb=o=>o.embalaje==="Sin embalaje";
const etiqListas=o=>!!(o.t&&o.t.impreso)||sinEmb(o);
const porFecha=(a,b)=>(a.fechaEntrega||"9999")<(b.fechaEntrega||"9999")?-1:(a.fechaEntrega||"9999")>(b.fechaEntrega||"9999")?1:0;
const bloqueada=o=>!!(o.sol&&o.sol.estado==="Solicitada");

/* ---------- pintar ---------- */
function pintar(){
  const devolver=ordenes.filter(o=>o.estado==="Anulada"&&o.devolverEstante);
  const nuevos=ordenes.filter(o=>o.estado==="Pendiente").sort(porFecha);
  const alistados=ordenes.filter(o=>o.estado==="Alistado").sort(porFecha);
  const regresan=ordenes.filter(o=>(o.ajustes||[]).some(a=>!a.recibido));
  const emb=ordenes.filter(o=>o.estado==="Embalado");
  const hoy=ordenes.filter(o=>(o.estado==="Despachado"||o.estado==="Entregado")&&o.t&&String(o.t.Despachado||"").startsWith(hoyTxt()));
  const porImp=emb.filter(o=>o.c&&!etiqListas(o)).length;
  const setN=(id,n)=>{const e=$(id);e.textContent=n;e.classList.toggle("cero",!n)};
  setN("#n-alistar",nuevos.length+alistados.length+devolver.length+regresan.length);
  const dv=$("#devolver"); dv.innerHTML=""; dv.hidden=!devolver.length&&!regresan.length;
  if(regresan.length) dv.insertAdjacentHTML("beforeend",'<h2>↩️ Productos que regresan de una entrega</h2>');
  regresan.forEach(o=>(o.ajustes||[]).forEach((a,k)=>{ if(a.recibido) return;
    const d=document.createElement("div"); d.className="pedido espera";
    d.innerHTML='<div class="cab"><span class="od">'+esc(o.codigo)+'</span><span class="quien">Vendedor: '+esc(o.vendedor)+'</span></div>'+(o.tipo==="OM"?'<div class="chips"><span class="chip tipo muestra">🧪 DEVOLUCIÓN DE MUESTRA</span></div>':'')+'<div class="dest">'+esc(destino(o))+'</div>'+
      '<ul class="prod">'+a.items.map(x=>'<li><span class="q">'+x.q+' ×</span><span>'+esc(x.p)+(x.s?'<small>'+esc(x.s)+'</small>':'')+'</span></li>').join("")+'</ul>'+
      '<div class="obs">'+(o.tipo==="OM"?'':'Motivo: ')+esc(a.motivo)+(a.reemplazo?' · Se repone con '+esc(a.reemplazo):'')+'</div>'+
      '<div class="acc"><button type="button" class="alm-btn ancho">✓ Ya llegaron al almacén</button></div>';
    d.querySelector("button").onclick=async e=>{ const r=await TLConfirm({titulo:"¿Llegaron estos productos de "+o.codigo+"?",texto:a.items.map(x=>x.q+" × "+x.p).join(", "),si:"Sí, ya están aquí",no:"Todavía no"}); if(!r.ok) return;
      e.target.disabled=true; try{ const j=await api({action:"ajusteRecibido",codigo:o.codigo,idx:k}); reemplazar(j.orden); pintar(); toast("✓ "+o.codigo+": productos recibidos"); }catch(err){ e.target.disabled=false; toast(msg(err)); } };
    dv.appendChild(d); }));
  if(devolver.length) dv.insertAdjacentHTML("beforeend",'<h2>🔙 Pedidos anulados: devolver los productos al estante</h2>');
  devolver.forEach(o=>{ const d=document.createElement("div"); d.className="pedido espera";
    d.innerHTML=tarjeta(o)+'<div class="obs">Motivo: '+esc(o.sol?o.sol.motivo:"")+'</div><div class="acc"><button type="button" class="alm-btn ancho" data-a="devuelto">✓ Ya devolví los productos al estante</button></div>';
    d.querySelector('[data-a="devuelto"]').onclick=async e=>{ const r=await TLConfirm({titulo:"¿Devolviste todos los productos de "+o.codigo+" al estante?",si:"Sí, ya están",no:"Todavía no"}); if(!r.ok) return;
      e.target.disabled=true; try{ const j=await api({action:"devuelto",codigo:o.codigo}); reemplazar(j.orden); pintar(); toast("✓ "+o.codigo+": productos devueltos"); }catch(err){ e.target.disabled=false; toast(msg(err)); } };
    verCfg(d,o); dv.appendChild(d); }); setN("#n-imprimir",emb.length); $("#n-hoy").textContent=hoy.length;
  document.title=(nuevos.length?"("+nuevos.length+") ":"")+"Alistar pedidos · Transline";

  const colN=$("#col-nuevos"), colA=$("#col-alistados"); colN.innerHTML=""; colA.innerHTML="";
  if(!nuevos.length) colN.innerHTML='<div class="alm-vacio">No hay pedidos nuevos. 👍</div>';
  if(!alistados.length) colA.innerHTML='<div class="alm-vacio">Nada pendiente de embalar.</div>';
  nuevos.forEach(o=>colN.appendChild(cardAlistar(o)));
  alistados.forEach(o=>colA.appendChild(cardEmbalar(o)));

  const li=$("#lista-imprimir"); li.innerHTML="";
  if(!emb.length) li.innerHTML='<div class="alm-vacio">No hay pedidos embalados. Cuando embales uno, aparecerá aquí para imprimir sus etiquetas.</div>';
  emb.sort((a,b)=>(a.c?0:1)-(b.c?0:1)).forEach(o=>li.appendChild(cardImprimir(o)));

  const lh=$("#lista-hoy"); lh.innerHTML="";
  if(!hoy.length) lh.innerHTML='<div class="alm-vacio">Todavía no se despacha nada hoy.</div>';
  hoy.forEach(o=>{const d=document.createElement("div");d.className="pedido listo";
    d.innerHTML=tarjeta(o)+'<div class="acc"><span class="quien">Salió: '+esc(String(o.t.Despachado).replace(" · "," · en "))+'</span>'+
      (o.entrega?'<span class="chip" style="background:#DFF2E6;color:#1E5E3E">✓ '+esc(o.entrega.tipo)+'</span>'+o.entrega.fotos.map((f,k)=>'<a href="'+esc(f.url)+'" target="_blank" rel="noopener">Foto '+(k+1)+'</a>').join(" "):(o.ruta?'<span class="chip">En camino</span>':''))+
      '<button type="button" class="deshacer">Reimprimir etiquetas</button></div>';
    d.querySelector(".deshacer").onclick=()=>reimprimir(o,false); verCfg(d,o); lh.appendChild(d);});
}
function marcarNuevo(d,o){ if(previo&&!previo[o.codigo]) d.classList.add("nuevo-flash"); }
function verCfg(d,o){ const b=d.querySelector(".ver-cfg"); if(b) b.onclick=()=>TLConfirm({titulo:"⚙️ Configuración · "+o.codigo,html:TLConfigHTML(o.config),si:"Cerrar",unBoton:true}); }
function cardAlistar(o){
  const d=document.createElement("div"); d.className="pedido"; marcarNuevo(d,o);
  const falta=o.config&&!o.config.fabrica&&!o.config.hecho;
  d.innerHTML=tarjeta(o)+'<div class="acc">'+(falta?'<button type="button" class="alm-btn azul ancho" data-a="cfg">⚙️ Confirmar configuración</button>':'')+
    '<button type="button" class="alm-btn ancho" data-a="ok" '+(falta||bloqueada(o)?'disabled':'')+'>✓ Ya está alistado</button></div>'+
    (falta?'<div class="quien">Primero confirma la configuración de las luminarias.</div>':'');
  d.querySelector('[data-a="ok"]').onclick=e=>estado(o,"Alistado",null,e.target);
  const bc=d.querySelector('[data-a="cfg"]'); if(bc) bc.onclick=async e=>{
    const r=await TLConfirm({titulo:"¿Se realizó la configuración?",html:TLConfigHTML(o.config),si:"Sí, ya está",no:"Todavía no"}); if(!r.ok) return;
    e.target.disabled=true; try{ const j=await api({action:"configurado",codigo:o.codigo}); reemplazar(j.orden); pintar(); toast("⚙️ Configuración registrada"); }catch(err){ e.target.disabled=false; toast(msg(err)); } };
  verCfg(d,o);
  return d;
}
function cardEmbalar(o){
  const d=document.createElement("div"); d.className="pedido alistado";
  if(sinEmb(o)) return cardSinEmb(o,d);
  d.innerHTML=tarjeta(o)+'<div class="bultos-box"><label>¿Cuántos bultos?</label><div class="stepper"><button type="button" aria-label="Uno menos">−</button><input type="tel" inputmode="numeric" value="'+(o.bultos||1)+'" aria-label="Bultos"><button type="button" aria-label="Uno más">+</button></div>'+
    '<button type="button" class="alm-btn azul ancho" data-a="emb" '+(bloqueada(o)?'disabled':'')+'>📦 Ya está embalado</button></div>'+
    '<div class="acc"><button type="button" class="deshacer">↩ Volver a "Nuevos"</button></div>';
  const inp=d.querySelector(".stepper input"), [menos,mas]=d.querySelectorAll(".stepper button");
  menos.onclick=()=>{inp.value=Math.max(1,(parseInt(inp.value,10)||1)-1)}; mas.onclick=()=>{inp.value=Math.min(99,(parseInt(inp.value,10)||1)+1)};
  d.querySelector('[data-a="emb"]').onclick=e=>{const n=parseInt(inp.value,10); if(!(n>=1&&n<=99)){toast("Escribe cuántos bultos son (1 a 99)");return} estado(o,"Embalado",n,e.target)};
  d.querySelector(".deshacer").onclick=e=>estado(o,"Pendiente",null,e.target);
  verCfg(d,o);
  return d;
}
/* Sin embalaje: no se embala ni se imprimen etiquetas. Solo se cuentan las piezas y queda lista para salir. */
function cardSinEmb(o,d){
  const piezas=o.bultos||o.productos.reduce((a,x)=>a+(+x.q||0)+((x.tubo&&x.tubo.q)||0),0);
  d.innerHTML=tarjeta(o)+'<div class="aviso-sin">📭 <b>Sin embalaje:</b> no se embala ni lleva etiquetas.</div>'+
    '<div class="bultos-box"><label>¿Cuántas piezas van?</label><div class="stepper"><button type="button" aria-label="Una menos">−</button><input type="tel" inputmode="numeric" value="'+piezas+'" aria-label="Piezas"><button type="button" aria-label="Una más">+</button></div>'+
    '<button type="button" class="alm-btn ancho" data-a="emb" '+(bloqueada(o)?'disabled':'')+'>✅ Listo para salir</button></div>'+
    '<div class="acc"><button type="button" class="deshacer">↩ Volver a "Nuevos"</button></div>';
  const inp=d.querySelector(".stepper input"), [menos,mas]=d.querySelectorAll(".stepper button");
  menos.onclick=()=>{inp.value=Math.max(1,(parseInt(inp.value,10)||1)-1)}; mas.onclick=()=>{inp.value=Math.min(999,(parseInt(inp.value,10)||1)+1)};
  d.querySelector('[data-a="emb"]').onclick=e=>{const n=parseInt(inp.value,10); if(!(n>=1&&n<=999)){toast("Escribe cuántas piezas van");return} estado(o,"Embalado",n,e.target)};
  d.querySelector(".deshacer").onclick=e=>estado(o,"Pendiente",null,e.target);
  verCfg(d,o);
  return d;
}
function cardImprimir(o){
  const d=document.createElement("div"); const impresa=etiqListas(o), sin=sinEmb(o)&&!(o.t&&o.t.impreso);
  d.className="pedido "+(o.c?(impresa?"listo":""):"espera");
  let acc;
  if(!o.c) acc='<button type="button" class="alm-btn sec ancho" disabled>⏳ Esperando los datos del cliente</button>';
  else if(!impresa) acc='<div class="bultos-box"><label>Etiquetas de flechas</label><div class="stepper"><button type="button" aria-label="Una menos">−</button><input type="tel" inputmode="numeric" value="'+(o.flechas||o.bultos*2)+'" aria-label="Flechas"><button type="button" aria-label="Una más">+</button></div></div>'+
    '<button type="button" class="alm-btn azul ancho" data-a="imp" '+(bloqueada(o)?'disabled':'')+'>🖨️ Imprimir '+o.bultos+' etiqueta'+(o.bultos>1?'s':'')+' + flechas</button>';
  else if(sin&&o.ruta) acc='<span class="chip" style="background:#DCEEFB;color:#14507E">🗂️ En la hoja de ruta '+esc(o.ruta)+' · falta aprobar la salida</span>';
  else if(sin&&PAGO_BLOQUEA.includes(o.pago)) acc='<span class="quien" style="flex-basis:100%">Lista. Podrá salir cuando el vendedor confirme el pago completo.</span>';
  else if(sin) acc='<a class="alm-btn ancho" style="text-align:center;text-decoration:none" href="ruta.html">🗂️ Lista para la hoja de ruta</a>'+
    '<button type="button" class="deshacer" data-a="desp">Salió sin hoja de ruta (p. ej. recojo en tienda)</button><button type="button" class="deshacer" data-a="re">Imprimir etiqueta de todas formas</button>';
  else if(o.ruta) acc='<span class="chip" style="background:#DCEEFB;color:#14507E">🗂️ En la hoja de ruta '+esc(o.ruta)+' · falta aprobar la salida</span><button type="button" class="alm-btn sec" data-a="re">Reimprimir</button><button type="button" class="alm-btn sec" data-a="masfl">➕ Más flechas</button>';
  else if(PAGO_BLOQUEA.includes(o.pago)) acc='<span class="quien" style="flex-basis:100%">Etiquetas listas. Podrá salir cuando el vendedor confirme el pago completo.</span><button type="button" class="alm-btn sec" data-a="re">Reimprimir</button><button type="button" class="alm-btn sec" data-a="masfl">➕ Más flechas</button>';
  else acc='<a class="alm-btn ancho" style="text-align:center;text-decoration:none" href="ruta.html">🗂️ Lista para la hoja de ruta</a><button type="button" class="alm-btn sec" data-a="re">Reimprimir</button><button type="button" class="alm-btn sec" data-a="masfl">➕ Más flechas</button>'+
    '<button type="button" class="deshacer" data-a="desp">Salió sin hoja de ruta (p. ej. recojo en tienda)</button>';
  d.innerHTML=tarjeta(o)+'<div class="acc">'+acc+'</div>'+(o.estado==="Embalado"&&(!impresa||sin)&&!o.ruta?'<div class="acc"><button type="button" class="deshacer" data-a="atras">↩ Volver a "Alistados"</button></div>':'');
  const on=(a,fn)=>{const b=d.querySelector('[data-a="'+a+'"]'); if(b) b.onclick=fn;};
  const fl=d.querySelector(".stepper input");
  if(fl){ const [m,p]=d.querySelectorAll(".stepper button"); m.onclick=()=>{fl.value=Math.max(0,(parseInt(fl.value,10)||0)-1)}; p.onclick=()=>{fl.value=Math.min(99,(parseInt(fl.value,10)||0)+1)}; }
  on("imp",async e=>{ TLEtiq.imprimir([Object.assign({},o,{_flechas:Math.max(0,parseInt(fl.value,10)||0)})]); e.target.disabled=true;
    try{ const j=await api({action:"impreso",codigo:o.codigo}); reemplazar(j.orden); pintar(); }catch(err){ toast("Se imprimió, pero no se pudo guardar. Revisa el internet."); e.target.disabled=false; } });
  on("re",()=>reimprimir(o,false));
  on("masfl",()=>reimprimir(o,true));
  on("desp",async e=>{ const r=await TLConfirm({titulo:"¿"+o.codigo+" salió sin hoja de ruta?",texto:"Úsalo solo cuando el pedido no viaja en el camión (por ejemplo, el cliente lo recoge en tienda).",campo:{label:"¿Por qué sale sin hoja de ruta?",placeholder:"Ej.: el cliente recogió en tienda",min:5},si:"Sí, salió"}); if(!r.ok) return;
    e.target.disabled=true; try{ const j=await api({action:"salioSinRuta",codigo:o.codigo,motivo:r.valor}); reemplazar(j.orden); pintar(); toast("🚚 "+o.codigo+" salió"); }catch(err){ e.target.disabled=false; toast(msg(err)); } });
  on("atras",e=>estado(o,"Alistado",null,e.target));
  verCfg(d,o);
  return d;
}
const MSGS={estado:"Este pedido ya cambió. Actualiza la pantalla.",permiso:"Tu usuario no puede hacer esto.",sin_datos:"Falta que el cliente envíe sus datos.",config:"Primero confirma la configuración.",solicitud:"Espera: se pidió anular o corregir este pedido.",anulada:"Este pedido fue anulado."};
const msg=e=>MSGS[e.message]||"No se pudo guardar. Revisa el internet e intenta de nuevo.";
/* Reimprimir solo una parte: rango de bultos (p. ej. del 47 al 65 si se acabó el rollo) y/o flechas extra. */
function reimprimir(o,soloFlechas){
  const n=Math.max(1,o.bultos||1), sug=o.flechas||n*2;
  const st={desde:1,hasta:n,bultos:!soloFlechas,flechas:soloFlechas?2:sug};
  const p=TLConfirm({titulo:(soloFlechas?"Imprimir más flechas · ":"Reimprimir · ")+o.codigo,
    html:(soloFlechas?'':'<label class="rep-op"><input type="checkbox" id="rep-b" checked> Etiquetas de bulto</label>'+
      '<div class="rep-rango" id="rep-r"><span>Desde el bulto</span><input type="tel" inputmode="numeric" id="rep-d" value="1"><span>hasta el</span><input type="tel" inputmode="numeric" id="rep-h" value="'+n+'"><span>de '+n+'</span></div>'+
      '<p class="rep-ayuda">Si se acabó el rollo, escribe en "Desde" el número de la primera etiqueta que no salió.</p>')+
      '<label class="rep-op">'+(soloFlechas?'¿Cuántas flechas más?':'Etiquetas de flechas')+'</label>'+
      '<div class="stepper rep-st"><button type="button" aria-label="Una menos">−</button><input type="tel" inputmode="numeric" id="rep-f" value="'+st.flechas+'"><button type="button" aria-label="Una más">+</button></div>',
    si:"🖨️ Imprimir",no:"Cancelar"});
  const q=s=>document.querySelector(".tlc "+s), num=(v,def)=>{const x=parseInt(v,10); return isNaN(x)?def:x;};
  const f=q("#rep-f"), [m,ma]=document.querySelectorAll(".tlc .rep-st button");
  m.onclick=()=>{f.value=Math.max(0,num(f.value,0)-1); st.flechas=num(f.value,0);}; ma.onclick=()=>{f.value=Math.min(99,num(f.value,0)+1); st.flechas=num(f.value,0);};
  f.oninput=()=>{st.flechas=Math.max(0,num(f.value,0));};
  if(!soloFlechas){ q("#rep-b").onchange=e=>{st.bultos=e.target.checked; q("#rep-r").style.opacity=st.bultos?1:.4;};
    q("#rep-d").oninput=e=>{st.desde=num(e.target.value,1);}; q("#rep-h").oninput=e=>{st.hasta=num(e.target.value,n);}; }
  p.then(r=>{ if(!r.ok) return;
    const desde=Math.max(1,Math.min(n,st.desde)), hasta=Math.max(desde,Math.min(n,st.hasta));
    if(!st.bultos&&!st.flechas){ toast("No hay nada que imprimir"); return; }
    TLEtiq.imprimir([Object.assign({},o,st.bultos?{_desde:desde,_hasta:hasta}:{_sinBultos:true},{_flechas:st.flechas})]);
    toast("🖨️ "+(st.bultos?"Bultos "+desde+" a "+hasta:"")+(st.bultos&&st.flechas?" + ":"")+(st.flechas?st.flechas+" flechas":"")); });
}
function reemplazar(o){ ordenes=ordenes.map(x=>x.codigo===o.codigo?o:x); }
const TEXTOS={Alistado:"¿Ya está alistado "+"{c}?",Embalado:"¿Ya está embalado {c}?",Listo:"¿{c} ya está listo para salir?",Despachado:"¿{c} ya salió del almacén?",Pendiente:"¿Volver {c} a Nuevos?",Alistadox:"¿Volver {c} a Alistados?"};
async function estado(o,est,bultos,btn){
  const vuelta=(est==="Alistado"&&o.estado==="Embalado");
  const sin=est==="Embalado"&&sinEmb(o);
  const r=await TLConfirm({titulo:(TEXTOS[vuelta?"Alistadox":(sin?"Listo":est)]||"¿Confirmas?").replace("{c}",o.codigo),texto:est==="Embalado"?(sin?bultos+" pieza"+(bultos>1?"s":"")+" · sin embalaje, no lleva etiquetas":bultos+" bulto"+(bultos>1?"s":"")):"",si:"Sí",no:"No"});
  if(!r.ok) return;
  if(btn) btn.disabled=true;
  try{ const j=await api({action:"estado",codigo:o.codigo,estado:est,bultos}); reemplazar(j.orden); recordar(); pintar();
    toast({Alistado:"✓ "+o.codigo+" alistado",Embalado:sin?"✅ "+o.codigo+" listo para salir"+(j.orden.c?"":" · falta que el cliente envíe sus datos"):"📦 "+o.codigo+" embalado"+(j.orden.c?" · ya puedes imprimir sus etiquetas":" · las etiquetas saldrán cuando el cliente envíe sus datos"),Despachado:"🚚 "+o.codigo+" despachado",Pendiente:o.codigo+" volvió a Nuevos"}[est]||est); }
  catch(e){ if(btn) btn.disabled=false; toast(msg(e)); }
}

/* ---------- avisos ---------- */
const firma=o=>o.estado+"|"+(o.c?1:0);
function recordar(){ previo={}; ordenes.forEach(o=>previo[o.codigo]=firma(o)); }
function detectar(){
  if(previo){
    const nuevos=ordenes.filter(o=>!previo[o.codigo]&&o.estado==="Pendiente");
    const listas=ordenes.filter(o=>o.c&&o.estado==="Embalado"&&previo[o.codigo]&&previo[o.codigo].endsWith("|0"));
    if(nuevos.length){ sonar(SONIDO_NUEVO); toast("📦 "+(nuevos.length===1?"Pedido nuevo: "+nuevos[0].codigo:nuevos.length+" pedidos nuevos")); }
    else if(listas.length){ sonar(SONIDO_ETIQ); toast("🖨️ Ya puedes imprimir las etiquetas de "+listas.map(o=>o.codigo).join(", ")); }
  }
}

/* ---------- carga ---------- */
async function cargar(){
  try{
    const r=await fetch(TL.API_URL+"?action=list&pin="+encodeURIComponent(PIN)); const j=await r.json();
    if(!j.ok){ sinAcceso("Tu usuario no tiene acceso a Alistar pedidos. Pide a la administración el rol «Almacén» en Despachos."); return; }
    U=j.usuario; $("#u-nombre").textContent=U.nombre;
    if(!(U.roles||[U.rol]).some(r=>r==="almacen"||r==="admin")){ sinAcceso("Esta pantalla es para el almacén. Los vendedores usan Despachos desde el inicio."); return; }
    // la muestra (OM) aparece recién cuando un supervisor la aprueba
    ordenes=j.ordenes.filter(o=>!(o.tipo==="OM"&&o.aprob&&o.aprob.estado!=="Aprobada")); const prev=previo; detectar(); pintar(); recordar(); if(!prev) recordar();
    const h=new Date(); $("#sync").textContent="Actualizado "+String(h.getHours()).padStart(2,"0")+":"+String(h.getMinutes()).padStart(2,"0");
  }catch(e){ $("#sync").textContent="Sin conexión"; }
}
function sinAcceso(t){ $("#sin-acceso").hidden=false; $("#sin-acceso").innerHTML=esc(t)+' <a href="'+PORTAL+'">Volver al inicio</a>'; document.querySelectorAll(".alm-view").forEach(v=>v.hidden=true); $(".alm-tabs").hidden=true; }

function tab(n){ vista=n; document.querySelectorAll(".alm-tabs button").forEach(b=>b.setAttribute("aria-selected",b.dataset.tab===n));
  document.querySelectorAll(".alm-view").forEach(v=>v.hidden=v.id!=="v-"+n); window.scrollTo(0,0); }
document.querySelectorAll(".alm-tabs button").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
const ini=new URLSearchParams(location.search).get("vista"); if(["alistar","imprimir","hoy"].includes(ini)) tab(ini);
$("#prueba").onclick=()=>TLEtiq.imprimir([{codigo:"OD-0000",fecha:hoyTxt()+" 00:00",bultos:1,embalaje:"Con embalaje",
  c:{comprobante:"Factura",nombre:"Empresa de prueba SAC",tipoDoc:"RUC",doc:"20601457785",tel:"999999999",destino:"Provincia",ciudad:"Huancayo",agencia:"Shalom",entrega:"Recojo en agencia",sede:"Sede El Tambo",atencion:{nombre:"Persona de prueba",doc:"12345678",tel:"999999999"}}}]);

cargar();
setInterval(()=>{ if(document.visibilityState==="visible") cargar(); },20000);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") cargar(); });
})();
