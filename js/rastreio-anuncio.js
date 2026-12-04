/* Origem do anúncio na página do teste grátis (03/12/2026).

   Lê utm_source, utm_medium, utm_campaign, utm_content, utm_term e fbclid do endereço, guarda no
   sessionStorage (para sobreviver a redirecionamento e troca de área na mesma aba) e junta os cookies
   _fbp e _fbc do pixel. O cadastro manda tudo isso para a edge teste-gratis, que grava no cliente e
   manda o Lead para a API de Conversões da Meta com o mesmo event_id do pixel.

   Funciona no navegador (window.MaestriaRastreio) e no Node (require), para os testes. */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.MaestriaRastreio = api;
})(typeof self !== "undefined" ? self : this, function () {
  var CHAVE = "maestria_rastreio";
  var CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];

  function limpo(v, max) {
    var s = String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").trim();
    return s ? s.slice(0, max || 200) : "";
  }

  /* Os parâmetros de anúncio que vieram no endereço ("?utm_content=video-03&fbclid=..."). */
  function lerDaUrl(busca) {
    var r = {};
    var p;
    try { p = new URLSearchParams(busca || ""); } catch (e) { return r; }
    for (var i = 0; i < CAMPOS.length; i++) {
      var v = limpo(p.get(CAMPOS[i]), CAMPOS[i] === "fbclid" ? 500 : 200);
      if (v) r[CAMPOS[i]] = v;
    }
    return r;
  }

  function lerCookie(texto, nome) {
    var partes = String(texto || "").split(";");
    for (var i = 0; i < partes.length; i++) {
      var kv = partes[i].trim();
      if (kv.indexOf(nome + "=") === 0) {
        try { return decodeURIComponent(kv.slice(nome.length + 1)); } catch (e) { return kv.slice(nome.length + 1); }
      }
    }
    return "";
  }

  /* fbc no formato da Meta: fb.1.<ms do clique>.<fbclid>. */
  function montarFbc(fbclid, ms) {
    var id = limpo(fbclid, 500);
    if (!id || !/^[A-Za-z0-9_\-.]+$/.test(id)) return "";
    return "fb.1." + Math.floor(ms) + "." + id;
  }

  /* Junta o que veio no endereço com o que já estava guardado nesta aba.
     Anúncio novo no endereço (tem utm ou fbclid) substitui o guardado; sem nada no endereço, vale o guardado. */
  function combinar(daUrl, guardado, agoraMs) {
    var temNovo = false;
    for (var k in daUrl) if (Object.prototype.hasOwnProperty.call(daUrl, k)) { temNovo = true; break; }
    var base = temNovo ? daUrl : (guardado || {});
    var r = {};
    for (var i = 0; i < CAMPOS.length; i++) if (base[CAMPOS[i]]) r[CAMPOS[i]] = base[CAMPOS[i]];
    if (r.fbclid) {
      // A hora do clique fica guardada junto, para o fbc não mudar a cada página.
      var mesmo = !temNovo || (guardado && guardado.fbclid === r.fbclid);
      r.fbclid_em = mesmo && guardado && guardado.fbclid_em ? guardado.fbclid_em : Math.floor(agoraMs);
    }
    return r;
  }

  /* Lê endereço, sessionStorage e cookies e devolve o pacote que vai no cadastro. */
  function coletar(opcoes) {
    var o = opcoes || {};
    var agora = o.agoraMs || Date.now();
    var armazem = o.armazem || null;
    var guardado = null;
    try { guardado = armazem ? JSON.parse(armazem.getItem(CHAVE) || "null") : null; } catch (e) { guardado = null; }
    var r = combinar(lerDaUrl(o.busca), guardado, agora);
    try { if (armazem) armazem.setItem(CHAVE, JSON.stringify(r)); } catch (e) {}
    var fbp = lerCookie(o.cookies, "_fbp");
    var fbcCookie = lerCookie(o.cookies, "_fbc");
    var saida = {};
    for (var i = 0; i < CAMPOS.length; i++) if (r[CAMPOS[i]]) saida[CAMPOS[i]] = r[CAMPOS[i]];
    if (/^fb\.\d\.\d{10,14}\.\d+$/.test(fbp)) saida.fbp = fbp;
    // O cookie _fbc do pixel vale mais; sem ele, monta a partir do fbclid e da hora do clique.
    if (/^fb\.\d\.\d{10,14}\.[A-Za-z0-9_\-.]+$/.test(fbcCookie)) saida.fbc = fbcCookie;
    else if (r.fbclid) saida.fbc = montarFbc(r.fbclid, r.fbclid_em || agora) || undefined;
    if (!saida.fbc) delete saida.fbc;
    return saida;
  }

  /* event_id do Lead: o mesmo vai no pixel e no servidor, para a Meta não contar duas vezes. */
  function novoEventId(cripto) {
    var c = cripto || (typeof crypto !== "undefined" ? crypto : null);
    if (c && typeof c.randomUUID === "function") return "lead-" + c.randomUUID();
    return "lead-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  return {
    CHAVE: CHAVE,
    lerDaUrl: lerDaUrl,
    lerCookie: lerCookie,
    montarFbc: montarFbc,
    combinar: combinar,
    coletar: coletar,
    novoEventId: novoEventId,
  };
});
