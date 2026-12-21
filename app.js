/* Transline · Órdenes de despacho · v2 (app del equipo) */
(function(){
const $ = s => document.querySelector(s);
const LS = { get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}} };
const esc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pad = n => String(n).padStart(2,"0");
const ESTADOS = ["Pendiente","Alistado","Embalado","Despachado"];
const PAGOS = ["Cancelado","Crédito","Adelanto 50% · saldo en agencia","Adelanto · saldo antes de despachar","Contraentrega","Pendiente"];
const pagoTxt = o => o.pago==="Crédito" ? "Crédito a "+(o.creditoDias||"?")+" días" : o.pago;
const sinVentaT = () => S.tipoOrden==="Cambio anticipado"||S.tipoOrden==="Muestra";
const fDesp = o => { const s=String((o.t&&o.t.Despachado)||"").split(" ")[0].split("/"); return s.length===3?new Date(+s[2],+s[1]-1,+s[0]):null; };
const mVence = o => { const f=fDesp(o); return f&&o.muestra?new Date(f.getTime()+o.muestra.dias*86400000):null; };
const mAfuera = o => o.tipo==="OM"&&(o.estado==="Despachado"||o.estado==="Entregado")&&netos(o).some(x=>x.q>0);
const fmtF = d => d?String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear():"";
function mEstado(o){ const v=mVence(o); if(!v) return {txt:"vence "+o.muestra.dias+" días después de salir",cls:"aviso"};
  const d=Math.ceil((v-Date.now())/86400000);
  return d<0?{txt:"VENCIDA hace "+(-d)+(-d===1?" día":" días")+" ("+fmtF(v)+")",cls:"alerta",venc:true}:{txt:"vence "+fmtF(v)+" · "+(d===0?"hoy":"faltan "+d+(d===1?" día":" días")),cls:d<=2?"alerta":"aviso"}; }
const horarioTxt = o => [o.fechaEntrega?o.fechaEntrega.split("-").reverse().join("/"):"", o.horario||""].filter(Boolean).join(" · ");
const netos = o => { const n=o.productos.map(x=>Object.assign({},x)); (o.ajustes||[]).forEach(a=>a.items.forEach(it=>{ if(n[it.i]) n[it.i].q=Math.max(0,n[it.i].q-it.q); })); return n; };
const diasCredito = () => { const n=parseInt(($("#credito-dias")||{}).value,10); return n>0&&n<=180?n:0; };
const PAGO_BLOQUEA = ["Pendiente","Adelanto · saldo antes de despachar"];
const bloqueaSalida = o => PAGO_BLOQUEA.includes(o.pago);
const EXTRA_KEY = "tl_extra";
const key = p => p.n+"|"+(p.s||"");

/* Sesión compartida con el portal Transline (un solo PIN para todos los módulos) */
const leerPortal = () => { try { return JSON.parse(localStorage.getItem("tl_portal")||"null"); } catch(e){ return null; } };
let PIN = (leerPortal()||{}).pin || "";
if(PIN && LS.get("tl_ultimo_pin","")!==PIN){            // otra persona entró en este equipo: se limpia lo guardado
  ["tl_usuario","tl_ordenes2","tl_estados3","tl_nuevos"].forEach(k=>{try{localStorage.removeItem(k)}catch(e){}});
  LS.set("tl_ultimo_pin",PIN);
}
let U = LS.get("tl_usuario",null);           // {nombre, rol}
let ordenes = LS.get("tl_ordenes2",[]);
let catalogo = (LS.get("tl_catalogo",null)||CAT_BASE).concat(LS.get(EXTRA_KEY,[]));
let catSel = "";
let agencias = LS.get("tl_agencias",[]);
let clientesProm=null;
const listaClientes = () => (clientesProm = clientesProm || fetch(TL.API_URL+"?action=listaClientes&pin="+encodeURIComponent(PIN)).then(r=>r.json()).then(j=>j.ok?j.data:[]).catch(()=>{ clientesProm=null; return []; }));
const opForm = (sinVenta, drop) => ({ agencias, sinVenta: !!sinVenta, dropship: !!drop, listaClientes, buscarCliente: async doc => { const r=await fetch(TL.API_URL+"?action=buscarCliente&pin="+encodeURIComponent(PIN)+"&doc="+doc); const j=await r.json(); return j.ok?j.cliente:null; } });
let nuevos = new Set(LS.get("tl_nuevos",[]));
let estadosPrev = LS.get("tl_estados4",null);
let formNueva = null, formDatos = null, ordenDatos = null;
const S = { compLink:"Boleta", canal:"Directa", cfgModo:"Personalizada", lineas:[], pago:"Cancelado", embalaje:"Automático", quien:"El cliente (link)", destino:"", tipoOrden:"Venta", mFinal:"Devolver", mFlete:"Transline" };
let creada = null, hechos = new Set();

/* ---------- utilidades ---------- */
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove("show"),2800)}
function idTemporal(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function abrir(url){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();a.remove()}
function abrirWA(txt,tel){ tel=(tel||"").replace(/\D/g,""); if(tel&&tel.length===9) tel="51"+tel; abrir("https://wa.me/"+tel+"?text="+encodeURIComponent(txt)); }
async function copiar(txt){try{await navigator.clipboard.writeText(txt);return true}catch(e){const ta=document.createElement("textarea");ta.value=txt;ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand("copy")}catch(_){}ta.remove();return ok}}
function linkCliente(o){ return new URL("cliente.html?t="+o.token, location.href).href; }
function qrURL(o){ return new URL("./#o="+o.codigo, location.href).href; }
function rol(...r){ return !!U && (U.roles||[U.rol]).some(x=>r.includes(x)); }
const soloAlmacen = () => rol("almacen") && !rol("vendedor","admin");
function claseEstado(e){ return {"Esperando cliente":"esperando","Pendiente":"pendiente","Alistado":"alistado","Embalado":"embalado","Despachado":"despachado","Anulada":"anulada"}[e]||""; }
const ERRORES={aprobacion:"Esta muestra aún no está aprobada.",propia:"Tú creaste esta muestra: debe aprobarla otra persona con permiso para aprobar muestras.",muestra:"Escribe el motivo de la muestra.",motivo:"Explica qué pasó (al menos 10 letras).",estado:"Esta orden ya no está en un estado que permita este cambio.",pago:"Falta el pago: el pedido no puede salir hasta confirmarlo.",pagado:"El pedido ya está pagado.",permiso:"Tu usuario no tiene permiso para esto.",sin_datos:"Falta que el cliente complete sus datos.",anulada:"La orden está anulada.",despachado:"La orden ya salió: se gestiona como devolución.",solicitud:"Hay una solicitud de anulación o corrección pendiente.",ya_solicitada:"Ya hay una solicitud pendiente para esta orden.",motivo:"Escribe el motivo (al menos 10 caracteres).",propia:"No puedes aprobar tu propia solicitud. Debe hacerlo otro supervisor.",config:"Falta confirmar la configuración de las luminarias.",sin_solicitud:"La solicitud ya fue resuelta."};
const msgError=e=>ERRORES[e.message]||"No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";

async function api(body){
  const r=await fetch(TL.API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(Object.assign({pin:PIN},body))});
  const j=await r.json(); if(!j.ok){const e=new Error(j.error||"error");e.j=j;throw e} return j;
}
function reemplazar(o){ ordenes=[o,...ordenes.filter(x=>x.codigo!==o.codigo)]; LS.set("tl_ordenes2",ordenes); }

/* ---------- sonido y alertas (capa 2) ---------- */
let audio=null;
function prepararAudio(){ try{ if(!audio) audio=new (window.AudioContext||window.webkitAudioContext)(); if(audio.state==="suspended") audio.resume(); }catch(e){} }
document.addEventListener("pointerdown",prepararAudio,{passive:true});
function sonar(){
  try{ prepararAudio(); if(!audio) return; const t=audio.currentTime;
    [[880,0],[1175,.18],[1568,.36]].forEach(([f,d])=>{const o=audio.createOscillator(),g=audio.createGain();o.type="sine";o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t+d);g.gain.exponentialRampToValueAtTime(.35,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.28);
      o.connect(g).connect(audio.destination);o.start(t+d);o.stop(t+d+.3)}); }catch(e){}
  try{ navigator.vibrate&&navigator.vibrate([200,100,200]); }catch(e){}
}
function firma(o){ return o.estado+"|"+(o.c?1:0)+"|"+(o.sol?o.sol.estado:"")+"|"+(o.aprob?o.aprob.estado:""); }
const omPend = o => o.tipo==="OM"&&o.aprob&&o.aprob.estado==="Por aprobar"&&o.estado!=="Anulada";
function detectarCambios(){
  const actual={}; ordenes.forEach(o=>actual[o.codigo]=firma(o));
  if(estadosPrev){
    const datosV=[], nuevasA=[], listasA=[], solNuevas=[], solResueltas=[], omNuevas=[], omResueltas=[];
    ordenes.forEach(o=>{
      const antes=estadosPrev[o.codigo], p=antes?antes.split("|"):null, teniaDatos=p&&p[1]==="1";
      if(o.c && antes!==undefined && !teniaDatos){
        if(rol("vendedor","admin") && (rol("admin")||o.vendedor===U.nombre)){ datosV.push(o); nuevos.add(o.codigo); }
        if(rol("almacen","admin") && o.estado==="Embalado" && o.bultos) listasA.push(o);
      }
      if(antes===undefined && soloAlmacen() && !omPend(o)) nuevasA.push(o);
      const apAntes=p?(p[3]||""):undefined, apAhora=o.aprob?o.aprob.estado:"";
      if(apAhora==="Por aprobar" && apAntes!=="Por aprobar" && rol("aprobarOM") && o.vendedor!==U.nombre && o.estado!=="Anulada") omNuevas.push(o);
      if(apAntes==="Por aprobar" && (apAhora==="Aprobada"||apAhora==="Rechazada") && o.vendedor===U.nombre) omResueltas.push(o);
      const solAntes=p?p[2]:"", solAhora=o.sol?o.sol.estado:"";
      if(solAhora==="Solicitada" && solAntes!=="Solicitada" && rol("supervisor") && o.sol.por!==U.nombre) solNuevas.push(o);
      if(solAntes==="Solicitada" && (solAhora==="Aprobada"||solAhora==="Rechazada") && o.sol.por===U.nombre) solResueltas.push(o);
    });
    if(omResueltas.length){ sonar(); const o=omResueltas[0]; toast(o.aprob.estado==="Aprobada"?"✅ Muestra "+o.codigo+" aprobada por "+o.aprob.por+": ya puedes enviarla a Envíos":"❌ Muestra "+o.codigo+" rechazada: "+(o.aprob.comentario||"")); }
    else if(omNuevas.length){ sonar(); toast("🧪 Muestra por aprobar: "+omNuevas.map(o=>o.codigo).join(", ")); }
    else if(solResueltas.length){ sonar(); const o=solResueltas[0]; toast((o.sol.estado==="Aprobada"?"✅ Aprobada: ":"❌ Rechazada: ")+(o.sol.tipo==="anulacion"?"anulación":"corrección")+" de "+o.codigo); }
    else if(solNuevas.length){ sonar(); toast("🔔 Nueva solicitud por revisar: "+solNuevas.map(o=>o.codigo).join(", ")); }
    else if(datosV.length){ sonar(); toast(datosV.length===1?"✅ "+datosV[0].codigo+": "+datosV[0].c.nombre+" completó sus datos":"✅ "+datosV.length+" clientes completaron sus datos"); }
    else if(listasA.length){ sonar(); toast("🏷️ Etiquetas listas para imprimir: "+listasA.map(o=>o.codigo).join(", ")); }
    else if(nuevasA.length){ sonar(); toast(nuevasA.length===1?"📦 Nueva orden para alistar: "+nuevasA[0].codigo:"📦 "+nuevasA.length+" órdenes nuevas para alistar"); }
  }
  estadosPrev=actual; LS.set("tl_estados4",actual); LS.set("tl_nuevos",[...nuevos]);
  document.title=(nuevos.size?"("+nuevos.size+") ":"")+"Órdenes de despacho · Transline";
}
function visto(cod){ if(nuevos.delete(cod)){ LS.set("tl_nuevos",[...nuevos]); document.title=(nuevos.size?"("+nuevos.size+") ":"")+"Órdenes de despacho · Transline"; } }

/* ---------- mensajes ---------- */
function destinoDe(o){ return o.c ? o.c.destino : (o.destinoPrev||""); }
function msgLink(o){
  if(o.tipo==="OM") return "Hola 👋, te saluda *Transline*.\n\nPara enviarte la muestra *"+o.codigo+"*, completa tus datos de envío aquí:\n"+linkCliente(o)+"\n\nTe tomará menos de un minuto.";
  return "Hola 👋, gracias por tu compra en *Transline*.\n\nPara emitir tu comprobante y preparar tu pedido *"+o.codigo+"*, completa tus datos aquí:\n"+linkCliente(o)+"\n\nTe tomará menos de un minuto.";
}
/* Grupo de Envíos (almacén): ligero, sin datos de facturación ni del cliente */
function msgEnvios(o){
  const c=o.c, L=[], d=destinoDe(o);
  L.push("📦 *"+o.codigo+"* · "+o.vendedor);
  if(o.tipo==="OCA") L.push("🔁 *CAMBIO ANTICIPADO*"+(o.caso?" · "+o.caso:"")+" · sin cobro");
  if(o.tipo==="OC"||o.tipo==="OG") L.push("🔁 *ENVÍO POR GARANTÍA* · "+o.caso);
  if(o.tipo==="OM") L.push("🧪 *MUESTRA EN PRÉSTAMO · NO FACTURAR*"+(o.muestra&&o.muestra.flete==="Cliente"?" · flete lo paga el cliente":""));
  if(d==="Provincia"){ const ciudad=c&&c.ciudad?" – "+c.ciudad:""; const ag=c&&c.agencia?c.agencia+(c.entrega==="Entrega a domicilio"?" · a domicilio":(c.sede?" ("+c.sede+")":"")):"Agencia por confirmar"; L.push("📍 Provincia"+ciudad+" · "+ag); }
  else if(d==="Lima"){ L.push("📍 Lima"+(c?(c.entrega==="Recojo en tienda"?" · Recojo en tienda":(c.distrito?" – "+c.distrito:"")):"")); }
  else L.push("📍 Destino por confirmar");
  if(o.embalaje) L.push("🎁 "+o.embalaje+(o.embalaje==="Sin embalaje"?" (no lleva etiquetas)":""));
  if(horarioTxt(o)) L.push("🕒 *Entregar: "+horarioTxt(o)+"*");
  if(o.pago==="Contraentrega") L.push("💵 *CONTRAENTREGA*: cobrar al entregar");
  if(o.pago==="Crédito") L.push("💳 *Crédito a "+(o.creditoDias||"?")+" días*");
  if(bloqueaSalida(o)) L.push("⛔ *No sale hasta confirmar el pago* (se puede alistar y embalar)");
  L.push("");
  const total=o.productos.reduce((a,x)=>a+(+x.q||0),0);
  L.push("🛒 *"+total+" producto"+(total===1?"":"s")+":*");
  o.productos.forEach(x=>L.push("• "+TLprod(x)));
  if(o.config&&o.config.fabrica){ L.push(""); L.push("⚙️ Configuración de fábrica: *no necesita configurar drivers*"); }
  else if(o.config){ L.push(""); L.push("⚙️ *Requiere configuración de drivers* · "+(o.config.lugar||"")+" · altura "+(o.config.altura||"—")+" m"); }
  if(o.obs){ L.push(""); L.push("📝 "+o.obs); }
  return L.join("\n");
}
/* Grupo de Comprobantes (comercial): todos los datos para factura, boleta y guía */
function msgComprobantes(o){
  const c=o.c||{}, L=[];
  L.push("📄 *"+o.codigo+"* · "+o.vendedor);
  if(o.canal==="Dropshipping") L.push("🛒 *DROPSHIPPING* · comprobante para el distribuidor: *"+o.distribuidor+"*");
  if(o.tipo==="OM") L.push("🧪 *MUESTRA EN PRÉSTAMO* · *NO FACTURAR*: solo guía de remisión"+(o.muestra?"\n📅 Plazo: "+o.muestra.dias+" días · "+o.muestra.final+" · flete: "+(o.muestra.flete==="Cliente"?"lo paga el cliente":"Transline")+"\n🎯 "+o.muestra.motivo:""));
  else if(o.tipo&&o.tipo!=="OD") L.push("🔁 *"+(o.tipo==="OCA"?"Cambio anticipado":"Envío por garantía")+"*"+(o.caso?" · "+o.caso:"")+" · sin venta: solo guía de remisión");
  if(o.sinSalida) L.push("🧪 *Venta de la muestra "+o.sinSalida+"*: los productos ya están con el cliente. *Solo comprobante, sin guía de remisión.*");
  L.push("");
  L.push("🧾 *"+(c.comprobante||"—").toUpperCase()+"*");
  L.push("🧑 *"+(c.nombre||"—")+"*");
  L.push((c.doc?"🪪 "+(c.tipoDoc||"DNI")+" "+c.doc+"  |  ":"")+"📞 "+(c.tel||""));
  if(c.atencion&&c.atencion.nombre) L.push("👉 *"+(o.canal==="Dropshipping"?"Recibe":"Atención a")+":* "+c.atencion.nombre+" · "+(c.atencion.tipo==="Empresa"?"RUC ":"DNI ")+c.atencion.doc+" · Tel. "+c.atencion.tel+(c.atencion.contacto?" · Contacto: "+c.atencion.contacto:""));
  L.push("");
  if(c.destino==="Provincia"){ L.push("📍 *PROVINCIA – "+(c.ciudad||"").toUpperCase()+"*");
    if(c.entrega==="Entrega a domicilio"){ L.push("🚚 Agencia: "+c.agencia+" · entrega a domicilio"); L.push("🏠 "+(c.direccion||"")+(c.distrito?", "+c.distrito:"")+(c.referencia?" (Ref.: "+c.referencia+")":"")); }
    else L.push("🚚 Agencia: "+c.agencia+(c.sede?" ("+c.sede+")":"")); }
  else if(c.entrega==="Recojo en tienda") L.push("📍 *LIMA – RECOJO EN TIENDA*");
  else { L.push("📍 *LIMA – "+(c.distrito||"").toUpperCase()+"*"); L.push("🏠 "+(c.direccion||"")+(c.referencia?" (Ref.: "+c.referencia+")":"")); }
  L.push("");
  L.push("🛒 *Productos:*");
  o.productos.forEach(x=>L.push("• "+TLprod(x)+(x.pu?" · S/ "+x.pu.toFixed(2)+" c/u = *S/ "+(x.pu*x.q).toFixed(2)+"*":"")));
  const tot=o.productos.reduce((a,x)=>a+(x.pu||0)*x.q,0);
  if(tot) L.push("💵 *Total: S/ "+tot.toFixed(2)+"* (precios con IGV)");
  L.push(""); L.push("💰 *Pago:* "+pagoTxt(o)); if(o.obs) L.push("📝 *Obs.:* "+o.obs);
  return L.join("\n");
}
/* ---------- catálogo ---------- */
function llenarDistribuidores(){ const dl=$("#lista-distribuidores"); if(dl) dl.innerHTML=[...new Set(ordenes.map(o=>o.distribuidor).filter(Boolean))].map(n=>'<option value="'+esc(n)+'">').join(""); }
function llenarModelos(){ llenarDistribuidores(); const dl=$("#lista-modelos"); if(dl) dl.innerHTML=catalogo.map(p=>'<option value="'+esc(p.n)+'">').join(""); }
function renderCats(){ llenarModelos();
  const el=$("#cats");el.innerHTML="";
  ["Todos",...new Set(catalogo.map(p=>p.c))].forEach(c=>{const b=document.createElement("button");b.type="button";b.textContent=c;
    const val=c==="Todos"?"":c;b.setAttribute("aria-pressed",catSel===val);b.onclick=()=>{catSel=val;renderCats();renderCat()};el.appendChild(b)});
}
function renderCat(){
  const raw=$("#buscar").value.trim(),q=raw.toLowerCase(),el=$("#catalogo");el.innerHTML="";
  const list=catalogo.filter(p=>(!catSel||p.c===catSel)&&(!q||(p.n+" "+p.s).toLowerCase().includes(q)));
  if(!list.length)el.innerHTML='<span class="empty">No hay productos con ese nombre o SKU.</span>';
  list.forEach(p=>{const b=document.createElement("button");b.type="button";const ln=S.lineas.find(l=>key(l)===key(p));b.className=ln?"in":"";
    b.innerHTML=(ln?"✓ "+ln.q+" × ":"+ ")+esc(p.n)+(p.s||p.st!=null?'<small>'+esc(p.s||"")+(p.st!=null?' · stock '+p.st:'')+'</small>':'');b.onclick=()=>addLinea(p);el.appendChild(b)});
  const exacto=catalogo.some(p=>p.n.toLowerCase()===q||(p.s&&p.s.toLowerCase()===q));
  $("#addrow").hidden=!q||exacto; if(q&&!exacto)$("#agregar-nuevo").textContent="Agregar “"+raw+"”";
}
function addLinea(p){ if(S.deMuestra){ toast("En la venta de una muestra solo van los productos que ya tiene el cliente. Para otros productos, crea una orden aparte."); return; } const ln=S.lineas.find(l=>key(l)===key(p));if(ln)ln.q++;else S.lineas.push({p:p.n,n:p.n,s:p.s||"",q:1,st:p.st,pu:p.pv||0,cfg:!!p.cfg,pastoral:!!p.pastoral,tuboTipo:p.tubo||"",vaTubo:null,tuboQ:1,tuboPropio:false});renderLineas();sync()}
function renderLineas(){
  const el=$("#lineas");el.innerHTML="";
  if(!S.lineas.length) el.innerHTML='<li class="empty">Toca un producto de la lista para agregarlo.</li>';
  S.lineas.forEach((l,i)=>{const li=document.createElement("li");
    li.innerHTML='<span class="name">'+esc(l.p)+(l.cfg?' ⚙️':'')+(l.s?'<small class="sku">'+esc(l.s)+'</small>':'')+(l.st!=null&&l.q>l.st?'<small class="sin-stock">⚠️ En SUSII hay '+l.st+' en stock</small>':'')+'</span><div class="step"><button type="button" aria-label="Quitar uno">−</button><input type="tel" inputmode="numeric" aria-label="Cantidad" value="'+l.q+'"><button type="button" aria-label="Agregar uno">+</button></div>';
    const b=li.querySelectorAll("button"),inp=li.querySelector("input");
    b[0].onclick=()=>{l.q--;if(l.q<=0)S.lineas.splice(i,1);renderLineas();sync()};
    b[1].onclick=()=>{ if(S.deMuestra&&l.q>=l.maxQ){ toast("El cliente tiene "+l.maxQ+" de este producto"); return; } l.q++;if(!l.tuboPropio)l.tuboQ=l.q;renderLineas();sync()};
    inp.onchange=()=>{let n=parseInt(inp.value,10); if(S.deMuestra&&n>l.maxQ){ n=l.maxQ; toast("El cliente tiene "+l.maxQ+" de este producto"); }if(!n||n<=0)S.lineas.splice(i,1);else{l.q=n;if(!l.tuboPropio)l.tuboQ=n;}renderLineas();sync()};
    el.appendChild(li);
    if(!sinVentaT()){ const pr=document.createElement("li"); pr.className="precio-li";
      pr.innerHTML='<label>Precio de venta c/u (con IGV)</label><span class="precio-in">S/ <input type="tel" inputmode="decimal" value="'+(l.pu||"")+'" placeholder="0.00" aria-label="Precio de '+esc(l.p)+'"></span>'+(l.pu>0?'<span class="precio-sub">= S/ '+(l.pu*l.q).toFixed(2)+'</span>':'');
      const ip=pr.querySelector("input"); ip.onchange=()=>{ l.pu=Math.max(0,parseFloat(String(ip.value).replace(",","."))||0); renderLineas(); sync(); };
      el.appendChild(pr); }
    if(l.pastoral){ const t=document.createElement("li"); t.className="tubo-li";
      const tipo=(l.tuboTipo||"").toLowerCase(), nom="tubo"+(l.tuboQ!==1?"s":"")+(tipo?" "+tipo+(l.tuboQ!==1?"s":""):"");
      t.innerHTML='<span class="tubo-q">¿Va con tubo?</span><span class="seg seg-mini"><button type="button" data-v="si" aria-pressed="'+(l.vaTubo===true)+'">Sí</button><button type="button" data-v="no" aria-pressed="'+(l.vaTubo===false)+'">No</button></span>'+
        (l.vaTubo?'<span class="tubo-n">'+l.tuboQ+' '+esc(nom)+' · <button type="button" class="tubo-cambiar">cambiar</button></span>':'');
      t.querySelectorAll(".seg-mini button").forEach(x=>x.onclick=()=>{ l.vaTubo=x.dataset.v==="si"; if(!l.tuboPropio) l.tuboQ=l.q; renderLineas(); sync(); });
      const cb=t.querySelector(".tubo-cambiar"); if(cb) cb.onclick=()=>{ const sp=t.querySelector(".tubo-n");
        sp.innerHTML='<input type="tel" inputmode="numeric" class="tubo-inp" value="'+l.tuboQ+'" aria-label="Cantidad de tubos"> tubos';
        const ii=sp.querySelector("input"); ii.focus(); ii.select();
        const ok=()=>{ const n=parseInt(ii.value,10); if(n>=0){ l.tuboQ=n; l.tuboPropio=n!==l.q; } renderLineas(); };
        ii.onblur=ok; ii.onkeydown=e=>{ if(e.key==="Enter") ii.blur(); }; };
      el.appendChild(t); }
  });
  renderCat();
}
$("#buscar").addEventListener("input",renderCat);
$("#agregar-nuevo").onclick=()=>{const v=$("#buscar").value.trim();if(!v)return;const p={n:v,s:"",c:"Otros"};const ex=LS.get(EXTRA_KEY,[]);ex.push(p);LS.set(EXTRA_KEY,ex);catalogo.push(p);$("#buscar").value="";renderCats();addLinea(p);toast("Producto agregado en este celular")};

/* ---------- nueva orden ---------- */
function chips(el,opts,k){el.innerHTML="";opts.forEach(o=>{const b=document.createElement("button");b.type="button";b.textContent=o;b.setAttribute("aria-pressed",S[k]===o);b.onclick=()=>{S[k]=o;chips(el,opts,k);sync()};el.appendChild(b)})}
function seg(el,k){el.querySelectorAll("button").forEach(b=>{b.setAttribute("aria-pressed",b.dataset.v===S[k]);b.onclick=()=>{S[k]=b.dataset.v;seg(el,k);sync()}})}
chips($("#pago"),PAGOS,"pago"); seg($("#embalaje"),"embalaje"); seg($("#quien"),"quien");
const necesitaConfig=()=>S.lineas.some(l=>l.cfg);
const lineaOrden=l=>Object.assign({p:l.p,s:l.s,q:l.q}, l.pu>0?{pu:l.pu}:{}, l.pastoral&&l.vaTubo!==null?{tubo:l.vaTubo?{tipo:l.tuboTipo||"",q:l.tuboQ}:{q:0}}:{});
function filasCfg(){ const q=c=>[...document.querySelectorAll("#cfg-niveles "+c)], h=q(".cfg-h"), p=q(".cfg-p");
  return h.map((x,i)=>({querySelector:sel=>sel===".cfg-h"?x:p[i]})); }
function leerConfig(){ return {lugar:$("#cfg-lugar").value.trim(),altura:$("#cfg-altura").value.trim(),responsable:$("#cfg-resp").value.trim(),
  niveles:filasCfg().map(f=>({h:f.querySelector(".cfg-h").value,p:f.querySelector(".cfg-p").value}))}; }
function cargarConfig(k){ S.cfgModo=k&&k.fabrica?"De fábrica":"Personalizada"; if($("#cfg-modo")) seg($("#cfg-modo"),"cfgModo"); $("#cfg-lugar").value=k?k.lugar:""; $("#cfg-altura").value=k?k.altura:""; $("#cfg-resp").value=k?k.responsable:"";
  filasCfg().forEach((f,i)=>{const n=k&&k.niveles&&k.niveles[i]; f.querySelector(".cfg-h").value=n&&n.h?n.h:""; f.querySelector(".cfg-p").value=n?n.p:"";}); totalCfg(); }
function totalCfg(){ const fs=filasCfg(); const t=fs.reduce((a,f)=>a+(parseFloat(f.querySelector(".cfg-h").value)||0),0);
  const ultimo=!fs[4].querySelector(".cfg-h").value; $("#cfg-total").textContent="Total: "+(Math.round(t*100)/100)+" h"+(ultimo?" + el nivel 5 hasta el amanecer":"")+(t>14?" · revisa: es más que una noche normal":""); }
function validarConfig(){
  if(!necesitaConfig()) return null;
  if(S.cfgModo==="De fábrica") return {fabrica:true};
  const k=leerConfig();
  if(!k.lugar||!k.altura||!k.responsable||k.niveles.some((n,i)=>(i<4&&!(parseFloat(n.h)>0))||!(parseInt(n.p,10)>0))){
    toast("Completa la configuración: lugar, altura, responsable, cantidad de los niveles 1 a 4 y los 5 porcentajes"); $("#box-config").scrollIntoView({block:"start",behavior:"smooth"}); return false; }
  return k;
}
document.addEventListener("input",e=>{ if(e.target.closest&&e.target.closest("#cfg-niveles")) totalCfg(); });
document.addEventListener("change",e=>{ if(e.target.closest&&e.target.closest("#cfg-niveles")) totalCfg(); });
function sync(){
  const corr=!!S.corrigiendo, yo=S.quien==="Los lleno yo";
  $("#box-cliente").hidden=corr; $("#box-link").hidden=yo; $("#box-yo").hidden=!yo; $("#box-destino").hidden=yo||corr||!!S.deMuestra;
  $("#box-config").hidden=!necesitaConfig(); $("#cfg-campos").hidden=S.cfgModo==="De fábrica";
  const oca=S.tipoOrden==="Cambio anticipado", om=S.tipoOrden==="Muestra", sv=oca||om, dem=!!S.deMuestra, drop=!sv&&!dem&&S.canal==="Dropshipping";
  $("#tipo-orden").closest("fieldset").hidden=dem;
  $("#box-canal").hidden=sv||corr||dem; $("#box-comp-link").hidden=sv; $("#box-drop").hidden=!drop;
  $("#box-oca").hidden=!oca||corr; $("#box-muestra").hidden=!om||corr; $("#pago").hidden=sv; $("#pago-oca").hidden=!oca; $("#pago-om").hidden=!om;
  $("#box-credito").hidden=sv||S.pago!=="Crédito";
  $("#banner-dem").hidden=!dem; if(dem) $("#dem-cod").textContent=S.deMuestra.codigo;
  ["#buscar","#cats","#catalogo"].forEach(q=>{ const e=$(q); if(e) e.hidden=dem; }); if($("#leg-prod")) $("#leg-prod").textContent=dem?"Productos que compra":"Productos a alistar";
  ["#embalaje",".horario-box"].forEach(q=>{ const e=$(q); if(e){ e.hidden=dem; const pv=e.previousElementSibling; if(q==="#embalaje"&&pv) pv.hidden=dem; const nx=e.nextElementSibling; if(q==="#embalaje"&&nx&&nx.classList.contains("hint")) nx.hidden=dem; } });
  const modoForm=sv+"|"+drop+"|"+dem;
  if(formNueva&&formNueva._modo!==modoForm){ $("#form-nueva").innerHTML=""; formNueva=null; }
  if(yo&&!corr&&!formNueva){ formNueva=FormCliente($("#form-nueva"),S.prefillC||(S.destino?{destino:S.destino}:null),opForm(sv,drop)); formNueva._modo=modoForm; }
  const falta=[]; if(!S.lineas.length) falta.push("productos"); if(!corr&&!yo&&!S.destino&&!S.deMuestra) falta.push("Lima o Provincia");
  $("#missing").textContent=falta.length?"Falta: "+falta.join(", "):"";
  $("#enviar").disabled=!!falta.length; $("#enviar").textContent=corr?"Guardar corrección":"Crear orden";
}
function limpiarNueva(){ if($("#credito-dias")) $("#credito-dias").value=""; ponerHorario("","");  S.compLink="Boleta"; if($("#comp-link")) seg($("#comp-link"),"compLink"); S.canal="Directa"; if($("#canal")) seg($("#canal"),"canal"); if($("#distribuidor")) $("#distribuidor").value=""; S.tipoOrden="Venta"; if($("#tipo-orden")) seg($("#tipo-orden"),"tipoOrden"); S.deMuestra=null; S.prefillC=null; S.mFinal="Devolver"; S.mFlete="Transline"; seg($("#m-final"),"mFinal"); seg($("#m-flete"),"mFlete"); if($("#m-dias")) $("#m-dias").value="15"; if($("#m-motivo")) $("#m-motivo").value="";
seg($("#cfg-modo"),"cfgModo"); ["#oca-caso","#oca-modelo"].forEach(id=>{ if($(id)) $(id).value=""; }); if($("#oca-q")) $("#oca-q").value="1"; S.lineas=[]; S.pago="Cancelado"; S.embalaje="Automático"; S.destino=""; S.corrigiendo=null; $("#banner-corr").hidden=true;
  chips($("#pago"),PAGOS,"pago"); seg($("#embalaje"),"embalaje"); seg($("#destino-nueva"),"destino");
  ["#obs","#tel-cliente","#buscar"].forEach(id=>$(id).value=""); cargarConfig(null); if(formNueva){ $("#form-nueva").innerHTML=""; formNueva=null; } renderLineas(); sync(); }
seg($("#destino-nueva"),"destino");
seg($("#tipo-orden"),"tipoOrden");
seg($("#m-final"),"mFinal"); seg($("#m-flete"),"mFlete");
document.querySelectorAll("#m-dias-rapido button").forEach(b=>b.onclick=()=>{ $("#m-dias").value=b.dataset.d; });
$("#dem-cancelar").onclick=()=>{ limpiarNueva(); tab("ordenes"); };
seg($("#cfg-modo"),"cfgModo");
seg($("#canal"),"canal");
seg($("#comp-link"),"compLink");
function ponerHorario(h,f){ if($("#horario")) $("#horario").value=h||""; if($("#fecha-entrega")) $("#fecha-entrega").value=f||""; marcarHorario(); }
function marcarHorario(){ const v=($("#horario")||{}).value||""; document.querySelectorAll("#horario-rapido button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.h===v)); }
document.querySelectorAll("#horario-rapido button").forEach(b=>b.onclick=()=>{ $("#horario").value=$("#horario").value===b.dataset.h?"":b.dataset.h; marcarHorario(); });
if($("#horario")) $("#horario").addEventListener("input",marcarHorario);
const leerHorario = () => ({ horario:(($("#horario")||{}).value||"").trim(), fechaEntrega:($("#fecha-entrega")||{}).value||"" });
document.querySelectorAll("#credito-rapido button").forEach(b=>b.onclick=()=>{ $("#credito-dias").value=b.dataset.d; });
let idPendiente=null;
async function crearOrden(){
  if(S.corrigiendo) return guardarCorreccion();
  if(!S.lineas.length){ toast("Agrega al menos un producto"); return; }
  if(S.lineas.some(l=>l.pastoral&&l.vaTubo===null)){ toast("Indica si los equipos Pastoral van con tubo"); $("#lineas").scrollIntoView({block:"center",behavior:"smooth"}); return; }
  if(!sinVentaT()&&S.pago==="Crédito"&&!diasCredito()){ toast("Indica los días de crédito"); $("#credito-dias").focus(); return; }
  if(!sinVentaT()&&S.lineas.some(l=>!(l.pu>0))){ toast("Falta el precio de venta de algún producto"); $("#lineas").scrollIntoView({block:"center",behavior:"smooth"}); return; }
  if(S.tipoOrden==="Muestra"&&$("#m-motivo").value.trim().length<5){ toast("Escribe el motivo de la muestra"); $("#m-motivo").focus(); return; }
  if(S.tipoOrden==="Muestra"&&!(parseInt($("#m-dias").value,10)>0)){ toast("Indica el plazo de devolución en días"); $("#m-dias").focus(); return; }
  if(!sinVentaT()&&!S.deMuestra&&S.canal==="Dropshipping"&&!$("#distribuidor").value.trim()){ toast("Escribe el nombre del distribuidor"); $("#distribuidor").focus(); return; }
  const yo=S.quien==="Los lleno yo"; let c=null;
  if(yo){ c=formNueva.validar(); if(!c){ toast("Revisa los datos del cliente"); return; } }
  else if(!S.destino&&!S.deMuestra){ toast("Elige Lima o Provincia"); return; }
  const config=validarConfig(); if(config===false) return;
  const oca=S.tipoOrden==="Cambio anticipado";
  if(oca&&!$("#oca-modelo").value.trim()){ toast("Indica qué equipo con falla devolverá el cliente"); $("#oca-modelo").focus(); return; }
  if(oca&&$("#oca-caso").value.trim()&&!/^GAR-\d{4,}$/i.test($("#oca-caso").value.trim())){ toast("El caso debe tener el formato GAR-0023"); $("#oca-caso").focus(); return; }
  const om=S.tipoOrden==="Muestra";
  const r=await TLConfirm({titulo:oca?"¿Crear la orden de cambio anticipado (OCA)?":om?"¿Crear la orden de muestra (OM)?":S.deMuestra?"¿Crear la venta de la muestra "+S.deMuestra.codigo+"?":"¿Crear la orden?",
    texto:S.deMuestra?S.lineas.reduce((a,l)=>a+l.q,0)+" productos · no pasa por el almacén":S.lineas.reduce((a,l)=>a+l.q,0)+" productos · "+(yo?c.destino:S.destino)+(om?" · devolver en "+parseInt($("#m-dias").value,10)+" días":"")+(config?(config.fabrica?" · configuración de fábrica (no necesita configurar)":" · con configuración personalizada de drivers"):""),si:"Sí, crear"});
  if(!r.ok) return;
  idPendiente=idPendiente||idTemporal();
  const orden={idc:idPendiente,productos:S.lineas.map(lineaOrden),pago:S.pago,creditoDias:S.pago==="Crédito"?diasCredito():0,...leerHorario(),obs:$("#obs").value.trim(),
    telCliente:$("#tel-cliente").value.replace(/\D/g,""),embalajeModo:S.embalaje,destino:yo?c.destino:(S.destino||(S.prefillC&&S.prefillC.destino)||""),c,config,
    tipoOrden:S.tipoOrden,canal:S.canal,compPrev:!yo&&!sinVentaT()?S.compLink:"",deMuestra:S.deMuestra?{codigo:S.deMuestra.codigo,items:S.lineas.filter(l=>l.mi!=null).map(l=>({i:l.mi,q:l.q}))}:null,
    muestra:om?{dias:parseInt($("#m-dias").value,10),motivo:$("#m-motivo").value.trim(),final:S.mFinal,flete:S.mFlete}:null,distribuidor:$("#distribuidor").value.trim(),caso:$("#oca-caso").value.trim().toUpperCase(),devolver:oca?{modelo:$("#oca-modelo").value.trim(),q:$("#oca-q").value}:null};
  const b=$("#enviar"); b.disabled=true; b.textContent="Creando…";
  try{
    const j=await api({action:"crear",orden}); const o=j.orden; idPendiente=null;
    reemplazar(o); estadosPrev&&(estadosPrev[o.codigo]=firma(o)); LS.set("tl_estados4",estadosPrev); renderLista();
    limpiarNueva(); mostrarCreada(o);
  }catch(e){ toast(e.message==="pin"?"Tu PIN ya no es válido":msgError(e)); if(e.message==="pin"){ PIN=""; pedirPin("Tu PIN ya no es válido. Ingrésalo de nuevo."); } }
  sync();
}
$("#enviar").onclick=crearOrden;

/* ---------- corrección y anulación ---------- */
async function iniciarCorreccion(o){
  await cargar(true); o=ordenes.find(x=>x.codigo===o.codigo)||o;
  if(o.sol&&o.sol.estado==="Solicitada"){ toast(ERRORES.ya_solicitada); return; }
  limpiarNueva();
  S.corrigiendo=o.codigo; S.corrEstado=o.estado;
  S.lineas=o.productos.map(x=>{const cat=catalogo.find(p=>p.n===x.p&&(p.s||"")===(x.s||"")); const past=!!(cat&&cat.pastoral)||!!x.tubo;
    return {p:x.p,n:x.p,s:x.s||"",q:x.q,pu:x.pu||(cat&&cat.pv)||0,st:cat?cat.st:null,cfg:!!(cat&&cat.cfg),pastoral:past,tuboTipo:(x.tubo&&x.tubo.tipo)||(cat&&cat.tubo)||"",vaTubo:x.tubo?x.tubo.q>0:(past?null:null),tuboQ:x.tubo&&x.tubo.q?x.tubo.q:x.q,tuboPropio:!!(x.tubo&&x.tubo.q&&x.tubo.q!==x.q)};});
  if(o.config&&!S.lineas.some(l=>l.cfg)) S.lineas.forEach(l=>l.cfg=true);
  S.pago=o.pago||"Cancelado"; if($("#credito-dias")) $("#credito-dias").value=o.creditoDias||""; S.embalaje=o.embalajeModo||"Automático"; chips($("#pago"),PAGOS,"pago"); seg($("#embalaje"),"embalaje");
  $("#obs").value=o.obs||""; ponerHorario(o.horario,o.fechaEntrega); cargarConfig(o.config||null);
  $("#corr-cod").textContent=o.codigo;
  $("#corr-nota").textContent=o.estado==="Pendiente"?"El almacén aún no la trabaja: el cambio se aplica al guardar.":"El almacén ya la trabajó: se enviará una solicitud a un supervisor.";
  $("#banner-corr").hidden=false; renderLineas(); sync(); tab("nueva");
}
$("#corr-cancelar").onclick=()=>{ limpiarNueva(); tab("ordenes"); };
async function guardarCorreccion(){
  if(!S.lineas.length){ toast("La orden debe tener al menos un producto"); return; }
  const config=validarConfig(); if(config===false) return;
  const inmediata=S.corrEstado==="Pendiente";
  const r=await TLConfirm({titulo:"Corregir "+S.corrigiendo,texto:inmediata?"El almacén aún no la trabaja: la corrección se aplica de inmediato.":"El almacén ya la trabajó. Un supervisor debe aprobar la corrección; después la orden vuelve a Nuevos para alistarla otra vez.",
    campo:{label:"¿Qué cambió y por qué?",placeholder:"Ej.: el cliente pidió 2 reflectores en lugar de 1",min:10},si:inmediata?"Guardar corrección":"Enviar solicitud"});
  if(!r.ok) return;
  if(S.lineas.some(l=>l.pastoral&&l.vaTubo===null)){ toast("Indica si los equipos Pastoral van con tubo"); return; }
  if(S.pago==="Crédito"&&!diasCredito()){ toast("Indica los días de crédito"); return; }
  const cambios={productos:S.lineas.map(lineaOrden),pago:S.pago,creditoDias:S.pago==="Crédito"?diasCredito():0,...leerHorario(),obs:$("#obs").value.trim(),embalajeModo:S.embalaje,config};
  try{ const j=await api({action:"corregir",codigo:S.corrigiendo,motivo:r.valor,cambios}); reemplazar(j.orden); estadosPrev&&(estadosPrev[j.orden.codigo]=firma(j.orden));
    toast(j.inmediata?"✅ Corrección aplicada":"📨 Solicitud enviada a un supervisor"); limpiarNueva(); tab("ordenes"); renderLista(); }
  catch(e){ toast(msgError(e)); }
}
async function anular(o){
  await cargar(true); o=ordenes.find(x=>x.codigo===o.codigo)||o;           // estado actualizado antes de decidir
  if(o.sol&&o.sol.estado==="Solicitada"){ toast(ERRORES.ya_solicitada); return; }
  const inmediata=o.estado==="Pendiente";
  const r=await TLConfirm({titulo:"¿Anular "+o.codigo+"?",texto:inmediata?"El almacén aún no la trabaja, así que se anulará de inmediato.":"El almacén ya empezó a trabajarla. Se enviará una solicitud a un supervisor para que la apruebe.",
    campo:{label:"Motivo de la anulación",placeholder:"Ej.: el cliente canceló la compra",min:10},si:inmediata?"Sí, anular":"Enviar solicitud",tono:"peligro"});
  if(!r.ok) return;
  try{ const j=await api({action:"anular",codigo:o.codigo,motivo:r.valor}); reemplazar(j.orden); estadosPrev&&(estadosPrev[o.codigo]=firma(j.orden));
    toast(j.inmediata?"Orden "+o.codigo+" anulada":"📨 Solicitud enviada a un supervisor"); renderLista(); renderSolicitudes(); }
  catch(e){ toast(msgError(e)); }
}
function detalleSol(o){
  const s=o.sol; if(!s) return "";
  let h='<b>'+(s.tipo==="anulacion"?"Anulación":"Corrección")+' solicitada por '+esc(s.por)+' · '+esc(s.f)+'</b>Motivo: '+esc(s.motivo);
  if(s.tipo==="correccion"&&s.cambios) h+='<br>Antes: '+o.productos.map(x=>x.q+" × "+esc(x.p)).join(", ")+'<br>Ahora: '+s.cambios.productos.map(x=>x.q+" × "+esc(x.p)).join(", ");
  return h;
}
function renderSolicitudes(){
  const el=$("#lista-sol"); if(!el) return;
  const l=rol("supervisor")?ordenes.filter(o=>o.sol&&o.sol.estado==="Solicitada"):[], om=rol("aprobarOM")?ordenes.filter(omPend):[];
  const n=l.filter(o=>o.sol.por!==(U&&U.nombre)).length+om.filter(o=>o.vendedor!==(U&&U.nombre)).length; $("#n-sol").textContent=n; $("#n-sol").hidden=!n;
  el.innerHTML=l.length||om.length?"":'<p class="vacio">No hay solicitudes pendientes. 👍</p>';
  if(om.length) el.insertAdjacentHTML("beforeend",'<h3 class="sol-tit">🧪 Muestras por aprobar</h3>');
  om.forEach(o=>{ const d=document.createElement("div"); d.className="order"; const propia=o.vendedor===U.nombre, m=o.muestra||{};
    d.innerHTML='<div class="top"><b>'+esc(o.codigo)+'</b><span>'+esc(o.c?o.c.nombre:"Cliente por confirmar")+' · '+esc(o.vendedor)+'</span></div>'+
      '<div class="sol-box"><b>Muestra · devolver en '+m.dias+' días · '+esc(m.final||"")+'</b>🎯 '+esc(m.motivo||"")+'<br>'+o.productos.map(x=>x.q+" × "+esc(x.p)).join(", ")+
      '<br>📍 '+esc(lugarCorto(o))+' · flete: '+(m.flete==="Cliente"?"lo paga el cliente":"Transline")+'</div>'+
      '<div class="acts">'+(propia?'<span class="nota">Es tu muestra: debe aprobarla otra persona con permiso para aprobar muestras.</span>':'<button type="button" class="btn primary" data-a="si">Aprobar</button><button type="button" class="btn peligro" data-a="no">Rechazar</button>')+'</div>';
    const si=d.querySelector('[data-a="si"]'), no=d.querySelector('[data-a="no"]');
    if(si) si.onclick=()=>resolverMuestra(o,true); if(no) no.onclick=()=>resolverMuestra(o,false);
    el.appendChild(d); });
  if(om.length&&l.length) el.insertAdjacentHTML("beforeend",'<h3 class="sol-tit">✏️ Anulaciones y correcciones</h3>');
  l.forEach(o=>{ const d=document.createElement("div"); d.className="order"; const propia=o.sol.por===U.nombre;
    d.innerHTML='<div class="top"><b>'+esc(o.codigo)+'</b><span>'+esc(o.c?o.c.nombre:"Cliente por confirmar")+' · '+esc(o.vendedor)+' · '+esc(o.estado)+'</span></div><div class="sol-box">'+detalleSol(o)+'</div>'+
      '<div class="acts">'+(propia?'<span class="nota">Es tu solicitud: debe aprobarla otro supervisor.</span>':'<button type="button" class="btn primary" data-a="si">Aprobar</button><button type="button" class="btn peligro" data-a="no">Rechazar</button>')+'</div>';
    const si=d.querySelector('[data-a="si"]'), no=d.querySelector('[data-a="no"]');
    if(si) si.onclick=()=>resolver(o,true); if(no) no.onclick=()=>resolver(o,false);
    el.appendChild(d); });
}
async function resolverMuestra(o,aprobar){
  const r=await TLConfirm(aprobar?{titulo:"¿Aprobar la muestra "+o.codigo+"?",texto:"Pasará a Alistar pedidos para que el almacén la prepare.",campo:{label:"Comentario (opcional)",opcional:true},si:"Sí, aprobar"}
    :{titulo:"¿Rechazar la muestra "+o.codigo+"?",texto:"La orden quedará anulada.",campo:{label:"Explica al vendedor por qué",min:5},si:"Rechazar",tono:"peligro"});
  if(!r.ok) return;
  try{ const j=await api({action:"aprobarMuestra",codigo:o.codigo,aprobar,comentario:r.valor||""}); reemplazar(j.orden); estadosPrev&&(estadosPrev[o.codigo]=firma(j.orden));
    toast(aprobar?"✅ Muestra aprobada":"Muestra rechazada"); renderSolicitudes(); renderLista(); }
  catch(e){ toast(msgError(e)); }
}
async function resolver(o,aprobar){
  const anul=o.sol.tipo==="anulacion";
  const r=await TLConfirm(aprobar?{titulo:"¿Aprobar la "+(anul?"anulación":"corrección")+" de "+o.codigo+"?",texto:anul?"La orden quedará anulada"+(o.estado!=="Pendiente"?" y el almacén deberá devolver los productos al estante.":"."):"Se aplicarán los cambios y la orden volverá a Nuevos para alistarla de nuevo.",si:"Sí, aprobar"}
    :{titulo:"¿Rechazar la solicitud de "+o.codigo+"?",texto:"La orden seguirá su curso normal.",campo:{label:"Explica al vendedor por qué",min:5},si:"Rechazar",tono:"peligro"});
  if(!r.ok) return;
  try{ const j=await api({action:"resolver",codigo:o.codigo,aprobar,comentario:r.valor}); reemplazar(j.orden); estadosPrev&&(estadosPrev[o.codigo]=firma(j.orden));
    toast(aprobar?"✅ Solicitud aprobada":"Solicitud rechazada"); renderSolicitudes(); renderLista(); }
  catch(e){ toast(msgError(e)); }
}

/* ---------- pantalla "orden creada": los mensajes a enviar ---------- */
function pasosDe(o){
  const p=[];
  if(o._soloEnvios){ p.push({k:"envios",t:"📦 Copiar para Envíos",d:"",msg:()=>msgEnvios(o)}); return p; }
  if(!o.c) p.push({k:"link",t:"Enviar link al cliente",d:o.sinSalida?"Para que llene los datos de su comprobante.":"Para que llene su comprobante y datos de envío.",msg:()=>msgLink(o),tel:o.telCliente});
  if(omPend(o)) return p;
  if(!o.sinSalida) p.push({k:"envios",t:"📦 Enviar a Envíos",d:"Grupo de almacén: productos a alistar, sin datos de facturación.",msg:()=>msgEnvios(o)});
  if(o.c) p.push({k:"comprob",t:"📄 Enviar a Comprobantes",d:o.tipo==="OM"?"Grupo comercial: solo guía de remisión, sin factura.":"Grupo comercial: factura o boleta y guía de remisión.",msg:()=>msgComprobantes(o)});
  return p;
}
function botonesPasos(o,cont,grande){
  pasosDe(o).forEach(p=>{
    const hecho=hechos.has(o.codigo+":"+p.k);
    const row=document.createElement("div"); row.className="paso"+(hecho?" hecho":"");
    row.innerHTML=(grande?'<div class="paso-t"><b>'+(hecho?"✓ ":"")+esc(p.t)+'</b><small>'+esc(p.d)+'</small></div>':'')+
      '<div class="paso-b"><button type="button" class="btn '+(hecho?'':'primary')+'">'+(grande?"Abrir WhatsApp":(hecho?"✓ ":"")+esc(p.t))+'</button><button type="button" class="btn">Copiar</button></div>';
    const [wa,cp]=row.querySelectorAll("button");
    const marcar=()=>{hechos.add(o.codigo+":"+p.k); if(p.k==="envios"||p.k==="comprob") visto(o.codigo); grande?mostrarCreada(o):renderLista();};
    wa.onclick=()=>{abrirWA(p.msg(),p.tel||""); marcar();};
    cp.onclick=async()=>{toast(await copiar(p.msg())?"Copiado. Pégalo en el chat o grupo.":"No se pudo copiar"); marcar();};
    cont.appendChild(row);
  });
}
function mostrarCreada(o){
  creada=o; $("#c-codigo").textContent=o.codigo;
  const cont=$("#c-pasos"); cont.innerHTML=""; botonesPasos(o,cont,true);
  $("#c-nota").textContent=omPend(o)?"🧪 Esta muestra debe aprobarla una persona autorizada para aprobar muestras (no quien la creó). Cuando la aprueben te sonará un aviso y podrás enviarla a Envíos y a Comprobantes desde Mis órdenes.":o.c?"":"Cuando el cliente complete sus datos te sonará un aviso y podrás enviar la orden al grupo de Comprobantes desde Mis órdenes.";
  tab("creada");
}
$("#c-otra").onclick=()=>tab("nueva");
$("#c-ver").onclick=()=>{tab("ordenes"); $("#f-buscar").value=creada?creada.codigo:""; renderLista();};

/* ---------- llenar datos de una orden existente ---------- */
function abrirDatos(o){
  ordenDatos=o; $("#d-codigo").textContent=o.codigo; $("#form-datos").innerHTML=""; formDatos=FormCliente($("#form-datos"), o.c, opForm(o.tipo&&o.tipo!=="OD", o.canal==="Dropshipping"));
  tab("datos");
}
$("#d-cancelar").onclick=()=>tab("ordenes");
$("#d-guardar").onclick=async()=>{
  const c=formDatos.validar(); if(!c){ toast("Revisa los datos del cliente"); return; }
  const b=$("#d-guardar"); b.disabled=true;
  try{ const j=await api({action:"datos",codigo:ordenDatos.codigo,c}); reemplazar(j.orden); estadosPrev&&(estadosPrev[j.orden.codigo]=firma(j.orden)); renderLista(); tab("ordenes"); toast("Datos guardados. Ya puedes enviarla a almacén."); }
  catch(e){ toast(e.message==="bloqueado"?"La orden ya está en preparación":"No se pudieron guardar los datos"); }
  b.disabled=false;
};

/* ---------- lista de órdenes ---------- */
function lugarCorto(o){ const c=o.c; if(!c) return (o.destinoPrev?o.destinoPrev+" · ":"")+"Esperando datos del cliente"; if(c.destino==="Provincia") return "Provincia · "+c.ciudad+" · "+c.agencia+(c.entrega==="Entrega a domicilio"?" · a domicilio":""); return "Lima · "+(c.entrega==="Recojo en tienda"?"Recojo en tienda":c.distrito); }
function renderLista(){
  const fe=$("#f-estado").value, q=$("#f-buscar").value.trim().toLowerCase();
  $("#pend").textContent=ordenes.filter(o=>o.estado!=="Despachado"&&o.estado!=="Anulada").length;
  const porImp=ordenes.filter(o=>o.estado==="Embalado"&&o.bultos&&o.embalaje!=="Sin embalaje"&&!(o.t&&o.t.impreso)).length;
  $("#pend-imp").textContent=porImp; $("#pend-imp").hidden=!porImp;
  const list=ordenes.filter(o=>{
    if(fe==="activas"){ if(o.estado==="Despachado"||o.estado==="Anulada") return false; }
    else if(fe==="anuladas"){ if(o.estado!=="Anulada") return false; }
    else if(fe==="sindatos"){ if(o.c) return false; }
    else if(fe==="muestras"){ if(!mAfuera(o)) return false; }
    else if(fe && o.estado!==fe) return false;
    if(q){ const h=(o.codigo+" "+(o.c?o.c.nombre+" "+o.c.doc:"")+" "+o.vendedor).toLowerCase(); if(!h.includes(q)) return false; }
    return true; });
  const el=$("#lista"); el.innerHTML="";
  const n=[...nuevos].filter(c=>ordenes.some(o=>o.codigo===c)).length;
  $("#banner-nuevos").hidden=!n; $("#banner-nuevos").textContent=n===1?"🔔 1 cliente completó sus datos. Envía su orden a Comprobantes.":"🔔 "+n+" clientes completaron sus datos. Envía sus órdenes a Comprobantes.";
  const afuera=ordenes.filter(mAfuera), venc=afuera.filter(o=>mEstado(o).venc).length, bm=$("#banner-muestras");
  if(bm){ bm.hidden=!afuera.length||fe==="muestras"; bm.className="banner-muestras"+(venc?" venc":"");
    bm.textContent="🧪 "+afuera.length+(afuera.length===1?" muestra afuera":" muestras afuera")+(venc?" · ⚠️ "+venc+(venc===1?" vencida":" vencidas"):"")+" · Ver";
    bm.onclick=()=>{ $("#f-estado").value="muestras"; renderLista(); }; }
  if(fe==="muestras") list.sort((a,b)=>(mVence(a)||Infinity)-(mVence(b)||Infinity));
  if(!list.length){ el.innerHTML='<p class="vacio">'+(ordenes.length?"No hay órdenes con ese filtro.":"Aún no hay órdenes.")+'</p>'; return; }
  list.forEach(o=>{
    const anulada=o.estado==="Anulada", pendSol=!!(o.sol&&o.sol.estado==="Solicitada");
    const d=document.createElement("div"); d.className="order"+(nuevos.has(o.codigo)?" nuevo":"")+(anulada?" anulada":"");
    const c=o.c, idx=ESTADOS.indexOf(o.estado), impresa=!!(o.t&&o.t.impreso);
    let h='<div class="top"><b>'+esc(o.codigo)+'</b>'+(nuevos.has(o.codigo)?'<span class="nuevo-tag">DATOS NUEVOS</span>':'')+
      '<span>'+esc(c?c.nombre:"Cliente por confirmar")+' · '+esc(o.vendedor)+'</span></div>'+
      '<div style="margin-top:6px"><span class="chip-e '+claseEstado(o.estado)+'">'+esc(o.estado)+'</span>'+(c?' <span class="chip-e">'+esc(c.comprobante)+'</span>':' <span class="chip-e esperando">Sin datos del cliente</span>')+(o.bultos?' <span class="chip-e">'+o.bultos+(o.embalaje==="Sin embalaje"?' pieza':' bulto')+(o.bultos>1?'s':'')+'</span>':'')+
        (pendSol?' <span class="chip-e alerta">⏳ '+(o.sol.tipo==="anulacion"?"Anulación":"Corrección")+' por aprobar</span>':'')+
        (o.corregida?' <span class="chip-e aviso">Corregida: volver a alistar</span>':'')+
        (o.config&&!o.config.fabrica?' <span class="chip-e '+(o.config.hecho?'':'aviso')+'">⚙️ Configuración '+(o.config.hecho?'hecha':'pendiente')+'</span>':'')+
        (anulada&&o.devolverEstante?' <span class="chip-e alerta">Devolver al estante</span>':'')+
        (o.pago==="Crédito"?' <span class="chip-e">💳 Crédito '+(o.creditoDias||"?")+' días</span>':'')+
        (horarioTxt(o)&&o.estado!=="Entregado"&&!anulada?' <span class="chip-e aviso">🕒 '+esc(horarioTxt(o))+'</span>':'')+
        (o.ajustes||[]).map(a=>a.tipo==="venta"?' <span class="chip-e despachado">💰 Vendido en '+esc(a.od)+': '+esc(a.items.map(x=>x.q+' × '+x.p).join(', '))+'</span>':
          a.tipo==="obsequio"?' <span class="chip-e">🎁 Se quedó sin cobro: '+esc(a.items.map(x=>x.q+' × '+x.p).join(', '))+' · '+esc(a.recibido)+'</span>':
          ' <span class="chip-e '+(a.recibido?'':'alerta')+'">↩️ Regresó '+esc(a.items.map(x=>x.q+' × '+x.p).join(', '))+(a.recibido?' · ✓ en almacén':' · falta recibir en almacén')+(a.reemplazo?' · repone '+esc(a.reemplazo):'')+'</span>').join('')+
        (o.tipo==="OM"&&o.aprob?(o.aprob.estado==="Por aprobar"&&!anulada?' <span class="chip-e alerta">⏳ Muestra por aprobar: el almacén aún no la ve</span>':o.aprob.estado==="Aprobada"?' <span class="chip-e">✅ Aprobada por '+esc(o.aprob.por)+'</span>':o.aprob.estado==="Rechazada"?' <span class="chip-e alerta">❌ Rechazada por '+esc(o.aprob.por)+': '+esc(o.aprob.comentario||"")+'</span>':''):'')+
        (o.tipo==="OM"&&!anulada&&!omPend(o)?(mAfuera(o)?' <span class="chip-e '+mEstado(o).cls+'">🧪 En préstamo · '+esc(mEstado(o).txt)+'</span>':(o.estado==="Despachado"||o.estado==="Entregado"?' <span class="chip-e despachado">🧪 Muestra cerrada</span>':' <span class="chip-e">🧪 Muestra · '+o.muestra.dias+' días · '+esc(o.muestra.final)+'</span>')):'')+
        (o.sinSalida?' <span class="chip-e tipo">🧪 Venta de la muestra '+esc(o.sinSalida)+' · no sale del almacén</span>':'')+
        (bloqueaSalida(o)&&!anulada&&o.estado!=="Despachado"&&o.estado!=="Entregado"?' <span class="chip-e alerta">⛔ No sale hasta confirmar el pago</span>':'')+
        (o.config&&o.config.fabrica?' <span class="chip-e">⚙️ Configuración de fábrica</span>':'')+
        (o.canal==="Dropshipping"?' <span class="chip-e tipo">🛒 Dropshipping · '+esc(o.distribuidor)+'</span>':'')+
        (o.tipo&&o.tipo!=="OD"&&o.tipo!=="OM"?' <span class="chip-e tipo">🔁 '+esc(o.tipo)+(o.caso?' · '+esc(o.caso):'')+'</span>':'')+
        (o.tipo==="OCA"&&o.devolver&&!o.recibidoFalla&&!anulada?' <span class="chip-e '+(diasDesde(o)>15?'alerta':'aviso')+'">↩️ Falta recibir '+o.devolver.q+' × '+esc(o.devolver.modelo)+(diasDesde(o)!=null?' ('+diasDesde(o)+' días)':'')+'</span>':'')+
        (o.tipo==="OCA"&&o.recibidoFalla?' <span class="chip-e despachado">✓ Equipo con falla recibido ('+esc(o.recibidoFalla.caso)+')</span>':'')+
        (o.comprobante?' <span class="chip-e despachado">🧾 '+esc(o.comprobante.numero)+(o.comprobante.sunat==="Aceptado"?' ✓ SUNAT':'')+(o.comprobante.forma==="Crédito"?' · crédito':'')+'</span>':'')+
        (o.guia?' <span class="chip-e">🚚 Guía '+esc(o.guia.numero)+(o.guia.bultos?' · '+o.guia.bultos+' bultos':'')+'</span>':'')+
        (o.guia&&o.guia.bultos&&o.bultos&&+o.guia.bultos!==+o.bultos?' <span class="chip-e alerta">⚠️ La guía dice '+o.guia.bultos+' bultos; se embalaron '+o.bultos+'</span>':'')+
        (o.clave&&!anulada?' <span class="chip-e clave">🔑 Clave agencia: '+esc(o.clave)+(claveRetenida(o)?' · 🔒 retenida':'')+'</span>':'')+'</div>'+
      '<div class="dest-l">'+esc(lugarCorto(o))+(o.embalaje?' · '+esc(o.embalaje):'')+'</div>'+
      (c&&c.atencion?'<div class="dest-l">Atención a: '+esc(c.atencion.nombre)+'</div>':'')+
      (o.tipo==="OM"&&o.muestra?'<div class="dest-l">🎯 '+esc(o.muestra.motivo)+(o.muestra.flete==="Cliente"?' · flete lo paga el cliente':'')+'</div>':'')+
      '<div class="items">'+(o.ajustes&&o.ajustes.length?'<b>'+(o.tipo==="OM"?'Sigue afuera:':'Se quedó con:')+'</b> '+(netos(o).filter(x=>x.q>0).map(x=>esc(TLprod(x,false))).join(", ")||"nada"):o.productos.map(x=>esc(TLprod(x,false))).join(", "))+'</div>';
    if(pendSol) h+='<div class="sol-box">'+detalleSol(o)+'</div>';
    else if(o.sol&&o.sol.estado==="Rechazada"&&!anulada) h+='<div class="sol-box"><b>Solicitud rechazada por '+esc(o.sol.aprobadoPor)+'</b>'+esc(o.sol.comentario||"")+'</div>';
    if(rol("almacen","admin") && !anulada && !omPend(o)){
      h+='<div class="states">'+ESTADOS.map((s,i)=>'<button type="button" data-s="'+s+'" class="'+(i<=idx?"done":"")+'">'+s+'</button>').join("")+'</div>'+
        '<div class="bultos" hidden><label for="b-'+o.codigo+'">¿Cuántos bultos?</label><input id="b-'+o.codigo+'" type="tel" inputmode="numeric" value="'+(o.bultos||1)+'"><button type="button" class="btn sun" data-a="emb-ok">Confirmar</button><button type="button" class="btn" data-a="emb-no">Cancelar</button></div>';
    }
    h+='<div class="pasos"></div><div class="acts">';
    if(rol("vendedor","admin") && !impresa && o.estado!=="Despachado" && !anulada) h+='<button type="button" class="btn" data-a="llenar">'+(c?"Corregir datos del cliente":"Llenar yo los datos")+'</button>';
    if(rol("vendedor","admin") && !anulada && o.estado!=="Despachado" && !pendSol && (rol("admin","almacen")||o.vendedor===U.nombre))
      h+='<button type="button" class="btn" data-a="corregir">Corregir pedido</button><button type="button" class="btn peligro" data-a="anular">Anular</button>';
    if(o.pago!=="Cancelado"&&o.pago!=="Sin cobro"&&!anulada&&(rol("admin","supervisor")||o.vendedor===U.nombre)) h+='<button type="button" class="btn primary" data-a="saldo">💰 Pago completo'+(claveRetenida(o)?': enviar clave':'')+'</button>';
    if(rol("admin")&&(o.estado!=="Pendiente")) h+='<button type="button" class="btn" data-a="atras">↩️ '+(anulada?'Reactivar':'Retroceder')+'</button>';
    const esDueno=rol("admin","supervisor")||o.vendedor===U.nombre;
    if(mAfuera(o)&&esDueno) h+='<button type="button" class="btn" data-a="m-dev">↩️ Devuelve la muestra</button><button type="button" class="btn primary" data-a="m-venta">💰 Se vende</button>'+
      (rol("admin","supervisor")?'<button type="button" class="btn" data-a="m-obs">🎁 Se queda sin cobro</button>':'');
    else if(o.tipo!=="OM"&&!o.sinSalida&&(o.estado==="Despachado"||o.estado==="Entregado")&&esDueno) h+='<button type="button" class="btn" data-a="ajuste">↩️ No recibió todo / cambio en la entrega</button>';
    if(!anulada&&o.estado!=="Entregado"&&(rol("admin","almacen","supervisor")||o.vendedor===U.nombre)) h+='<button type="button" class="btn" data-a="horario">🕒 '+(horarioTxt(o)?'Cambiar horario':'Horario de entrega')+'</button>';
    if(o.config&&!o.config.fabrica) h+='<button type="button" class="btn" data-a="vercfg">⚙️ Ver configuración</button>';
    if(o.hist&&o.hist.length) h+='<button type="button" class="btn" data-a="hist">Historial</button>';
    if(c&&o.token&&rol("vendedor","admin")) h+='';
    if(nuevos.has(o.codigo)) h+='<button type="button" class="btn" data-a="visto">Marcar como visto</button>';
    h+='</div><div class="hist" hidden>'+(o.hist||[]).slice().reverse().map(x=>'<div>'+esc(x.f)+' · <b>'+esc(x.q)+'</b>: '+esc(x.a)+'</div>').join("")+'</div>'; d.innerHTML=h;
    if(anulada){}
    else if(rol("vendedor","admin")) botonesPasos(o,d.querySelector(".pasos"),false);
    else botonesPasos({...o,c:null,token:null,_soloEnvios:true},d.querySelector(".pasos"),false);
    const on=(a,fn)=>{const b=d.querySelector('[data-a="'+a+'"]'); if(b) b.onclick=fn;};
    on("llenar",()=>abrirDatos(o));
    on("corregir",()=>iniciarCorreccion(o));
    on("anular",()=>anular(o));
    on("hist",()=>{const x=d.querySelector(".hist"); x.hidden=!x.hidden;});
    on("vercfg",()=>verConfig(o));
    on("saldo",()=>liberarClave(o));
    on("atras",()=>retroceder(o));
    on("ajuste",()=>registrarAjuste(o));
    on("m-dev",()=>cierreMuestra(o,"devolucion"));
    on("m-obs",()=>cierreMuestra(o,"obsequio"));
    on("m-venta",()=>cierreMuestra(o,"venta"));
    on("horario",()=>cambiarHorario(o));
    on("visto",()=>{visto(o.codigo);renderLista()});
    d.querySelectorAll(".states button").forEach(b=>b.onclick=()=>{
      if(b.dataset.s==="Embalado"){ d.querySelector(".bultos").hidden=false; d.querySelector(".bultos input").focus(); return; }
      if(b.dataset.s==="Despachado"&&!c){ toast("Falta que el cliente complete sus datos"); return; }
      if(b.dataset.s==="Alistado"&&o.config&&!o.config.hecho){ confirmarConfig(o); return; }
      cambiarEstado(o,b.dataset.s);
    });
    on("emb-ok",()=>{const n=parseInt(d.querySelector(".bultos input").value,10); if(!(n>=1&&n<=99)){toast("Ingresa entre 1 y 99 bultos");return} cambiarEstado(o,"Embalado",n)});
    on("emb-no",()=>{d.querySelector(".bultos").hidden=true});
    el.appendChild(d);
  });
}
const claveRetenida=o=>!!o.clave&&o.pago!=="Cancelado"&&o.pago!=="Crédito"&&o.pago!=="Sin cobro"&&!(o.tipo&&o.tipo!=="OD")&&!o.claveLiberada;
function diasDesde(o){ const s=String((o.t&&o.t.Despachado)||"").split(" ")[0].split("/"); if(s.length!==3) return null; return Math.floor((Date.now()-new Date(+s[2],+s[1]-1,+s[0]).getTime())/86400000); }
async function liberarClave(o){
  const conClave=claveRetenida(o);
  const r=await TLConfirm({titulo:"¿"+o.codigo+" ya está pagado por completo?",texto:"Pago registrado: "+o.pago+". Al confirmar, el pago pasa a Cancelado"+(bloqueaSalida(o)?" y el pedido podrá salir en la hoja de ruta":"")+(conClave?". Se enviará al cliente la clave "+o.clave+" para recoger en la agencia":"")+". Hazlo solo cuando el dinero esté en la cuenta.",si:"Sí, pagó todo",no:"Todavía no"});
  if(!r.ok) return;
  try{ const j=await api({action:"liberarClave",codigo:o.codigo}); reemplazar(j.orden); renderLista();
    if(conClave){ const c=o.c||{}, tel=c.tel||o.telCliente||"";
      abrirWA("Hola"+(c.nombre?" "+c.nombre.split(" ")[0]:"")+", gracias por completar el pago de tu pedido *"+o.codigo+"* 🙌\n\nTu clave para recogerlo en *"+(c.agencia||"la agencia")+"*"+(c.sede?" ("+c.sede+")":"")+" es: *"+o.clave+"*\n\nLlévala junto con tu DNI.",tel); }
    toast("💰 Pago confirmado"+(conClave?" · clave enviada":"")); }
  catch(e){ toast(msgError(e)); }
}
/* Cambio en la entrega: el cliente no se quedó con parte del pedido. Se registra qué regresa y por qué;
   la orden queda con lo que realmente se quedó y el almacén confirma que los productos llegaron. */
async function registrarAjuste(o){
  const n=netos(o), cant=n.map(()=>0); let repone="";
  const p=TLConfirm({titulo:"↩️ "+o.codigo+": productos que regresan",
    html:'<p>Marca cuántos <b>no se quedó</b> el cliente. La orden se corrige y el almacén confirmará que llegaron.</p>'+
      n.map((x,i)=>x.q>0?'<div class="ajuste-lin"><span>'+esc(TLprod(x,false))+'<br><small style="color:var(--muted)">Salieron '+x.q+'</small></span><input type="tel" inputmode="numeric" class="aj-q" data-i="'+i+'" data-max="'+x.q+'" value="0" aria-label="Cuántos regresan"></div>':'').join("")+
      '<label class="tlc-l" for="aj-rep">Orden que repone los productos (opcional)</label><input id="aj-rep" class="tlc-sel" type="text" maxlength="20" placeholder="Ej.: OD-0091">',
    campo:{label:"¿Qué pasó?",placeholder:"Ej.: el cliente quería la farola solar de 120 W y se envió la eléctrica. Se cambia en una nueva OD.",min:10},si:"Registrar",tono:"peligro"});
  document.querySelectorAll(".tlc .aj-q").forEach(inp=>{ inp.onfocus=()=>inp.select(); inp.oninput=()=>{ inp.value=inp.value.replace(/\D/g,""); const v=Math.min(+inp.dataset.max,parseInt(inp.value,10)||0); if(+inp.value>v) inp.value=v; cant[+inp.dataset.i]=v; }; });
  const rp=document.querySelector(".tlc #aj-rep"); if(rp) rp.oninput=()=>{ repone=rp.value.trim(); };
  const r=await p; if(!r.ok) return;
  const items=cant.map((q,i)=>({i,q})).filter(x=>x.q>0);
  if(!items.length){ toast("Indica al menos un producto que regresa"); return; }
  let j; try{ j=await api({action:"ajusteEntrega",codigo:o.codigo,items,motivo:r.valor,reemplazo:repone}); reemplazar(j.orden); renderLista(); }
  catch(e){ toast(msgError(e)); return; }
  const nn=netos(j.orden), tot=nn.reduce((a,x)=>a+(x.pu||0)*x.q,0);
  const aviso=["↩️ *"+o.codigo+"* · cambio en la entrega","Regresan al almacén: "+items.map(x=>x.q+" × "+n[x.i].p+(n[x.i].s?" ("+n[x.i].s+")":"")).join(", "),"Motivo: "+r.valor,
    "Se quedó con: "+(nn.filter(x=>x.q>0).map(x=>x.q+" × "+x.p).join(", ")||"nada")+(tot?" · *Nuevo total: S/ "+tot.toFixed(2)+"*":""),(repone?"Se repone con: *"+repone.toUpperCase()+"*":""),
    (o.comprobante?"🧾 Comprobante "+o.comprobante.numero+": revisar nota de crédito.":"")].filter(Boolean).join("\n");
  const g=await TLConfirm({titulo:"✓ Cambio registrado",texto:"Avisa a Comprobantes y al almacén. El almacén confirmará cuando lleguen los productos.",si:"📋 Copiar aviso",no:"Cerrar"});
  if(g.ok){ await copiar(aviso); toast("📋 Aviso copiado: pégalo en el grupo"); }
}
/* Cierre de una muestra: se elige cuántas unidades de cada producto devuelve, compra o se quedan sin cobro. */
async function cierreMuestra(o,tipo){
  const n=netos(o), cant=n.map(x=>tipo==="venta"?0:x.q);
  const T={devolucion:["↩️ "+o.codigo+": ¿qué devuelve?","Marca cuántos regresan al almacén. El almacén confirmará cuando lleguen.","Registrar devolución"],
    venta:["💰 "+o.codigo+": ¿qué compra el cliente?","Se abrirá una orden de venta con esos productos. No pasa por el almacén porque ya están con el cliente.","Continuar a la venta"],
    obsequio:["🎁 "+o.codigo+": ¿qué se queda sin cobro?","Queda registrado que lo apruebas tú. No regresa al almacén ni se factura.","Aprobar"]}[tipo];
  const p=TLConfirm({titulo:T[0],
    html:'<p>'+T[1]+'</p>'+n.map((x,i)=>x.q>0?'<div class="ajuste-lin"><span>'+esc(TLprod(x,false))+'<br><small style="color:var(--muted)">Afuera: '+x.q+'</small></span><input type="tel" inputmode="numeric" class="aj-q" data-i="'+i+'" data-max="'+x.q+'" value="'+cant[i]+'" aria-label="Cantidad"></div>':'').join(""),
    campo:tipo==="venta"?null:{label:tipo==="obsequio"?"¿Por qué se queda sin cobro?":"Comentario (opcional)",placeholder:tipo==="obsequio"?"Ej.: cortesía por la compra de 50 equipos (OD-0120)":"Ej.: llegó con la caja dañada",min:tipo==="obsequio"?10:0,opcional:tipo!=="obsequio"},
    si:T[2],tono:tipo==="obsequio"?"peligro":""});
  document.querySelectorAll(".tlc .aj-q").forEach(inp=>{ inp.onfocus=()=>inp.select(); inp.oninput=()=>{ inp.value=inp.value.replace(/\D/g,""); const v=Math.min(+inp.dataset.max,parseInt(inp.value,10)||0); if(+inp.value>v) inp.value=v; cant[+inp.dataset.i]=v; }; });
  const r=await p; if(!r.ok) return;
  const items=cant.map((q,i)=>({i,q})).filter(x=>x.q>0);
  if(!items.length){ toast("Indica al menos un producto"); return; }
  if(tipo==="venta") return iniciarVentaMuestra(o,items);
  try{ const j=await api({action:"ajusteEntrega",codigo:o.codigo,items,tipo,motivo:r.valor||""}); reemplazar(j.orden); renderLista();
    toast(tipo==="obsequio"?"🎁 Registrado":"↩️ Devolución registrada. Avisa al almacén para que la reciba."); }
  catch(e){ toast(msgError(e)); }
}
function iniciarVentaMuestra(o,items){
  const n=netos(o); limpiarNueva();
  S.deMuestra={codigo:o.codigo,items}; S.tipoOrden="Venta"; S.quien="Los lleno yo"; seg($("#quien"),"quien");
  S.prefillC=o.c?Object.assign({},o.c,{comprobante:"Boleta"}):null; S.destino=(o.c&&o.c.destino)||"Lima";
  S.lineas=items.map(it=>{ const x=n[it.i], cat=catalogo.find(p=>p.n===x.p&&(p.s||"")===(x.s||""));
    return {p:x.p,n:x.p,s:x.s||"",q:it.q,maxQ:it.q,mi:it.i,pu:(cat&&cat.pv)||0,st:null,cfg:false,pastoral:false,tuboTipo:"",vaTubo:false,tuboQ:0,tuboPropio:false}; });
  $("#obs").value="Venta de la muestra "+o.codigo;
  renderLineas(); sync(); tab("nueva"); window.scrollTo(0,0);
}
async function cambiarHorario(o){
  let fecha=o.fechaEntrega||"";
  const p=TLConfirm({titulo:"🕒 Horario de entrega · "+o.codigo,
    html:'<label class="tlc-l" for="hr-f">Fecha (opcional)</label><input id="hr-f" class="tlc-sel" type="date" value="'+esc(fecha)+'">',
    campo:{label:"Hora o indicación",placeholder:"Ej.: mañana temprano · de 9 a 12 · coordinar antes",opcional:true},si:"Guardar"});
  const f=document.querySelector(".tlc #hr-f"); if(f) f.onchange=()=>{ fecha=f.value; };
  const t=document.querySelector(".tlc #tlc-c"); if(t) t.value=o.horario||"";
  const r=await p; if(!r.ok) return;
  try{ const j=await api({action:"horario",codigo:o.codigo,horario:r.valor,fechaEntrega:fecha}); reemplazar(j.orden); renderLista(); toast("🕒 Horario guardado"); }
  catch(e){ toast(msgError(e)); }
}
async function retroceder(o){
  const pasos=["Pendiente","Alistado","Embalado","Despachado","Entregado"], ia=pasos.indexOf(o.estado);
  const destinos=o.estado==="Anulada"?["Pendiente"]:pasos.slice(0,Math.max(0,ia));
  if(!destinos.length) return;
  let elegido=destinos[destinos.length-1];
  const p=TLConfirm({titulo:(o.estado==="Anulada"?"Reactivar ":"Retroceder ")+o.codigo,
    html:'<p>Estado actual: <b>'+esc(o.estado)+'</b>'+(o.ruta?' · en la hoja '+esc(o.ruta)+' (se retirará de ella)':'')+'</p><label class="tlc-l" for="tlc-dest">Volver a</label><select id="tlc-dest" class="tlc-sel">'+destinos.map(d=>'<option'+(d===elegido?' selected':'')+'>'+d+'</option>').join("")+'</select>'+
      '<p style="margin-top:8px">Se borran las fechas de los pasos que se deshacen; la fila de la hoja no se elimina y todo queda en el historial.</p>',
    campo:{label:"Motivo",placeholder:"Ej.: se embaló con los bultos equivocados",min:5},si:o.estado==="Anulada"?"Reactivar":"Retroceder",tono:"peligro"});
  const sel=document.querySelector(".tlc #tlc-dest"); if(sel) sel.onchange=()=>{elegido=sel.value;};
  const r=await p; if(!r.ok) return;
  try{ const j=await api({action:"retroceder",codigo:o.codigo,estado:elegido,motivo:r.valor}); reemplazar(j.orden); estadosPrev&&(estadosPrev[o.codigo]=firma(j.orden)); renderLista(); renderImprimir(); toast("↩️ "+o.codigo+": "+o.estado+" → "+elegido); }
  catch(e){ toast(msgError(e)); }
}
function verConfig(o){ TLConfirm({titulo:"⚙️ Configuración · "+o.codigo,html:TLConfigHTML(o.config),si:"Cerrar",unBoton:true}); }
async function confirmarConfig(o){
  const r=await TLConfirm({titulo:"¿Se realizó la configuración?",html:TLConfigHTML(o.config),si:"Sí, ya está",no:"Todavía no"});
  if(!r.ok) return;
  try{ const j=await api({action:"configurado",codigo:o.codigo}); reemplazar(j.orden); renderLista(); toast("⚙️ Configuración registrada"); }catch(e){ toast(msgError(e)); }
}
async function cambiarEstado(o,estado,bultos){
  const r=await TLConfirm({titulo:"¿Pasar "+o.codigo+" a "+estado+"?",texto:estado==="Embalado"?bultos+" bulto"+(bultos>1?"s":""):"",si:"Sí",no:"No"});
  if(!r.ok) return;
  try{ const j=await api({action:"estado",codigo:o.codigo,estado,bultos}); reemplazar(j.orden); estadosPrev&&(estadosPrev[o.codigo]=firma(j.orden)); LS.set("tl_estados4",estadosPrev);
    renderLista(); renderImprimir(); toast(estado==="Embalado"?(j.orden.c?"Embalado · pasó a Por imprimir":"Embalado · las etiquetas saldrán cuando el cliente complete sus datos"):"Estado: "+estado); }
  catch(e){ toast(msgError(e)); }
}
$("#f-estado").onchange=renderLista; $("#f-buscar").addEventListener("input",renderLista);
$("#actualizar").onclick=()=>cargar();

/* ---------- etiquetas ---------- */
function imprimir(lista){ TLEtiq.imprimir(lista); }
function renderImprimir(){
  const el=$("#lista-imp"); if(!el) return;
  const emb=ordenes.filter(o=>o.estado==="Embalado"&&o.bultos&&o.embalaje!=="Sin embalaje"&&!(o.t&&o.t.impreso));
  const pend=emb.filter(o=>o.c), esperan=emb.filter(o=>!o.c);
  const hechas=ordenes.filter(o=>o.bultos&&o.t&&o.t.impreso).slice(0,10);
  $("#imp-todas").hidden=pend.length<2; $("#imp-todas").textContent="Imprimir todas ("+pend.reduce((s,o)=>s+o.bultos,0)+" etiquetas)";
  el.innerHTML=(pend.length||esperan.length)?"":'<p class="vacio">No hay etiquetas pendientes. Cuando almacén marque una orden como Embalado, aparecerá aquí.</p>';
  const fila=(o,modo)=>{const d=document.createElement("div");d.className="order";
    const re=modo==="re", espera=modo==="espera";
    d.innerHTML='<div class="top"><b>'+esc(o.codigo)+'</b><span>'+esc(o.c?o.c.nombre:"Esperando datos del cliente")+(re?' · impresa '+esc(o.t.impreso):'')+'</span></div><div class="dest-l">'+esc(lugarCorto(o))+'</div>'+
      '<div class="acts"><button type="button" class="btn '+(re||espera?'':'primary')+'" '+(espera?'disabled':'')+'>'+(espera?"⏳ Esperando datos del cliente":(re?"Reimprimir":"Imprimir")+' '+o.bultos+' etiqueta'+(o.bultos>1?'s':''))+'</button></div>';
    if(!espera) d.querySelector("button").onclick=async()=>{ imprimir([o]); if(!re){ try{const j=await api({action:"impreso",codigo:o.codigo});reemplazar(j.orden);renderImprimir();renderLista()}catch(e){} } };
    return d;};
  pend.forEach(o=>el.appendChild(fila(o,"")));
  esperan.forEach(o=>el.appendChild(fila(o,"espera")));
  const el2=$("#lista-imp-hechas"); el2.innerHTML=""; $("#titulo-hechas").hidden=!hechas.length; hechas.forEach(o=>el2.appendChild(fila(o,"re")));
}
$("#imp-todas").onclick=async()=>{ const pend=ordenes.filter(o=>o.estado==="Embalado"&&o.bultos&&o.c&&o.embalaje!=="Sin embalaje"&&!(o.t&&o.t.impreso)); imprimir(pend);
  for(const o of pend){ try{const j=await api({action:"impreso",codigo:o.codigo});reemplazar(j.orden)}catch(e){} } renderImprimir(); renderLista(); };
$("#imp-prueba").onclick=()=>imprimir([{codigo:"OD-0000",fecha:"01/01/2026 00:00",bultos:1,embalaje:"Con embalaje",
  c:{comprobante:"Factura",nombre:"Empresa de prueba SAC",tipoDoc:"RUC",doc:"20601457785",tel:"999999999",destino:"Provincia",ciudad:"Huancayo",agencia:"Shalom",sede:"Sede El Tambo",atencion:{nombre:"Persona de prueba",doc:"12345678",tel:"999999999"}}}]);

/* ---------- pestañas y sesión ---------- */
function tab(n){
  document.querySelectorAll(".tabs button").forEach(b=>b.setAttribute("aria-selected",b.dataset.tab===n));
  document.querySelectorAll("section.view").forEach(s=>s.hidden=s.id!=="v-"+n);
  $("#dock").hidden=n!=="nueva"; window.scrollTo(0,0);
  if(n==="imprimir") renderImprimir();
}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function aplicarRol(){
  $("#who-n").textContent=U?U.nombre:""; $("#who").hidden=!U;
  const vis={nueva:rol("vendedor","admin"),ordenes:true,imprimir:rol("almacen","admin"),solicitudes:rol("supervisor","aprobarOM")};
  document.querySelectorAll(".tabs button").forEach(b=>b.hidden=!vis[b.dataset.tab]);
  $("#t-ordenes").firstChild.textContent=(rol("vendedor")&&!rol("almacen","admin"))?"Mis órdenes":"Órdenes";
  if(soloAlmacen()) $("#f-estado").value="activas";
}
function salir(){ PIN=""; U=null; try{localStorage.removeItem("tl_portal")}catch(e){} LS.set("tl_usuario",null); LS.set("tl_estados4",null); estadosPrev=null; ordenes=[]; LS.set("tl_ordenes2",[]); nuevos=new Set(); LS.set("tl_nuevos",[]); renderLista(); pedirPin(); }
$("#salir").onclick=()=>{ location.href=TL.PORTAL_URL||"../transline/"; };

async function cargar(silencioso){
  if(!PIN) return;
  try{
    const r=await fetch(TL.API_URL+"?action=list&pin="+encodeURIComponent(PIN)); const j=await r.json();
    if(!j.ok){ if(j.error==="pin"){ PIN=""; U=null; ordenes=[]; renderLista(); pedirPin("Tu usuario no tiene acceso a Despachos o tu PIN cambió. Ingresa tu PIN o vuelve al inicio."); } return; }
    U=j.usuario; LS.set("tl_usuario",U); aplicarRol();
    ordenes=j.ordenes; LS.set("tl_ordenes2",ordenes);
    if(j.productos&&j.productos.length){ catalogo=j.productos.concat(LS.get(EXTRA_KEY,[])); LS.set("tl_catalogo",j.productos); renderCats(); renderCat(); }
    if(j.agencias&&j.agencias.length){ agencias=j.agencias; LS.set("tl_agencias",agencias); }
    detectarCambios(); renderLista(); renderImprimir(); renderSolicitudes();
    $("#sync").textContent="Conectado ✓";
  }catch(e){ $("#sync").textContent="Sin conexión"; if(!silencioso) toast("Sin conexión. Se muestra lo último guardado."); }
}
function pedirPin(msg){ $("#gate").hidden=false; $("#pin-err").textContent=msg||""; setTimeout(()=>$("#pin").focus(),50); }
async function validarPin(){
  const v=$("#pin").value.trim(); if(!v) return; prepararAudio();
  $("#pin-ok").disabled=true; $("#pin-err").textContent="Verificando…";
  try{ const r=await fetch(TL.API_URL+"?action=list&pin="+encodeURIComponent(v)); const j=await r.json();
    if(j.ok){ PIN=v; LS.set("tl_ultimo_pin",v); const p=leerPortal(); if(!p||p.pin!==v){ try{localStorage.setItem("tl_portal",JSON.stringify({pin:v,nombre:j.usuario?j.usuario.nombre:""}))}catch(e){} } $("#gate").hidden=true; $("#pin").value=""; estadosPrev=null; await cargar(); tab(soloAlmacen()?"ordenes":"nueva"); irAHash(); }
    else $("#pin-err").textContent="PIN incorrecto";
  }catch(e){ $("#pin-err").textContent="Sin conexión. Revisa tu internet."; }
  $("#pin-ok").disabled=false;
}
$("#pin-ok").onclick=validarPin; $("#pin").addEventListener("keydown",e=>{if(e.key==="Enter")validarPin()});
function irAHash(){ const m=location.hash.match(/^#o=([\w-]+)/); if(m&&PIN){ tab("ordenes"); $("#f-estado").value=""; $("#f-buscar").value=m[1]; renderLista(); } }
window.addEventListener("hashchange",irAHash);

/* ---------- arranque ---------- */
renderCats(); renderLineas(); sync(); aplicarRol(); renderLista();
if(!PIN) pedirPin(); else { tab(soloAlmacen()?"ordenes":"nueva"); cargar(true).then(irAHash); }
setInterval(()=>{ if(document.visibilityState==="visible"&&PIN) cargar(true) },20000);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible"&&PIN) cargar(true) });
if("serviceWorker" in navigator){ navigator.serviceWorker.register("sw.js").catch(()=>{}) }
})();
