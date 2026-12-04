// Testes da origem do anúncio da /teste/ (03/12/2026). Rodar: node --test tests/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = require("../js/rastreio-anuncio.js");

function armazemFalso() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}

test("lê as UTM e o fbclid do endereço e ignora o resto", () => {
  const r = R.lerDaUrl("?o=evento&utm_source=facebook&utm_medium=paid&utm_campaign=remarketing&utm_content=video-03&utm_term=&fbclid=IwAR9xyz");
  assert.deepEqual(r, {
    utm_source: "facebook", utm_medium: "paid", utm_campaign: "remarketing", utm_content: "video-03", fbclid: "IwAR9xyz",
  });
});

test("fbc no formato fb.1.<ms>.<fbclid>", () => {
  assert.equal(R.montarFbc("IwAR9xyz", 1733270400999.7), "fb.1.1733270400999.IwAR9xyz");
  assert.equal(R.montarFbc("", 1), "");
  assert.equal(R.montarFbc("<script>", 1), "");
});

test("guarda na aba e sobrevive à troca de página sem UTM no endereço", () => {
  const a = armazemFalso();
  const primeira = R.coletar({ busca: "?utm_content=video-03&fbclid=IwAR9xyz", armazem: a, cookies: "", agoraMs: 1733270400000 });
  assert.equal(primeira.utm_content, "video-03");
  assert.equal(primeira.fbc, "fb.1.1733270400000.IwAR9xyz");
  // Outra página da mesma aba, sem nada no endereço e mais tarde: mesma origem e o mesmo fbc.
  const depois = R.coletar({ busca: "?a=trab", armazem: a, cookies: "", agoraMs: 1733270999999 });
  assert.equal(depois.utm_content, "video-03");
  assert.equal(depois.fbc, "fb.1.1733270400000.IwAR9xyz");
});

test("anúncio novo no endereço substitui o guardado", () => {
  const a = armazemFalso();
  R.coletar({ busca: "?utm_content=video-03", armazem: a, agoraMs: 1 });
  const r = R.coletar({ busca: "?utm_content=video-07", armazem: a, agoraMs: 2 });
  assert.equal(r.utm_content, "video-07");
});

test("cookies do pixel: _fbp entra e _fbc vale mais que o montado", () => {
  const r = R.coletar({
    busca: "?fbclid=IwAR9xyz", armazem: armazemFalso(), agoraMs: 1733270400000,
    cookies: "outro=1; _fbp=fb.1.1733270000000.123456789; _fbc=fb.1.1733260000000.IwAR9xyz",
  });
  assert.equal(r.fbp, "fb.1.1733270000000.123456789");
  assert.equal(r.fbc, "fb.1.1733260000000.IwAR9xyz");
  const sem = R.coletar({ busca: "", armazem: armazemFalso(), cookies: "_fbp=lixo" });
  assert.deepEqual(sem, {});
});

test("sessionStorage bloqueado não quebra a página", () => {
  const quebrado = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("bloqueado"); } };
  const r = R.coletar({ busca: "?utm_content=video-01", armazem: quebrado });
  assert.equal(r.utm_content, "video-01");
});

test("event_id do Lead: com randomUUID e sem ele", () => {
  assert.equal(R.novoEventId({ randomUUID: () => "1234-abcd" }), "lead-1234-abcd");
  assert.match(R.novoEventId({}), /^lead-[a-z0-9]+-[a-z0-9]+$/);
});

// pixel.js: na página marcada com data-pixel-lead="manual", o envio do formulário não dispara Lead.
function rodarPixel(marca) {
  const chamadas = [];
  const ouvintes = [];
  const form = { addEventListener: (ev, fn) => ouvintes.push(fn) };
  const documento = {
    readyState: "complete",
    documentElement: { getAttribute: (n) => (n === "data-pixel-lead" ? marca : null) },
    querySelectorAll: () => [form],
    getElementById: () => null,
    addEventListener: () => {},
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }],
  };
  const janela = {};
  janela.fbq = function () { chamadas.push([...arguments]); };
  janela._fbq = janela.fbq;
  const ctx = vm.createContext({ window: janela, document: documento, fbq: janela.fbq, Date });
  // O snippet do Meta usa f = window; com fbq já definido ele não recria nada.
  const fonte = fs.readFileSync(path.join(__dirname, "..", "js", "pixel.js"), "utf8");
  vm.runInContext(fonte, ctx);
  ouvintes.forEach((fn) => fn());
  return chamadas.filter((c) => c[0] === "track" && c[1] === "Lead").length;
}

test("pixel.js: Lead automático desligado só onde a página pede", () => {
  assert.equal(rodarPixel("manual"), 0);
  assert.equal(rodarPixel(null), 1);
});
