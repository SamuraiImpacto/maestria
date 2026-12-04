// Contas do painel do teste grátis (/teste/painel/), separadas da tela para o portão testar (03/12/2026, #208).
// Funciona no navegador (window.PainelTeste) e no Node (require).
(function (raiz, fabrica) {
  "use strict";
  var api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.PainelTeste = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DIA = 864e5;
  // Corte da régua v2: quem se cadastrou antes é a turma antiga (o servidor manda o valor certo).
  var CORTE_PADRAO = "2026-12-04T00:00:00-03:00";

  var PERIODOS = { "7": "7 dias", "30": "30 dias", tudo: "Tudo" };
  var TURMAS = { todas: "Todas", novos: "Novos (campanha)", antigos: "Turma antiga" };

  function ms(iso) {
    var t = Date.parse(iso || "");
    return isFinite(t) ? t : null;
  }

  /** "novos" para quem se cadastrou a partir do corte, "antigos" para quem veio antes. */
  function turmaDe(r, corteIso) {
    var c = ms(r && r.teste_criado_em), corte = ms(corteIso) || ms(CORTE_PADRAO);
    return c !== null && c >= corte ? "novos" : "antigos";
  }

  /** Aplica período (7, 30 ou tudo), turma e busca por nome, e-mail ou criativo. */
  function filtrar(dados, f, agora, corteIso) {
    var periodo = (f && f.periodo) || "tudo", turma = (f && f.turma) || "todas";
    var busca = String((f && f.busca) || "").trim().toLowerCase();
    return (dados || []).filter(function (r) {
      if (periodo !== "tudo") {
        var c = ms(r.teste_criado_em);
        if (c === null || agora - c > Number(periodo) * DIA) return false;
      }
      if (turma !== "todas" && turmaDe(r, corteIso) !== turma) return false;
      if (busca) {
        var alvo = [r.nome, r.email, r.utm_content, r.teste_origem].join(" ").toLowerCase();
        if (alvo.indexOf(busca) < 0) return false;
      }
      return true;
    });
  }

  /** Cada etapa do funil com a taxa sobre a etapa anterior (a primeira fica sem taxa). */
  function passagem(etapas) {
    return (etapas || []).map(function (e, i) {
      var antes = i ? etapas[i - 1][1] : null;
      return { nome: e[0], qtd: e[1], taxa: antes ? Math.round(e[1] * 1000 / antes) / 10 : null };
    });
  }

  /** Porcentagem com uma casa, sem dividir por zero. */
  function taxa(parte, todo) {
    return todo ? Math.round(parte * 1000 / todo) / 10 : 0;
  }

  var ROTULOS = {
    email_acesso_em: "e-mail de acesso",
    zap_acesso_em: "WhatsApp de acesso",
    teste_aviso_instalar_em: "WhatsApp de 24 h",
    teste_aviso_fim_proximo_em: "e-mail da véspera",
    teste_aviso_fim_em: "e-mail do fim",
    instalou_sem_usar: "WhatsApp: instalou e não usou",
    meio_do_teste: "WhatsApp: meio do teste",
    vespera: "WhatsApp: véspera",
    depois_do_fim: "WhatsApp: depois do fim",
  };

  /** O que a pessoa já recebeu, em ordem de data: [{rotulo, em}]. */
  function mensagens(r) {
    var lista = [];
    ["email_acesso_em", "zap_acesso_em", "teste_aviso_instalar_em", "teste_aviso_fim_proximo_em", "teste_aviso_fim_em"]
      .forEach(function (k) { if (ms(r[k]) !== null) lista.push({ rotulo: ROTULOS[k], em: r[k] }); });
    var regua = r.teste_regua || {};
    Object.keys(regua).forEach(function (k) {
      if (ms(regua[k]) !== null) lista.push({ rotulo: ROTULOS[k] || k, em: regua[k] });
    });
    return lista.sort(function (a, b) { return ms(a.em) - ms(b.em); });
  }

  /** Dias desde o último contato nosso, ou null se nunca recebeu nada. */
  function diasDesdeContato(r, agora) {
    var m = mensagens(r);
    if (!m.length) return null;
    return Math.floor((agora - ms(m[m.length - 1].em)) / DIA);
  }

  return {
    PERIODOS: PERIODOS, TURMAS: TURMAS, CORTE_PADRAO: CORTE_PADRAO,
    turmaDe: turmaDe, filtrar: filtrar, passagem: passagem, taxa: taxa, mensagens: mensagens,
    diasDesdeContato: diasDesdeContato,
  };
});
