// Testes das contas do painel do teste grátis (03/12/2026, #208). Rodar: node --test tests/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../js/painel-teste.js");

const AGORA = Date.parse("2026-12-10T12:00:00-03:00");
const D = 864e5;
const iso = (t) => new Date(t).toISOString();
const CORTE = "2026-12-04T00:00:00-03:00";

const dados = [
  { nome: "Ana Souza", email: "ana@x.com", utm_content: "ad-b-versus", teste_criado_em: iso(AGORA - 2 * D) },
  { nome: "Bruno Lima", email: "bruno@x.com", teste_criado_em: iso(AGORA - 10 * D) },
  { nome: "Carla Dias", email: "carla@x.com", teste_criado_em: iso(AGORA - 40 * D) },
];

test("turma pelo corte da régua", () => {
  assert.equal(P.turmaDe(dados[0], CORTE), "novos");
  assert.equal(P.turmaDe(dados[1], CORTE), "antigos");
  assert.equal(P.turmaDe({}, CORTE), "antigos");
  assert.equal(P.turmaDe(dados[0], ""), "novos");
});

test("filtro de período", () => {
  assert.equal(P.filtrar(dados, { periodo: "7" }, AGORA, CORTE).length, 1);
  assert.equal(P.filtrar(dados, { periodo: "30" }, AGORA, CORTE).length, 2);
  assert.equal(P.filtrar(dados, { periodo: "tudo" }, AGORA, CORTE).length, 3);
});

test("filtro de turma e busca", () => {
  assert.deepEqual(P.filtrar(dados, { turma: "antigos" }, AGORA, CORTE).map((r) => r.nome), ["Bruno Lima", "Carla Dias"]);
  assert.deepEqual(P.filtrar(dados, { busca: "VERSUS" }, AGORA, CORTE).map((r) => r.nome), ["Ana Souza"]);
  assert.deepEqual(P.filtrar(dados, { busca: "bruno@" }, AGORA, CORTE).map((r) => r.nome), ["Bruno Lima"]);
});

test("passagem entre etapas do funil", () => {
  const p = P.passagem([["Abriram", 200], ["Cadastraram", 30], ["Instalaram", 9], ["Compraram", 0]]);
  assert.equal(p[0].taxa, null);
  assert.equal(p[1].taxa, 15);
  assert.equal(p[2].taxa, 30);
  assert.equal(p[3].taxa, 0);
  assert.equal(P.passagem([["Abriram", 0], ["Cadastraram", 0]])[1].taxa, null);
});

test("taxa sem dividir por zero", () => {
  assert.equal(P.taxa(1, 3), 33.3);
  assert.equal(P.taxa(5, 0), 0);
});

test("mensagens recebidas em ordem e dias desde o último contato", () => {
  const r = {
    email_acesso_em: iso(AGORA - 5 * D),
    zap_acesso_em: iso(AGORA - 5 * D + 60000),
    teste_regua: { instalou_sem_usar: iso(AGORA - 3 * D), lixo: "não é data" },
  };
  const m = P.mensagens(r);
  assert.deepEqual(m.map((x) => x.rotulo), ["e-mail de acesso", "WhatsApp de acesso", "WhatsApp: instalou e não usou"]);
  assert.equal(P.diasDesdeContato(r, AGORA), 3);
  assert.equal(P.diasDesdeContato({}, AGORA), null);
});
