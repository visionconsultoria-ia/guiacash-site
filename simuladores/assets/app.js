import { SIMULADORES, TAXAS, brl, tempo } from './simuladores.js';
import { erroNome, erroEmail, erroWhats, soDigitos, dominioRecebeEmail } from './validacao.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const sim = SIMULADORES.find((s) => s.slug === document.body.dataset.simulador);
const form = $('#form-sim'), saida = $('#resultado'), modal = $('#cadastro');

// localStorage pode estar bloqueado (aba anônima, configurações do navegador).
const guarda = {
  ler(k) { try { return localStorage.getItem(k); } catch { return null; } },
  por(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* segue sem lembrar */ } },
};
const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };

/* ---------- Campos ---------- */
function numero(txt) {
  let t = txt.trim().replace(/[R$\s%]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
}
const formata = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const visivel = (f) => !f.se || form.elements[f.se[0]].value === f.se[1];
const atualizaVisiveis = () => sim.campos.filter((f) => f.se).forEach((f) => { $(`[data-campo="${f.id}"]`).hidden = !visivel(f); });

function ler() {
  const v = {};
  let erro = null;
  for (const f of sim.campos) {
    const input = form.elements[f.id];
    input.removeAttribute('aria-invalid');
    if (f.type === 'select') { v[f.id] = input.value; continue; }
    if (!visivel(f)) continue;
    const n = numero(input.value);
    let msg = null;
    if (Number.isNaN(n)) msg = `Preencha “${f.label}” com um número.`;
    else if (f.type === 'int' && !Number.isInteger(n)) msg = `“${f.label}” precisa ser um número inteiro.`;
    else if (n < f.min || n > f.max) msg = `“${f.label}” deve ficar entre ${formata(f.min)} e ${formata(f.max)}.`;
    if (msg && !erro) { erro = msg; input.setAttribute('aria-invalid', 'true'); input.focus(); }
    v[f.id] = n;
  }
  const cidade = cidades?.cidades.find(([n]) => n === v.cidade);
  if (cidade) v.curvas = { estado: cidades.estado, cidade: cidade.slice(1) };
  erro ??= sim.validar?.(v) ?? null;
  $('#erro-sim').textContent = erro ?? '';
  return erro ? null : v;
}

/* ---------- Cidades (um arquivo por estado, carregado ao escolher o estado) ---------- */
let cidades = null;
async function carregarCidades(campo) {
  const uf = form.elements[campo.cidadesDe].value, select = form.elements[campo.id];
  const aviso = (t) => select.replaceChildren(new Option(t, ''));
  cidades = null;
  if (!uf) return aviso('Selecione o estado primeiro');
  aviso('Carregando...');
  const arquivo = uf.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll(' ', '-');
  try {
    const r = await fetch(new URL(`./cidades/${arquivo}.json`, import.meta.url));
    if (!r.ok) throw new Error(r.status);
    const dados = await r.json();
    if (form.elements[campo.cidadesDe].value !== uf) return; // trocou de estado enquanto carregava
    cidades = dados;
    select.replaceChildren(new Option('Selecione a cidade', ''), ...dados.cidades.map(([n]) => new Option(n, n)));
  } catch { aviso('Não foi possível carregar as cidades'); }
}

/* ---------- Resultado ---------- */
let graficos = []; // funções que redesenham cada gráfico quando a tela muda de largura
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const rolarAteResultado = () => saida.scrollIntoView({ behavior: semMovimento.matches ? 'auto' : 'smooth', block: 'nearest' });

// A conta é instantânea; a pausa curta só deixa claro que algo aconteceu.
const ETAPAS = ['Lendo os seus dados...', 'Fazendo as contas...', 'Montando o seu resultado...'];
async function animarCalculo() {
  const caixa = el('div', 'calculando'), barrinhas = el('div', 'barrinhas'), texto = el('p', '', ETAPAS[0]);
  barrinhas.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < 5; k++) barrinhas.append(el('i'));
  caixa.append(barrinhas, texto);
  graficos = [];
  saida.replaceChildren(caixa);
  rolarAteResultado();
  for (const etapa of ETAPAS) {
    texto.textContent = etapa;
    await new Promise((ok) => setTimeout(ok, 650));
  }
}
function mostrarPronto() {
  const caixa = el('div', 'calculando'), botao = el('button', 'botao', 'Ver meu resultado');
  botao.type = 'button';
  botao.addEventListener('click', () => modal.showModal());
  caixa.append(el('p', 'destaque', 'Seu resultado está pronto'), botao);
  saida.replaceChildren(caixa);
}

function mostrar(v) {
  const r = sim.calcular(v);
  saida.replaceChildren(el('h2', 'destaque', r.titulo));
  graficos = [];
  if (r.aviso) saida.append(el('p', r.aviso.bom ? 'aviso bom' : 'aviso', r.aviso.texto));
  if (r.roscas) saida.append(roscas(r.roscas));
  if (r.cards?.length) {
    const dl = el('dl', 'numeros');
    for (const [k, val, sub] of r.cards) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', val)); if (sub) d.append(el('dd', 'sub-card', sub)); dl.append(d); }
    saida.append(dl);
  }
  for (const sec of r.secoes ?? []) {
    saida.append(el('h3', '', sec.titulo));
    if (sec.ajustavel) ajustavel(sec.ajustavel);
    else saida.append(sec.barras ? barras(sec.barras) : grade(sec.tabela));
    if (sec.texto) saida.append(el('p', 'explica', sec.texto));
  }
  if (r.chart) {
    if (r.secoes) saida.append(el('h3', '', 'Evolução do seu patrimônio'));
    const caixa = el('div', 'grafico');
    saida.append(caixa);
    graficos.push(() => linhas(caixa, r.chart));
    graficos.at(-1)();
  }
  if (r.table) saida.append(tabela(r.table));
  if (r.nota) saida.append(el('p', 'nota', r.nota));
  saida.focus({ preventScroll: true });
  saida.classList.remove('entrou');
  void saida.offsetWidth; // reinicia a animação de entrada
  saida.classList.add('entrou');
  rolarAteResultado();
}

function roscas(lista) {
  const caixa = el('div', 'roscas'), R = 42, volta = 2 * Math.PI * R;
  lista.forEach(({ valor, texto, legenda }, k) => {
    const fig = el('figure', `rosca r${k}`);
    const g = s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    s('circle', { cx: 50, cy: 50, r: R, class: 'trilho' }, g);
    s('circle', { cx: 50, cy: 50, r: R, class: 'parte', transform: 'rotate(-90 50 50)', 'stroke-dasharray': `${(valor / 100) * volta} ${volta}` }, g);
    s('text', { x: 50, y: 57, 'text-anchor': 'middle' }, g, texto);
    fig.append(g, el('figcaption', '', legenda));
    caixa.append(fig);
  });
  return caixa;
}

// Bloco com controles deslizantes: gráfico e quadros mudam na hora.
function ajustavel({ controles, calcular }) {
  const bloco = el('div', 'ajustavel'), ajustes = el('div', 'ajustes'), caixa = el('div', 'grafico'), quadros = el('div', 'quadros');
  bloco.setAttribute('aria-live', 'off');
  const valores = Object.fromEntries(controles.map((k) => [k.id, k.valor]));
  const pintar = () => {
    const r = calcular(valores);
    linhas(caixa, r.chart);
    quadros.replaceChildren(...r.quadros.map(([titulo, itens]) => {
      const q = el('div', 'quadro'), dl = el('dl');
      for (const [k, val] of itens) dl.append(el('dt', '', k), el('dd', '', val));
      q.append(el('strong', '', titulo), dl);
      return q;
    }));
  };
  for (const k of controles) {
    const l = el('label'), topo = el('span'), mostra = el('output', '', k.formato(k.valor)), input = el('input');
    Object.assign(input, { type: 'range', min: k.min, max: k.max, step: k.passo, value: k.valor });
    input.setAttribute('aria-valuetext', k.formato(k.valor));
    input.addEventListener('input', () => {
      valores[k.id] = Number(input.value);
      mostra.textContent = k.formato(valores[k.id]);
      input.setAttribute('aria-valuetext', mostra.textContent);
      pintar();
    });
    topo.append(k.label, mostra); l.append(topo, input); ajustes.append(l);
  }
  bloco.append(ajustes, caixa, quadros);
  saida.append(bloco);
  graficos.push(pintar);
  pintar();
}

function grade(t) {
  const rol = el('div', 'rolagem'), tb = el('table'), tr = el('tr');
  t.head.forEach((h) => { const th = el('th', '', h); th.scope = 'col'; tr.append(th); });
  const head = el('thead'); head.append(tr);
  const body = el('tbody');
  for (const linha of t.rows) {
    const l = el('tr');
    linha.forEach((x, n) => { const cel = el(n ? 'td' : 'th', '', x); if (!n) cel.scope = 'row'; l.append(cel); });
    body.append(l);
  }
  tb.append(head, body); rol.append(tb);
  return rol;
}
function tabela(t) {
  const d = el('details'); d.open = !!t.aberta;
  d.append(el('summary', '', t.aberta ? 'Detalhes' : 'Ver tabela'), grade(t));
  return d;
}

function barras(itens) {
  const max = Math.max(...itens.map(([, val]) => val));
  const caixa = el('div', 'barras');
  for (const [nome, val, eu] of itens) {
    const l = el('div', eu ? 'barra eu' : 'barra');
    const trilho = el('i'), cheia = el('b');
    cheia.style.width = `${(val / max) * 100}%`;
    trilho.append(cheia);
    l.append(el('span', '', nome), trilho, el('strong', '', brl(val)));
    caixa.append(l);
  }
  return caixa;
}

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, pai, texto) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (texto != null) e.textContent = texto; pai?.append(e); return e; };
const curto = (v) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : formata(Math.round(v)));

function linhas(caixa, { serie, nomes, chaves, area }) {
  const L = caixa.clientWidth, A = 240, m = { e: 56, d: 12, t: 10, b: 26 };
  if (!L || serie.length < 2) return;
  caixa.replaceChildren();
  const leg = el('div', 'legenda');
  nomes.forEach((n, k) => leg.append(el('span', `s${k}`, n)));
  caixa.append(leg);
  const max = Math.max(...serie.flatMap((p) => chaves.map((k) => p[k])), 1);
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= bruto);
  const topo = Math.ceil(max / passo) * passo, ult = serie.length - 1;
  const x = (k) => m.e + (k / ult) * (L - m.e - m.d), y = (v) => m.t + (1 - v / topo) * (A - m.t - m.b);
  const g = s('svg', { width: L, height: A, role: 'img', 'aria-label': `Evolução de ${nomes.join(' e ')}. Os valores estão logo abaixo.` });
  for (let v = 0; v <= topo + passo / 2; v += passo) {
    s('line', { x1: m.e, x2: L - m.d, y1: y(v), y2: y(v), class: 'grade-l' }, g);
    s('text', { x: m.e - 8, y: y(v) + 4, 'text-anchor': 'end' }, g, curto(v));
  }
  const anos = ult >= 24;
  const un = anos ? 12 : 1, salto = [1, 2, 5, 10, 20, 50].find((p) => ult / un / p <= 6) * un;
  const marcas = Array.from({ length: Math.floor(ult / salto) + 1 }, (_, k) => k * salto);
  marcas.forEach((k, j) => s('text', { x: x(k), y: A - 6, 'text-anchor': j === 0 ? 'start' : x(k) > L - 40 ? 'end' : 'middle' }, g, anos ? `${k / 12} a` : `${k} m`));
  if (area) chaves.forEach((ch, k) => s('path', { class: `area s${k}`, d: `M${x(0)} ${y(0)}${serie.map((p, n) => `L${x(n).toFixed(1)} ${y(p[ch]).toFixed(1)}`).join('')}L${x(ult)} ${y(0)}Z` }, g));
  chaves.forEach((ch, k) => s('path', { class: `linha s${k}`, d: serie.map((p, n) => `${n ? 'L' : 'M'}${x(n).toFixed(1)} ${y(p[ch]).toFixed(1)}`).join('') }, g));
  const mira = s('line', { y1: m.t, y2: A - m.b, class: 'mira', visibility: 'hidden' }, g);
  const pontos = chaves.map((_, k) => s('circle', { r: 4.5, class: `ponto s${k}`, visibility: 'hidden' }, g));
  caixa.append(g);
  const dica = el('div', 'dica'); dica.hidden = true; caixa.append(dica);
  g.addEventListener('pointermove', (e) => {
    const px = e.clientX - g.getBoundingClientRect().left;
    const k = Math.max(0, Math.min(ult, Math.round(((px - m.e) / (L - m.e - m.d)) * ult)));
    mira.setAttribute('x1', x(k)); mira.setAttribute('x2', x(k)); mira.setAttribute('visibility', 'visible');
    pontos.forEach((p, j) => { p.setAttribute('cx', x(k)); p.setAttribute('cy', y(serie[k][chaves[j]])); p.setAttribute('visibility', 'visible'); });
    dica.replaceChildren(el('strong', '', k ? tempo(serie[k].mes) : 'Início'), ...chaves.map((ch, j) => el('span', `s${j}`, `${nomes[j]}: ${brl(serie[k][ch])}`)));
    dica.hidden = false;
    dica.style.left = `${Math.max(0, Math.min(L - dica.offsetWidth, x(k) + (x(k) > L / 2 ? -dica.offsetWidth - 12 : 12)))}px`;
  });
  g.addEventListener('pointerleave', () => { dica.hidden = true; [mira, ...pontos].forEach((p) => p.setAttribute('visibility', 'hidden')); });
}
let espera; addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => graficos.forEach((f) => f()), 150); });

/* ---------- Leads ---------- */
async function enviar(lead) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/leads_simuladores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: 'return=minimal' },
    body: JSON.stringify(lead), signal: AbortSignal.timeout(8000),
  });
  // 409 = este id já foi gravado numa tentativa anterior.
  if (!r.ok && r.status !== 409) throw new Error(`Supabase ${r.status}`);
}
async function reenviarPendente() {
  const p = guarda.ler('gc_lead_pendente');
  if (!p || !SUPABASE_URL) return;
  try { await enviar(JSON.parse(p)); guarda.por('gc_lead_pendente', null); } catch { /* tenta de novo na próxima visita */ }
}
let liberado = guarda.ler('gc_lead') === '1', valores = null;
$('.teste').hidden = !!SUPABASE_URL;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const botao = $('.botao', form);
  if (botao.disabled) return;
  valores = ler();
  if (!valores) return;
  botao.disabled = true;
  await animarCalculo();
  botao.disabled = false;
  if (liberado) mostrar(valores);
  else { mostrarPronto(); modal.showModal(); }
});
form.addEventListener('change', (e) => {
  atualizaVisiveis();
  const campo = sim.campos.find((f) => f.cidadesDe && f.cidadesDe === e.target.name);
  if (campo) carregarCidades(campo);
});
form.addEventListener('focusout', (e) => {
  const f = sim.campos.find((k) => k.id === e.target.name);
  if (!f || f.type === 'select') return;
  const n = numero(e.target.value);
  if (!Number.isNaN(n)) e.target.value = formata(n);
});
$('.fechar').addEventListener('click', () => modal.close());

$('#whats').addEventListener('input', (e) => {
  const d = soDigitos(e.target.value).slice(0, 11);
  const corte = d.length > 10 ? 7 : 6;
  e.target.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, corte)}-${d.slice(corte)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
});

const REGRAS = { nome: erroNome, email: erroEmail, whats: erroWhats };
function marcar(id, msg) {
  $(`#${id}-e`).textContent = msg ?? '';
  if (msg) $(`#${id}`).setAttribute('aria-invalid', 'true'); else $(`#${id}`).removeAttribute('aria-invalid');
  return !msg;
}
const conferir = (id) => marcar(id, REGRAS[id]($(`#${id}`).value.trim()));
for (const id of Object.keys(REGRAS)) {
  $(`#${id}`).addEventListener('blur', (e) => { if (e.target.value.trim()) conferir(id); });
  // Depois de um erro, corrige o aviso enquanto a pessoa digita.
  $(`#${id}`).addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) conferir(id); });
}

$('#form-lead').addEventListener('submit', async (e) => {
  e.preventDefault();
  const botao = $('#form-lead .botao');
  if (botao.disabled) return;
  const errados = Object.keys(REGRAS).filter((id) => !conferir(id));
  if (errados.length) { $(`#${errados[0]}`).focus(); return; }
  const nome = $('#nome').value.trim(), email = $('#email').value.trim().toLowerCase(), fone = soDigitos($('#whats').value);

  const ocupado = (sim) => { botao.disabled = sim; botao.textContent = sim ? 'Só um instante...' : 'Ver meu resultado'; };
  ocupado(true);
  if (!(await dominioRecebeEmail(email))) {
    ocupado(false);
    marcar('email', `O endereço “${email.split('@')[1]}” não recebe e-mails. Confira se digitou certo.`);
    $('#email').focus();
    return;
  }

  if (SUPABASE_URL) {
    const q = new URLSearchParams(location.search);
    const lead = {
      id: crypto.randomUUID(), nome, email, whatsapp: fone ? `55${fone}` : null, aceita_contato: $('#aceite').checked,
      simulador: sim.slug,
      ...Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].filter((k) => q.has(k)).map((k) => [k, q.get(k).slice(0, 200)])),
    };
    // Falha no envio não pode travar a pessoa: guarda no aparelho e tenta na próxima visita.
    try { await enviar(lead); } catch (err) { console.error('Lead não enviado', err); guarda.por('gc_lead_pendente', JSON.stringify(lead)); }
    guarda.por('gc_lead', '1');
  }
  ocupado(false);
  liberado = true;
  modal.close();
  mostrar(valores);
});

/* ---------- Taxas atuais (Banco Central) ---------- */
const SERIES = { selic: 432, cdi: 4389, ipca: 13522, tr: 226 };
async function taxasAtuais() {
  await Promise.all(sim.campos.filter((f) => f.taxa).map(async (f) => {
    const input = form.elements[f.id], antes = input.value;
    try {
      const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${SERIES[f.taxa]}/dados/ultimos/1?formato=json`, { signal: AbortSignal.timeout(8000) });
      const n = Number((await r.json())[0].valor);
      if (Number.isFinite(n) && input.value === antes && document.activeElement !== input) input.value = formata(n);
    } catch { /* mantém a taxa de reserva */ }
  }));
}

// Média anual do IPCA nos últimos 36 meses.
async function inflacaoMedia() {
  const dia = (d) => d.toLocaleDateString('pt-BR'), hoje = new Date(), inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 39, 1);
  try {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=${dia(inicio)}&dataFinal=${dia(hoje)}`, { signal: AbortSignal.timeout(8000) });
    const meses = (await r.json()).slice(-36).map((m) => Number(m.valor));
    if (meses.length === 36 && meses.every(Number.isFinite)) TAXAS.ipcaMedia = (meses.reduce((a, m) => a * (1 + m / 100), 1) ** (1 / 3) - 1) * 100;
  } catch { /* mantém a média de reserva */ }
}

atualizaVisiveis();
taxasAtuais();
if (sim.usaInflacao) inflacaoMedia();
sim.campos.filter((f) => f.cidadesDe).forEach(carregarCidades); // o navegador pode ter restaurado o estado escolhido
reenviarPendente();
