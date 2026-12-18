/* Transline · Formulario de datos del cliente (lo usan cliente.html y la app del vendedor) */
(function () {
  const AGENCIAS_BASE = [{ n: "Shalom" }, { n: "Olva Courier" }, { n: "Marvisur" }, { n: "Cruz del Sur Cargo" }];
  const DISTRITOS = ["Ancón","Ate","Barranco","Breña","Carabayllo","Chaclacayo","Chorrillos","Cieneguilla","Comas","El Agustino",
    "Independencia","Jesús María","La Molina","La Victoria","Lima (Cercado)","Lince","Los Olivos","Lurigancho-Chosica","Lurín",
    "Magdalena del Mar","Miraflores","Pachacámac","Pucusana","Pueblo Libre","Puente Piedra","Punta Hermosa","Punta Negra",
    "Rímac","San Bartolo","San Borja","San Isidro","San Juan de Lurigancho","San Juan de Miraflores","San Luis",
    "San Martín de Porres","San Miguel","Santa Anita","Santa María del Mar","Santa Rosa","Santiago de Surco","Surquillo",
    "Villa El Salvador","Villa María del Triunfo","Callao","Bellavista","Carmen de la Legua","La Perla","La Punta",
    "Mi Perú","Ventanilla"];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function seg(name, opts, val) {
    return '<div class="seg" data-seg="' + name + '">' + opts.map(o =>
      '<button type="button" data-v="' + esc(o) + '" aria-pressed="' + (o === val) + '">' + esc(o) + '</button>').join("") + '</div>';
  }
  function campo(id, label, attrs, hint) {
    return '<label class="f" for="fc-' + id + '">' + label + '</label><input id="fc-' + id + '" ' + (attrs || 'type="text"') + '>' +
      '<div class="hint" data-err="' + id + '">' + (hint || "") + '</div>';
  }

  /* Comparación flexible de nombres de agencias (evita duplicados como "Olva" / "Olva Courier" / "Shalon") */
  const GENERICAS = ["agencia","agencias","transportes","transporte","empresa","cargo","courier","express","sac","eirl","srl","sa","de","del","la","el","los","las","y"];
  const claveAg = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.]/g, "")
    .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w && !GENERICAS.includes(w)).join("");
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function agenciaParecida(nombre, lista) {
    const k = claveAg(nombre); if (k.length < 3) return null;
    let mejor = null, dist = 99;
    lista.forEach(a => {
      const ka = claveAg(a.n); if (!ka) return;
      let d = lev(k, ka);
      if (k === ka) d = 0;
      else if (k.length >= 4 && ka.length >= 4 && (ka.includes(k) || k.includes(ka))) d = Math.min(d, 1);
      const tope = Math.max(k.length, ka.length) >= 8 ? 2 : 1;
      if (d <= tope && d < dist) { mejor = a.n; dist = d; }
    });
    return mejor;
  }

  window.FormCliente = function (root, inicial, op) {
    op = op || {};
    const AGS = (op.agencias && op.agencias.length ? op.agencias : AGENCIAS_BASE);
    const AGENCIAS = AGS.map(a => a.n).concat(["Otra"]);
    const sinVenta = !!op.sinVenta, drop = !!op.dropship, fijo = ["Boleta", "Factura", "Ticket"].indexOf(op.comprobanteFijo) >= 0 ? op.comprobanteFijo : "";
    const S = { comprobante: sinVenta ? "Sin venta" : (fijo || "Boleta"), destino: "Lima", entrega: "Delivery", entregaProv: "Recojo en agencia", agencia: "", aten: true };
    root.innerHTML =
      '<fieldset><legend>1. ' + (fijo === "Factura" ? "Datos de tu empresa" : (fijo || sinVenta ? "Tus datos" : "Comprobante de pago")) + '</legend>' + (sinVenta ? '<div class="aviso" style="margin:0 0 10px">🔁 Envío por cambio o garantía: no se emite comprobante de venta.</div>' : (fijo ? '' : seg("comprobante", ["Boleta", "Factura", "Ticket"], S.comprobante))) +
      '<div class="hint" id="fc-ticket-nota" hidden>Ticket de venta: el DNI es opcional, pero nos ayuda a registrarte como cliente.</div>' +
      '<div id="fc-boleta">' + campo("nombre", "Nombre y apellidos", 'type="text" autocomplete="name" placeholder="Ej.: Eduardo Ramírez Torres"') +
        campo("dni", "DNI o carné de extranjería", 'type="tel" inputmode="numeric" maxlength="12" placeholder="8 dígitos"') + '</div>' +
      '<div id="fc-factura" hidden>' + campo("ruc", "RUC", 'type="tel" inputmode="numeric" maxlength="11" placeholder="11 dígitos"') +
        campo("razon", "Razón social", 'type="text" autocomplete="organization" placeholder="Ej.: Inversiones Solar SAC"') + '</div>' +
      campo("tel", "Teléfono / WhatsApp", 'type="tel" inputmode="tel" maxlength="12" autocomplete="tel" placeholder="9 dígitos"') +
      '</fieldset>' +
      '<fieldset><legend>2. Envío</legend>' + seg("destino", ["Lima", "Provincia"], S.destino) +
      '<div id="fc-lima"><label class="f">Tipo de entrega</label>' + seg("entrega", ["Delivery", "Recojo en tienda"], S.entrega) +
        '<div id="fc-delivery">' + campo("distrito", "Distrito", 'type="text" list="fc-distritos" placeholder="Ej.: Pueblo Libre"') +
        '<datalist id="fc-distritos">' + DISTRITOS.map(d => '<option value="' + d + '">').join("") + '</datalist>' +
        campo("direccion", "Dirección", 'type="text" autocomplete="street-address" placeholder="Ej.: Av. Mariano Cornejo 2117, dpto. 301"') +
        campo("referencia", "Referencia (opcional)", 'type="text" placeholder="Ej.: frente al parque"') + '</div></div>' +
      '<div id="fc-prov" hidden>' + campo("ciudad", "Ciudad de destino (solo el nombre)", 'type="text" maxlength="40" placeholder="Ej.: Huancayo"') +
        '<label class="f" for="fc-agencia-q">Agencia de envío</label><div class="ag-buscar"><input id="fc-agencia-q" type="text" maxlength="60" autocomplete="off" placeholder="🔍 Escribe o elige la agencia"></div>' +
        '<input id="fc-agencia-otra" type="hidden"><div class="aviso" id="fc-ag-sug" hidden style="margin:8px 0 0"></div><div class="hint" id="fc-ag-dias"></div><div class="hint" data-err="agencia"></div>' +
        '<div id="fc-entprov"><label class="f">¿Cómo recibe el pedido?</label>' + seg("entregaProv", ["Recojo en agencia", "Entrega a domicilio"], S.entregaProv) + '</div>' +
        '<div id="fc-recojo">' + campo("sede", "Sede o dirección de la agencia", 'type="text" placeholder="Ej.: Sede El Tambo, Av. Huancavelica 123"') + '</div>' +
        '<div id="fc-domprov" hidden>' + campo("pdistrito", "Distrito", 'type="text" maxlength="60" placeholder="Ej.: El Tambo"') +
        campo("pdireccion", "Dirección de entrega", 'type="text" placeholder="Ej.: Jr. Los Pinos 345"') +
        campo("preferencia", "Referencia (opcional)", 'type="text" placeholder="Ej.: a media cuadra del mercado"') + '</div></div>' +
      '</fieldset>' +
      '<fieldset><legend>3. ¿Quién recibe o recoge el pedido?</legend><div id="fc-aten-seg"></div>' +
      '<div id="fc-aten" hidden><p class="nota">Datos de la persona que recibe o recoge:</p>' +
        campo("aten-nombre", "Atención a (nombre y apellidos)", 'type="text" placeholder="Ej.: Juan Pérez Rojas"') +
        '<div id="fc-aten-cto-box" hidden>' + campo("aten-contacto", "Persona de contacto (opcional)", 'type="text" placeholder="Ej.: Juan Pérez, almacén"') + '</div>' +
        '<div class="row2"><div>' + campo("aten-dni", "DNI", 'type="tel" inputmode="numeric" maxlength="12" placeholder="8 dígitos"') + '</div>' +
        '<div>' + campo("aten-tel", "Teléfono", 'type="tel" inputmode="tel" maxlength="12" placeholder="9 dígitos"') + '</div></div></div>' +
      '</fieldset>';

    const $ = s => root.querySelector(s);
    const v = id => ($("#fc-" + id) ? $("#fc-" + id).value.trim() : "");
    const dig = id => v(id).replace(/\D/g, "");

    function pintarAten() {
      const f = S.comprobante === "Factura";
      let ops;
      if (drop) ops = ["Atención a una persona", "Atención a una empresa"];        // dropshipping: siempre hay un destinatario final
      else ops = f ? ["Atención a una persona", "Solo a nombre de la empresa"] : ["Atención a otra persona", "Recibe el mismo comprador"];
      if (drop) S.aten = true;
      const marcado = drop ? (S.atenTipo === "Empresa" ? ops[1] : ops[0]) : (S.aten ? ops[0] : ops[1]);
      $("#fc-aten-seg").innerHTML = (drop ? '<p class="nota" style="margin:0 0 8px">Dropshipping: el comprobante es para el distribuidor; aquí van los datos de quien recibe el pedido.</p>' : '') + seg("aten", ops, marcado);
      $("#fc-aten-seg .seg").querySelectorAll("button").forEach((b, i) => b.onclick = () => {
        if (drop) S.atenTipo = i === 1 ? "Empresa" : "Persona"; else S.aten = i === 0;
        pintarAten(); disparar(); });
      $("#fc-aten").hidden = !S.aten;
      const emp = drop && S.atenTipo === "Empresa";
      const lbl = (id, t) => { const l = root.querySelector('label[for="fc-' + id + '"]'); if (l) l.textContent = t; };
      lbl("aten-nombre", emp ? "Razón social de la empresa que recibe" : "Atención a (nombre y apellidos)");
      lbl("aten-dni", emp ? "RUC" : "DNI");
      $("#fc-aten-dni").maxLength = emp ? 11 : 12; $("#fc-aten-dni").placeholder = emp ? "11 dígitos" : "8 dígitos";
      $("#fc-aten-cto-box").hidden = !emp;
    }
    function pintar() {
      root.querySelectorAll(".seg[data-seg]").forEach(sg => {
        const k = sg.dataset.seg; if (k === "aten") return;
        sg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === S[k]));
      });
      $("#fc-boleta").hidden = S.comprobante === "Factura";
      $("#fc-ticket-nota").hidden = S.comprobante !== "Ticket" || !!fijo;
      if (fijo) S.comprobante = fijo;
      if (sinVenta) S.comprobante = "Sin venta";
      const lblDni = root.querySelector('label[for="fc-dni"]'); if (lblDni) lblDni.textContent = (S.comprobante === "Ticket" || S.comprobante === "Sin venta") ? "DNI (opcional)" : "DNI o carné de extranjería";
      $("#fc-factura").hidden = S.comprobante !== "Factura";
      $("#fc-lima").hidden = S.destino !== "Lima";
      $("#fc-prov").hidden = S.destino !== "Provincia";
      $("#fc-delivery").hidden = S.entrega !== "Delivery";
      if (document.activeElement !== $("#fc-agencia-q")) $("#fc-agencia-q").value = S.agencia === "Otra" ? $("#fc-agencia-otra").value : S.agencia;
      if (S.agencia !== "Otra") $("#fc-ag-sug").hidden = true;
      const ag = AGS.find(a => a.n === S.agencia);
      const permiteDom = S.agencia === "Otra" || !ag || ag.dom !== false;
      if (!permiteDom) S.entregaProv = "Recojo en agencia";
      $("#fc-entprov").hidden = !permiteDom;
      $("#fc-recojo").hidden = S.entregaProv !== "Recojo en agencia";
      $("#fc-domprov").hidden = S.entregaProv !== "Entrega a domicilio";
      $("#fc-ag-dias").textContent = ag && ag.max ? "Llegada estimada: " + (ag.min && ag.min !== ag.max ? ag.min + " a " + ag.max : ag.max) + (ag.max === 1 ? " día" : " días") + " desde el envío." : "";
      pintarAten();
    }
    let alCambiar = () => {};
    function disparar() { alCambiar(); }
    root.querySelectorAll(".seg[data-seg]").forEach(sg => {
      const k = sg.dataset.seg;
      sg.querySelectorAll("button").forEach(b => b.onclick = () => { S[k] = b.dataset.v; pintar(); disparar(); });
    });
    /* Agencia: se escribe y aparecen las que coinciden; si no está, queda como agencia nueva. */
    let agBox = null;
    const agCerrar = () => { if (agBox) { agBox.remove(); agBox = null; } };
    function agElegir(nombre, nueva) {
      const er = root.querySelector('[data-err="agencia"]'); if (er) { er.textContent = ""; er.classList.remove("bad"); }
      if (nueva) { S.agencia = nombre ? "Otra" : ""; $("#fc-agencia-otra").value = nombre; }
      else { S.agencia = nombre; $("#fc-agencia-otra").value = ""; }
      $("#fc-agencia-q").value = nombre; agCerrar(); pintar(); revisarAgencia(); disparar();
    }
    function agLista() {
      const inp = $("#fc-agencia-q"), q = sinT(inp.value), pal = q.split(/\s+/).filter(Boolean);
      const res = AGS.filter(a => pal.every(p => sinT(a.n).split(/[\s\-·.]+/).some(w => w.indexOf(p) === 0) || sinT(a.n).indexOf(p) >= 0));
      const exacta = AGS.some(a => sinT(a.n) === q);
      agCerrar();
      agBox = document.createElement("div"); agBox.className = "fc-sug ag-lista"; agBox.setAttribute("role", "listbox");
      agBox.innerHTML = res.map((a, i) => '<button type="button" role="option" data-i="' + i + '"><b>' + esc(a.n) + '</b>' + (a.max ? '<small>Llega en ' + (a.min && a.min !== a.max ? a.min + " a " + a.max : a.max) + (a.max === 1 ? " día" : " días") + '</small>' : '') + '</button>').join("") +
        (q && !exacta ? '<button type="button" data-nueva="1"><b>➕ Usar «' + esc(inp.value.trim()) + '»</b><small>Es una agencia que no está en la lista</small></button>' : '') +
        (!res.length && !q ? '<div class="hint" style="padding:10px 12px">No hay agencias guardadas: escribe el nombre.</div>' : '');
      agBox.querySelectorAll("button").forEach(b => b.onmousedown = ev => { ev.preventDefault();
        if (b.dataset.nueva) agElegir(inp.value.trim(), true); else agElegir(res[+b.dataset.i].n, false); });
      inp.insertAdjacentElement("afterend", agBox);
    }
    $("#fc-agencia-q").addEventListener("focus", agLista);
    $("#fc-agencia-q").addEventListener("input", agLista);
    $("#fc-agencia-q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const b = agBox && agBox.querySelector("button"); if (b) b.dispatchEvent(new MouseEvent("mousedown")); } else if (e.key === "Escape") agCerrar(); });
    $("#fc-agencia-q").addEventListener("blur", () => setTimeout(() => {
      agCerrar();
      const t = $("#fc-agencia-q").value.trim(), m = AGS.find(a => sinT(a.n) === sinT(t));
      if (m) { if (S.agencia !== m.n) agElegir(m.n, false); }
      else if (t !== (S.agencia === "Otra" ? $("#fc-agencia-otra").value : S.agencia)) agElegir(t, true);
    }, 150));
    let agOk = "";                                   // nombre de agencia nueva confirmado por el usuario
    function revisarAgencia() {
      const box = $("#fc-ag-sug"), val = v("agencia-otra");
      const par = S.agencia === "Otra" && val && agOk !== val ? agenciaParecida(val, AGS) : null;
      if (!par) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = "⚠️ ¿Es la misma que <b>" + esc(par) + "</b>? Ya está en la lista." +
        '<div class="filters" style="margin:8px 0 0"><button type="button" class="btn sun" data-ag="usar">Usar ' + esc(par) + '</button>' +
        '<button type="button" class="btn" data-ag="otra">No, es otra agencia</button></div>';
      box.querySelector('[data-ag="usar"]').onclick = () => { box.hidden = true; agElegir(par, false); };
      box.querySelector('[data-ag="otra"]').onclick = () => { agOk = val; box.hidden = true; const e = root.querySelector('[data-err="agencia"]'); if (e) { e.textContent = "Se agregará como agencia nueva."; e.classList.remove("bad"); } };
    }
    let ultimoBuscado = "";
    async function autocompletar(doc, directo) {
      let c = directo || null;
      if (!c) {
        if (!op.buscarCliente || doc === ultimoBuscado) return;
        ultimoBuscado = doc;
        try { c = await op.buscarCliente(doc); } catch (e) { return; }
        if (!c) return;
      }
      const f = S.comprobante === "Factura";
      const llenar = (id, val) => { const el = $("#fc-" + id); if (el && !el.value.trim() && val) el.value = val; };
      llenar(f ? "razon" : "nombre", c.nombre); llenar("tel", c.tel);
      if (S.destino === "Lima" && S.entrega === "Delivery") { llenar("distrito", c.distrito); llenar("direccion", c.direccion); }
      if (S.destino === "Provincia" && c.ciudad && sinT(c.ciudad) !== "lima") {
        llenar("ciudad", c.ciudad);
        if (S.entregaProv === "Entrega a domicilio") { llenar("pdistrito", c.distrito); llenar("pdireccion", c.direccion); }
      }
      const h = root.querySelector('[data-err="' + (f ? "ruc" : "dni") + '"]');
      if (h) { h.classList.remove("bad"); h.textContent = "✓ Cliente encontrado en la base: se completaron sus datos. Revísalos."; }
      disparar();
    }
    /* Sugerencias mientras se escribe: busca en la base de clientes (solo en la app del vendedor). */
    let sugBox = null, sugTimer = null;
    function cerrarSug() { if (sugBox) { sugBox.remove(); sugBox = null; } }
    function sugerir(inp) {
      clearTimeout(sugTimer);
      sugTimer = setTimeout(async () => {
        const q = inp.value.trim(), esDoc = inp.id === "fc-dni" || inp.id === "fc-ruc", empresa = inp.id === "fc-ruc" || inp.id === "fc-razon";
        if ((esDoc && q.length < 3) || (!esDoc && q.length < 3)) { cerrarSug(); return; }
        const lista = await op.listaClientes();
        const palabras = sinT(q).split(/\s+/).filter(Boolean);
        const res = lista.filter(c => (empresa ? c[2].length === 11 : c[2].length !== 11) &&
          (esDoc ? c[2].indexOf(q) === 0 : palabras.every(p => sinT(c[0]).indexOf(p) >= 0))).slice(0, 6);
        cerrarSug();
        if (!res.length || document.activeElement !== inp) return;
        sugBox = document.createElement("div"); sugBox.className = "fc-sug"; sugBox.setAttribute("role", "listbox");
        sugBox.innerHTML = res.map((c, i) => '<button type="button" role="option" data-i="' + i + '"><b>' + esc(c[0]) + '</b><small>' + esc((c[1] || (c[2].length === 11 ? "RUC" : "DNI")) + " " + c[2]) + (c[4] ? " · " + esc(c[4]) : "") + '</small></button>').join("");
        sugBox.querySelectorAll("button").forEach(b => b.onmousedown = (ev) => {
          ev.preventDefault();
          const c = res[+b.dataset.i];
          const docId = empresa ? "ruc" : "dni", nomId = empresa ? "razon" : "nombre";
          $("#fc-" + docId).value = c[2]; $("#fc-" + nomId).value = c[0];
          ultimoBuscado = c[2]; cerrarSug();
          autocompletar(c[2], { nombre: c[0], tipoDoc: c[1], doc: c[2], tel: c[3], ciudad: c[4], distrito: c[5], direccion: c[6] });
        });
        inp.insertAdjacentElement("afterend", sugBox);
      }, 150);
    }
    root.addEventListener("focusout", e => { if (e.target.id && /^fc-(dni|ruc|nombre|razon)$/.test(e.target.id)) setTimeout(cerrarSug, 120); });
    root.addEventListener("focusin", e => { if (op.listaClientes && /^fc-(dni|ruc|nombre|razon)$/.test(e.target.id || "")) op.listaClientes(); });
    const sinT = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    root.addEventListener("input", e => {
      if (["fc-dni", "fc-ruc", "fc-aten-dni"].includes(e.target.id)) e.target.value = e.target.value.replace(/\D/g, "");
      if (e.target.id === "fc-agencia-otra") revisarAgencia();
      if (op.listaClientes && ["fc-dni", "fc-ruc", "fc-nombre", "fc-razon"].includes(e.target.id)) sugerir(e.target);
      if (e.target.id === "fc-dni" && e.target.value.length === 8) autocompletar(e.target.value);
      if (e.target.id === "fc-ruc" && e.target.value.length === 11) autocompletar(e.target.value);
      const er = root.querySelector('[data-err="' + e.target.id.replace("fc-", "") + '"]'); if (er) { er.textContent = ""; er.classList.remove("bad"); }
      disparar();
    });

    function datos() {
      const f = S.comprobante === "Factura";
      const c = { comprobante: S.comprobante, nombre: f ? v("razon") : v("nombre"), tipoDoc: f ? "RUC" : ((S.comprobante === "Ticket" || S.comprobante === "Sin venta") && !dig("dni") ? "" : "DNI"),
        doc: f ? dig("ruc") : dig("dni"), tel: dig("tel"), destino: S.destino,
        entrega: S.destino === "Provincia" ? S.entregaProv : S.entrega };
      if (S.destino === "Lima" && S.entrega === "Delivery") { c.distrito = v("distrito"); c.direccion = v("direccion"); c.referencia = v("referencia"); }
      if (S.destino === "Provincia") {
        c.ciudad = v("ciudad"); c.agencia = S.agencia === "Otra" ? v("agencia-otra") : S.agencia;
        if (S.entregaProv === "Entrega a domicilio") { c.distrito = v("pdistrito"); c.direccion = v("pdireccion"); c.referencia = v("preferencia"); }
        else c.sede = v("sede");
      }
      c.atencion = S.aten ? { tipo: drop && S.atenTipo === "Empresa" ? "Empresa" : "Persona", nombre: v("aten-nombre"), doc: dig("aten-dni"), tel: dig("aten-tel"), contacto: drop && S.atenTipo === "Empresa" ? v("aten-contacto") : "" } : null;
      return c;
    }
    function marcar(id, msg) { const e = root.querySelector('[data-err="' + id + '"]'); if (e) { e.textContent = msg; e.classList.add("bad"); } }
    function validar() {
      root.querySelectorAll(".hint.bad").forEach(e => { e.textContent = ""; e.classList.remove("bad"); });
      const c = datos(), malos = [];
      const m = (id, msg) => { marcar(id, msg); malos.push(id); };
      if (c.comprobante === "Factura") {
        if (!/^(10|15|17|20)\d{9}$/.test(c.doc)) m("ruc", "Ingresa un RUC válido de 11 dígitos.");
        if (!c.nombre) m("razon", "Ingresa la razón social.");
      } else {
        if (!c.nombre) m("nombre", "Ingresa nombre y apellidos.");
        if (((c.comprobante !== "Ticket" && c.comprobante !== "Sin venta") || c.doc) && !/^\d{8,12}$/.test(c.doc)) m("dni", "Ingresa un DNI de 8 dígitos (o tu carné de extranjería).");
      }
      if (c.tel.length < 9) m("tel", "Ingresa un teléfono de 9 dígitos.");
      if (c.destino === "Lima" && c.entrega === "Delivery") {
        if (!c.distrito) m("distrito", "Elige o escribe el distrito.");
        if (!c.direccion) m("direccion", "Ingresa la dirección de entrega.");
      }
      if (c.destino === "Provincia") {
        if (!c.ciudad) m("ciudad", "Ingresa la ciudad.");
        else if (/\d/.test(c.ciudad) || c.ciudad.length > 30) m("ciudad", "Escribe solo el nombre de la ciudad. La dirección va en los campos de abajo.");
        if (!c.agencia) m("agencia", "Elige o escribe la agencia.");
        else if (S.agencia === "Otra" && agOk !== c.agencia && agenciaParecida(c.agencia, AGS)) { revisarAgencia(); m("agencia", "Revisa el aviso: esa agencia parece estar en la lista."); }
        if (c.entrega === "Entrega a domicilio") {
          if (!c.distrito) m("pdistrito", "Ingresa el distrito.");
          if (!c.direccion) m("pdireccion", "Ingresa la dirección de entrega.");
        }
      }
      if (c.atencion) {
        if (!c.atencion.nombre) m("aten-nombre", "Ingresa el nombre de quien recibe.");
        if (c.atencion.tipo === "Empresa" ? !/^(10|15|17|20)\d{9}$/.test(c.atencion.doc) : !/^\d{8,12}$/.test(c.atencion.doc)) m("aten-dni", c.atencion.tipo === "Empresa" ? "RUC de 11 dígitos." : "DNI de 8 dígitos.");
        if (c.atencion.tel.length < 9) m("aten-tel", "Teléfono de 9 dígitos.");
      }
      if (malos.length) { const el = root.querySelector("#fc-" + malos[0]) || root.querySelector('[data-err="' + malos[0] + '"]'); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); if (el.focus) el.focus({ preventScroll: true }); } }
      return malos.length ? null : c;
    }
    function cargar(c) {
      if (!c) return;
      if (!c.nombre) { if (c.destino) { S.destino = c.destino === "Provincia" ? "Provincia" : "Lima"; pintar(); } return; }   // solo destino sugerido
      S.comprobante = sinVenta ? "Sin venta" : fijo ? fijo : (c.comprobante === "Factura" ? "Factura" : (c.comprobante === "Ticket" ? "Ticket" : "Boleta"));
      S.destino = c.destino === "Provincia" ? "Provincia" : "Lima";
      S.entrega = c.entrega === "Recojo en tienda" ? "Recojo en tienda" : "Delivery";
      const set = (id, val) => { if ($("#fc-" + id)) $("#fc-" + id).value = val || ""; };
      if (S.comprobante === "Factura") { set("razon", c.nombre); set("ruc", c.doc); } else { set("nombre", c.nombre); set("dni", c.doc); }
      set("tel", c.tel);
      if (S.destino === "Lima") { set("distrito", c.distrito); set("direccion", c.direccion); set("referencia", c.referencia); }
      else {
        S.entregaProv = c.entrega === "Entrega a domicilio" ? "Entrega a domicilio" : "Recojo en agencia";
        set("pdistrito", c.distrito); set("pdireccion", c.direccion); set("preferencia", c.referencia);
      }
      set("ciudad", c.ciudad); set("sede", c.sede);
      if (c.agencia) { if (AGENCIAS.includes(c.agencia)) S.agencia = c.agencia; else { S.agencia = "Otra"; set("agencia-otra", c.agencia); } }
      S.aten = drop || !!(c.atencion && c.atencion.nombre);
      S.atenTipo = c.atencion && c.atencion.tipo === "Empresa" ? "Empresa" : "Persona";
      if (c.atencion && c.atencion.nombre) { set("aten-nombre", c.atencion.nombre); set("aten-dni", c.atencion.doc); set("aten-tel", c.atencion.tel); set("aten-contacto", c.atencion.contacto); }
      pintar();
    }
    pintar(); cargar(inicial);
    return { datos, validar, cargar, onChange: fn => { alCambiar = fn; } };
  };

  /* Textos comunes para mensajes y etiquetas */
  window.TLtxt = {
    destinatario(c) {
      if (!c) return "";
      return c.nombre + " · " + c.tipoDoc + " " + c.doc;
    },
    lugar(c) {
      if (!c) return "";
      if (c.destino === "Provincia") return "PROVINCIA · " + (c.ciudad || "").toUpperCase();
      if (c.entrega === "Recojo en tienda") return "LIMA · RECOJO EN TIENDA";
      return "LIMA · " + (c.distrito || "").toUpperCase();
    }
  };
})();
