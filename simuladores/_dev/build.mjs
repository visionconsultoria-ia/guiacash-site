// Gera as páginas de simuladores/ a partir de assets/simuladores.js.  Uso: npm run build (nesta pasta)
import { mkdirSync, writeFileSync } from 'node:fs';
import { SIMULADORES } from '../assets/simuladores.js';

const SITE = 'https://guiacash-app.visioncapacita.com.br';
const BASE = `${SITE}/simuladores`;
const DESTINO = new URL('../', import.meta.url);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICONES = {
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6"/>',
  growth: '<path d="M4 4v16h16M8 15l4-4 3 3 5-7"/>', compare: '<path d="M6 20V10M12 20V4M18 20v-7"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
  home: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 2 3 3 7 3s7-1 7-3V6M5 12c0 2 3 3 7 3s7-1 7-3"/>', percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
};
const icone = (n) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;

function campo(f) {
  const attrs = `id="${f.id}" name="${f.id}"${f.hint ? ` aria-describedby="${f.id}-h"` : ''}`;
  const input = f.type === 'select'
    ? `<select ${attrs}>${f.options.map(([v, t]) => `<option value="${esc(v)}"${v === f.value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
    : `<div class="entrada">${f.type === 'money' ? '<span>R$</span>' : ''}<input ${attrs} type="text" inputmode="${f.type === 'int' ? 'numeric' : 'decimal'}" autocomplete="off" value="${f.value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}"></div>`;
  return `<div class="campo" data-campo="${f.id}"><label for="${f.id}">${esc(f.label)}</label>${input}${f.hint ? `<small id="${f.id}-h">${esc(f.hint)}</small>` : ''}</div>`;
}
function campos(s) {
  const grupos = [...new Set(s.campos.map((f) => f.grupo))];
  return grupos.map((g) => {
    const html = s.campos.filter((f) => f.grupo === g).map(campo).join('\n');
    return g ? `<fieldset><legend>${g}</legend>${html}</fieldset>` : html;
  }).join('\n');
}
const cards = (lista, raiz) => `<ul class="grade">${lista.map((s) => `<li><a class="card" href="${raiz}${s.slug}/">${icone(s.icon)}<strong>${s.titulo}</strong><span>${s.resumo}</span></a></li>`).join('')}</ul>`;

const pagina = ({ titulo, desc, caminho, raiz, corpo, slug }) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} | Guia Cash</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(titulo)} | Guia Cash">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${SITE}/guia-cash-logo.png">
<link rel="canonical" href="${BASE}/${caminho}">
<link rel="icon" href="${raiz}../favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${raiz}assets/style.css">
</head>
<body${slug ? ` data-simulador="${slug}"` : ''}>
<header class="topo"><div class="wrap">
<a href="${raiz}"><img src="${raiz}../guia-cash-logo.png" alt="Guia Cash, simuladores" width="830" height="265"></a>
<a class="botao-leve" href="${SITE}/">Conhecer o Guia Cash</a>
</div></header>
<main class="wrap">
${corpo}
<aside class="convite"><div><h2>Fez as contas? Agora organize a rotina.</h2><p>O Guia Cash reúne finanças pessoais, da empresa e dívidas em um só lugar.</p></div><a href="${SITE}/">Conhecer o Guia Cash</a></aside>
</main>
<footer><div class="wrap">
<p>Os simuladores são educativos e usam estimativas. Não são recomendação de investimento.</p>
<p><a href="${SITE}/privacidade/">Política de Privacidade</a> <a href="${SITE}/termos/">Termos de Uso</a></p>
<p>© Vision Educação e Capacitação. Todos os direitos reservados.</p>
</div></footer>
${slug ? modal(raiz) : ''}
</body>
</html>
`;

const ICONES_CADASTRO = {
  nome: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 4-7 8-7s8 2.5 8 7"/></svg>',
  email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
  whats: '<svg class="whats" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>',
};
const campoCadastro = (id, label, attrs) => `<div class="campo"><label for="${id}">${label}</label><div class="entrada">${ICONES_CADASTRO[id]}<input id="${id}" aria-describedby="${id}-e" ${attrs}></div><small class="erro-campo" id="${id}-e" role="alert"></small></div>`;

const modal = (raiz) => `<dialog id="cadastro" aria-labelledby="cad-t">
<form id="form-lead" novalidate>
<button type="button" class="fechar" aria-label="Fechar">×</button>
<img src="${raiz}../guia-cash-logo.png" alt="" width="830" height="265">
<h2 id="cad-t">Seu resultado está pronto</h2>
<p>Faça um cadastro rápido e grátis para ver. Ele libera todos os simuladores neste aparelho.</p>
<p class="teste" hidden>Modo de teste: este cadastro não será enviado.</p>
${campoCadastro('nome', 'Nome', 'autocomplete="name" maxlength="120" required')}
${campoCadastro('email', 'E-mail', 'type="email" autocomplete="email" placeholder="nome@gmail.com" maxlength="160" required')}
${campoCadastro('whats', 'WhatsApp com DDD <span>(opcional)</span>', 'type="tel" autocomplete="tel-national" placeholder="(51) 99999-9999" maxlength="20"')}
<label class="aceite"><input type="checkbox" id="aceite"> <span>Quero receber dicas e ofertas do Guia Cash por e-mail e WhatsApp.</span></label>
<button class="botao" type="submit">Ver meu resultado</button>
<small>Os valores que você digita no simulador não são enviados. Veja a <a href="${SITE}/privacidade/" target="_blank" rel="noopener">Política de Privacidade</a>.</small>
</form>
</dialog>
<script type="module" src="${raiz}assets/app.js"></script>`;

const grava = (rel, html) => { mkdirSync(new URL(rel, DESTINO), { recursive: true }); writeFileSync(new URL(`${rel}index.html`, DESTINO), html); };

grava('', pagina({
  titulo: 'Simuladores financeiros gratuitos', caminho: '', raiz: './',
  desc: 'Simuladores gratuitos: sua posição na renda do Brasil, juros compostos, renda fixa, reserva de emergência, aposentadoria e mais.',
  corpo: `<section class="abertura"><h1>Simuladores para decidir melhor com o seu dinheiro</h1><p>Gratuitos, com dados do IBGE e taxas do Banco Central.</p></section>
<h2>Comece por aqui</h2>${cards(SIMULADORES.filter((s) => s.destaque), './')}
<h2>Outros simuladores</h2>${cards(SIMULADORES.filter((s) => !s.destaque), './')}`,
}));

for (const s of SIMULADORES) {
  grava(`${s.slug}/`, pagina({
    titulo: s.titulo, desc: s.resumo, caminho: `${s.slug}/`, raiz: '../', slug: s.slug,
    corpo: `<nav class="trilha"><a href="../">Simuladores</a> / ${s.titulo}</nav>
<h1>${s.titulo}</h1><p class="sub">${s.resumo}</p>
<div class="simulador">
<form id="form-sim" class="painel" novalidate>${campos(s)}
<p class="erro" role="alert" id="erro-sim"></p>
<button class="botao" type="submit">${s.botao ?? 'Calcular'}</button></form>
<section id="resultado" class="painel" aria-live="polite" tabindex="-1"><p class="vazio">Preencha os campos e toque em “${s.botao ?? 'Calcular'}”. O resultado aparece aqui.</p></section>
</div>
<section class="texto">${s.texto.map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join('')}</section>
<h2>Outros simuladores</h2>${cards(SIMULADORES.filter((o) => o !== s).slice(0, 4), '../')}`,
  }));
}
console.log(`${SIMULADORES.length + 1} páginas geradas`);
