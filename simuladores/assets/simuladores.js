// Definição de cada simulador: textos, campos e como o resultado é montado.
// Usado pelo build.mjs (gera o HTML) e pelo app.js (calcula no navegador).
import * as c from './calc.js';
import { CORTES, MEDIA, MEDICOS, REFERENCIAS, ANO } from './dados-salario.js';

export const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', ...(Math.abs(v) >= 1000 || Number.isInteger(v) ? { maximumFractionDigits: 0 } : {}) });
export const pct = (v, d = 2) => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: d }) + '%';
export const tempo = (m) => {
  const a = Math.floor(m / 12), r = m % 12, p = [];
  if (a) p.push(a + (a === 1 ? ' ano' : ' anos'));
  if (r || !a) p.push(r + (r === 1 ? ' mês' : ' meses'));
  return p.join(' e ');
};

// Atualizadas ao abrir a página pela API do Banco Central; estes valores são a reserva.
export const TAXAS = { selic: 13.75, cdi: 13.65, ipca: 4.82, tr: 0.1688 };

const money = (id, label, value, extra = {}) => ({ id, label, type: 'money', value, min: 0, max: 1e9, ...extra });
const perc = (id, label, value, extra = {}) => ({ id, label, type: 'pct', value, min: 0, max: 100, ...extra });
const int = (id, label, value, extra = {}) => ({ id, label, type: 'int', value, min: 1, max: 600, ...extra });
const sel = (id, label, options, value, extra = {}) => ({ id, label, type: 'select', options, value: value ?? options[0][0], ...extra });

const TAXA = [perc('taxa', 'Taxa de juros (%)', 10), sel('taxaUn', 'A taxa é', [['ano', 'ao ano'], ['mes', 'ao mês']])];
const PRAZO = [int('prazo', 'Período', 10, { max: 1200 }), sel('prazoUn', 'Período em', [['anos', 'anos'], ['meses', 'meses']])];
const meses = (v) => (v.prazoUn === 'meses' ? v.prazo : v.prazo * 12);
const prazoOk = (v) => (meses(v) > 1200 ? 'Use um período de até 100 anos.' : null);
const taxaMes = (v) => (v.taxaUn === 'mes' ? v.taxa / 100 : c.mensalDeAnual(v.taxa / 100));

const evolucao = (serie, nomes = ['Total acumulado', 'Valor investido'], chaves = ['total', 'investido']) => ({
  chart: { serie, nomes, chaves },
  table: {
    head: ['Período', ...nomes],
    rows: serie.filter((p) => (serie.length > 25 ? p.mes % 12 === 0 || p.mes === serie.length - 1 : true))
      .map((p) => [p.mes ? tempo(p.mes) : 'Início', ...chaves.map((k) => brl(p[k]))]),
  },
});

const TIPOS = [['cdb', 'CDB, RDB ou LC'], ['lci', 'LCI ou LCA'], ['tesouro', 'Tesouro Direto'], ['cri', 'CRI, CRA ou debênture incentivada']];
const MODOS = [['cdi', '% do CDI'], ['pre', 'Prefixado (% ao ano)'], ['ipca', 'IPCA + (% ao ano)']];
const opcaoRF = (s, nome, tipo, taxa) => [
  sel('tipo' + s, 'Investimento', TIPOS, tipo, { grupo: nome }),
  sel('modo' + s, 'Tipo de rendimento', MODOS, 'cdi', { grupo: nome }),
  perc('taxa' + s, 'Rentabilidade (%)', taxa, { grupo: nome, max: 300, hint: 'Ex.: 110 para 110% do CDI, ou 6 para IPCA + 6%' }),
];

export const SIMULADORES = [
  {
    slug: 'realidade-brasileira', icon: 'people', destaque: true, titulo: 'Seu salário na realidade brasileira', botao: 'Descobrir minha posição',
    resumo: 'Descubra em que posição o seu salário está no Brasil e no seu estado.',
    campos: [
      money('salario', 'Qual é o seu salário mensal?', 3500, { min: 1, hint: 'Valor bruto, antes dos descontos. Se tem mais de um trabalho, some todos' }),
      sel('uf', 'Em qual estado você vive?', [['', 'Selecione o estado'], ...Object.keys(CORTES).filter((u) => u !== 'Brasil').sort((a, b) => a.localeCompare(b, 'pt')).map((u) => [u, u])]),
    ],
    validar: (v) => (v.uf ? null : 'Selecione o seu estado.'),
    calcular(v) {
      const posicao = (lugar) => {
        const p = c.posicaoRenda(v.salario, CORTES[lugar]);
        return p.limite === 'abaixo' ? 'menos de 5%' : p.limite === 'acima' ? 'mais de 99%' : `cerca de ${Math.round(p.percentil)}%`;
      };
      const ranking = Object.entries(MEDIA).filter(([u]) => u !== 'Brasil').sort((a, b) => b[1] - a[1]);
      const lugar = ranking.findIndex(([u]) => u === v.uf) + 1;
      const aporte = v.salario * 0.25;
      return {
        titulo: `Você ganha mais que ${posicao('Brasil')} dos trabalhadores brasileiros`,
        cards: [
          [`No seu estado (${v.uf}), mais que`, posicao(v.uf)],
          [`Salário médio no seu estado`, brl(MEDIA[v.uf])],
          ['Metade dos trabalhadores do Brasil ganha até', brl(CORTES.Brasil.find(([p]) => p === 50)[1])],
        ],
        secoes: [
          { titulo: 'Seu salário comparado a outras profissões', tabela: { head: ['Profissão', 'Ganho mensal', 'Seu salário equivale a'], rows: [[`Médico no seu estado (renda média declarada)`, MEDICOS[v.uf]], ...REFERENCIAS].map(([n, val]) => [n, brl(val), pct(v.salario / val, v.salario / val < 0.1 ? 1 : 0)]) } },
          { titulo: `Se você investir 25% do salário (${brl(aporte)} por mês)`, tabela: { head: ['Prazo', 'Total investido', 'Você teria'], rows: [10, 25, 30].map((anos) => { const r = c.jurosCompostos({ inicial: 0, mensal: aporte, taxaMes: c.mensalDeAnual(0.08), meses: anos * 12 }); return [`${anos} anos`, brl(r.investido), brl(r.total)]; }) } },
          { titulo: `${v.uf} tem o ${lugar}º maior salário médio do país`, barras: ranking.map(([n, val]) => [n, val, n === v.uf]) },
        ],
        nota: `Posição e médias: IBGE, PNAD Contínua ${ANO}, rendimento bruto habitual de todos os trabalhos (tabelas 7536 e 7535). O IBGE publica 12 pontos de corte; entre eles, a posição é estimada. Médicos: Demografia Médica 2025, renda declarada no imposto de renda de 2022, que inclui outras rendas. Pisos e subsídios: valores brutos vigentes em 2026. Investimento: 8% ao ano, sem imposto nem inflação.`,
      };
    },
    texto: [
      ['Como a posição é calculada', 'Comparamos o seu salário com o de todas as pessoas que trabalham no Brasil, com ou sem carteira assinada, segundo a pesquisa do IBGE. Cada estado tem a sua própria distribuição.'],
      ['Por que o resultado costuma surpreender', 'A gente se compara com quem está por perto: vizinhos, colegas, redes sociais. Os dados mostram o país inteiro, e por isso muita gente descobre que está mais acima na lista do que imaginava.'],
      ['Ganhar mais não é o mesmo que ter mais', 'A posição diz quanto entra, não quanto sobra. Quem investe uma parte fixa da renda todos os meses constrói patrimônio em qualquer faixa de salário.'],
    ],
  },
  {
    slug: 'juros-compostos', icon: 'growth', destaque: true, titulo: 'Juros Compostos', resumo: 'Veja quanto seu dinheiro pode crescer com aportes todos os meses.',
    campos: [money('inicial', 'Valor inicial', 1000), money('mensal', 'Aporte mensal', 300), ...TAXA, ...PRAZO],
    validar: prazoOk,
    calcular(v) {
      const r = c.jurosCompostos({ inicial: v.inicial, mensal: v.mensal, taxaMes: taxaMes(v), meses: meses(v) });
      return { titulo: `Em ${tempo(meses(v))}, você teria ${brl(r.total)}`, cards: [['Total investido', brl(r.investido)], ['Ganho com juros', brl(r.juros)], ['Seu dinheiro multiplicou por', r.investido ? (r.total / r.investido).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'x' : '-']], ...evolucao(r.serie), nota: 'Rendimento bruto, com taxa constante. Não desconta imposto de renda nem inflação.' };
    },
    texto: [['O que são juros compostos', 'É quando o rendimento de um mês passa a render também no mês seguinte. No começo a diferença parece pequena; com o tempo, os juros podem superar tudo o que você depositou.'], ['A fórmula', 'Para um valor único: M = C × (1 + i)ⁿ, em que C é o valor inicial, i a taxa e n o número de períodos. Aqui somamos também cada aporte, feito no fim do mês.']],
  },
  {
    slug: 'renda-fixa', icon: 'compare', destaque: true, titulo: 'Comparador de Renda Fixa', botao: 'Comparar', resumo: 'CDB ou LCI? Compare dois investimentos já com o imposto de renda.',
    campos: [money('valor', 'Valor investido', 10000, { min: 1 }), int('prazo', 'Prazo (meses)', 24), perc('cdi', 'CDI (% ao ano)', TAXAS.cdi, { taxa: 'cdi' }), perc('ipca', 'IPCA (% ao ano)', TAXAS.ipca, { taxa: 'ipca' }), ...opcaoRF('A', 'Opção A', 'cdb', 110), ...opcaoRF('B', 'Opção B', 'lci', 92)],
    calcular(v) {
      const op = (s) => c.rendaFixa({ valor: v.valor, meses: v.prazo, modalidade: v['modo' + s], taxa: v['taxa' + s] / 100, isento: ['lci', 'cri'].includes(v['tipo' + s]), cdi: v.cdi / 100, ipca: v.ipca / 100 });
      const a = op('A'), b = op('B'), dif = Math.abs(a.liquido - b.liquido);
      const linha = (n, f) => [n, f(a), f(b)];
      return {
        titulo: dif < 0.01 ? 'As duas opções rendem o mesmo' : `A opção ${a.liquido > b.liquido ? 'A' : 'B'} rende ${brl(dif)} a mais`,
        cards: [['Opção A, valor líquido', brl(a.liquido)], ['Opção B, valor líquido', brl(b.liquido)], ['Diferença', brl(dif)]],
        table: { aberta: true, head: ['', 'Opção A', 'Opção B'], rows: [linha('Taxa bruta ao ano', (o) => pct(o.anual)), linha('Valor bruto', (o) => brl(o.bruto)), linha('Alíquota de IR', (o) => (o.aliquota ? pct(o.aliquota, 1) : 'Isento')), linha('Imposto', (o) => brl(o.imposto)), linha('Valor líquido', (o) => brl(o.liquido)), linha('Taxa líquida ao ano', (o) => pct(o.liquidoAnual))] },
        nota: 'Considera CDI e IPCA constantes no período. Não inclui IOF (resgates antes de 30 dias) nem taxa de custódia.',
      };
    },
    texto: [['Por que comparar o valor líquido', 'CDB e Tesouro Direto pagam imposto de renda; LCI e LCA são isentas para pessoa física. Por isso, uma LCI que rende menos no papel pode deixar mais dinheiro no seu bolso.'], ['Tabela do imposto de renda', 'Até 180 dias: 22,5%. De 181 a 360 dias: 20%. De 361 a 720 dias: 17,5%. Acima de 720 dias: 15%. O imposto incide só sobre o rendimento.']],
  },
  {
    slug: 'reserva-de-emergencia', icon: 'shield', destaque: true, titulo: 'Reserva de Emergência', resumo: 'Calcule o tamanho ideal da sua reserva e em quanto tempo você chega lá.',
    campos: [sel('emprego', 'Como você trabalha', [['6', 'Carteira assinada (CLT)'], ['6p', 'Servidor público'], ['12', 'Autônomo ou profissional liberal'], ['12e', 'Empresário ou PJ']]), money('custo', 'Custo fixo mensal', 3000, { min: 1, hint: 'Moradia, comida, contas, transporte, escola' }), money('renda', 'Renda mensal', 5000), perc('guarda', 'Quanto da renda você guarda (%)', 10), money('tem', 'Quanto já tem guardado', 0)],
    calcular(v) {
      const n = parseInt(v.emprego, 10), poupa = (v.renda * v.guarda) / 100;
      const r = c.reserva({ custoFixo: v.custo, mesesCobertura: n, poupaMes: poupa, jaTem: v.tem });
      return { titulo: r.falta === 0 ? `Sua reserva de ${brl(r.meta)} já está completa` : `Sua reserva ideal é de ${brl(r.meta)}`, cards: [['Cobre', `${n} meses de custos`], ['Ainda falta', brl(r.falta)], [`Guardando ${brl(poupa)} por mês`, r.meses === null ? 'Defina quanto guardar' : r.meses === 0 ? 'Você já chegou lá' : tempo(r.meses)]], nota: 'O prazo não considera o rendimento da reserva, então na prática você tende a chegar um pouco antes.' };
    },
    texto: [['Por que 6 ou 12 meses', 'Quem tem renda estável costuma precisar de cerca de 6 meses de custos guardados. Para quem tem renda variável, como autônomos e empresários, 12 meses dão mais segurança nos meses fracos.'], ['Onde deixar a reserva', 'O mais importante é poder sacar rápido e sem risco de perder valor. Tesouro Selic e CDBs de liquidez diária são opções comuns.']],
  },
  {
    slug: 'primeiro-milhao', icon: 'flag', titulo: 'Primeiro Milhão', resumo: 'Em quanto tempo, ou com quanto por mês, você chega a R$ 1 milhão.',
    campos: [sel('modo', 'O que você quer descobrir', [['prazo', 'Em quanto tempo chego lá'], ['aporte', 'Quanto investir por mês']]), money('inicial', 'Valor inicial', 5000), money('mensal', 'Investimento mensal', 1000, { se: ['modo', 'prazo'] }), int('anos', 'Em quantos anos', 20, { max: 80, se: ['modo', 'aporte'] }), ...TAXA],
    calcular(v) {
      const base = { inicial: v.inicial, taxaMes: taxaMes(v), meta: 1e6 };
      const n = v.modo === 'prazo' ? c.mesesAteMeta({ ...base, mensal: v.mensal }) : v.anos * 12;
      if (n === null) return { titulo: 'Com esses valores, o milhão não chega em 100 anos', cards: [], nota: 'Tente aumentar o investimento mensal.' };
      const mensal = v.modo === 'prazo' ? v.mensal : c.aporteParaMeta({ ...base, meses: n });
      const r = c.jurosCompostos({ ...base, mensal, meses: n });
      return { titulo: n === 0 ? 'Você já tem R$ 1 milhão' : v.modo === 'prazo' ? `Você chega a R$ 1 milhão em ${tempo(n)}` : `Você precisa investir ${brl(mensal)} por mês`, cards: [['Total investido', brl(r.investido)], ['Ganho com juros', brl(r.juros)], ['Valor final', brl(r.total)]], ...(n ? evolucao(r.serie) : {}), nota: 'Rendimento bruto, com taxa constante. Não desconta imposto de renda nem inflação: no futuro, R$ 1 milhão comprará menos do que hoje.' };
    },
    texto: [['O que mais pesa na conta', 'Tempo e constância. Começar antes com pouco costuma valer mais do que começar tarde com muito, porque os juros têm mais anos para trabalhar.']],
  },
  {
    slug: 'alugar-ou-financiar', icon: 'home', titulo: 'Alugar ou Financiar', botao: 'Comparar', resumo: 'Compare o patrimônio de quem compra com o de quem aluga e investe a diferença.',
    campos: [money('imovel', 'Valor do imóvel', 400000, { min: 1 }), money('aluguel', 'Aluguel mensal', 2000), money('entrada', 'Entrada', 80000), money('custos', 'Custos da compra', 16000, { hint: 'ITBI, cartório e avaliação' }), int('prazo', 'Prazo do financiamento (meses)', 360, { max: 480 }), perc('juros', 'Juros do financiamento (% ao ano)', 11.5), perc('valorizacao', 'Valorização do imóvel (% ao ano)', 5), perc('reajuste', 'Reajuste do aluguel (% ao ano)', 5), perc('rendimento', 'Rendimento dos investimentos (% ao ano)', 9)],
    validar: (v) => (v.entrada >= v.imovel ? 'A entrada precisa ser menor que o valor do imóvel.' : null),
    calcular(v) {
      const r = c.alugarFinanciar({ imovel: v.imovel, aluguel: v.aluguel, entrada: v.entrada, custos: v.custos, meses: v.prazo, taxaAnual: v.juros / 100, valorizacao: v.valorizacao / 100, reajuste: v.reajuste / 100, rendimento: v.rendimento / 100 });
      const dif = Math.abs(r.alugar - r.financiar);
      return { titulo: `${r.alugar > r.financiar ? 'Alugar e investir' : 'Financiar'} deixa ${brl(dif)} a mais no fim`, cards: [['Parcela do financiamento', brl(r.parcela)], ['Total pago ao financiar', brl(r.totalPago)], ['Total pago em aluguel', brl(r.totalAluguel)]], ...evolucao(r.serie, ['Patrimônio de quem financia', 'Patrimônio de quem aluga'], ['financiar', 'alugar']), nota: 'Parcela fixa (Tabela Price), sem seguros nem taxas do banco. Quem paga menos no mês investe a diferença. Não considera imposto sobre os rendimentos, condomínio nem manutenção.' };
    },
    texto: [['Como a comparação é justa', 'Os dois cenários gastam o mesmo por mês. Quem aluga investe a entrada, os custos da compra e a diferença para a parcela. Quando o aluguel fica mais caro que a parcela, quem comprou passa a investir a diferença.'], ['Nem tudo cabe na conta', 'Estabilidade, liberdade para mudar e o desejo de ter a casa própria também contam. Alugar só vence se a diferença for realmente investida todo mês.']],
  },
  {
    slug: 'aposentadoria', icon: 'sun', titulo: 'Aposentadoria', resumo: 'Descubra quanto você terá ao se aposentar e quanto tempo o dinheiro dura.',
    campos: [money('renda', 'Quanto você ganha por mês', 5000), perc('guarda', 'Quanto da renda você investe (%)', 15), money('tem', 'Quanto já tem investido', 20000), int('idade', 'Sua idade', 35, { max: 100 }), int('aposentar', 'Idade para se aposentar', 65, { max: 100 }), perc('rendimento', 'Rendimento acima da inflação (% ao ano)', 4, { max: 30 }), money('meta', 'Patrimônio que você quer ter', 1000000), money('gasto', 'Gasto mensal na aposentadoria', 4000)],
    validar: (v) => (v.aposentar <= v.idade ? 'A idade de aposentadoria precisa ser maior que a sua idade.' : null),
    calcular(v) {
      const aporte = (v.renda * v.guarda) / 100;
      const r = c.aposentadoria({ patrimonio: v.tem, aporte, idade: v.idade, idadeAposentar: v.aposentar, rendimento: v.rendimento / 100, gasto: v.gasto, meta: v.meta });
      return { titulo: `Aos ${v.aposentar} anos, você teria ${brl(r.total)}`, cards: [['Gastando o planejado, dura', r.duracao === null ? 'Mais de 100 anos' : tempo(r.duracao)], ['Renda mensal sem mexer no patrimônio', brl(r.rendaPerpetua)], ['Para sua meta, invista por mês', brl(r.aporteNecessario)]], ...evolucao(r.serie), nota: `Hoje você investe ${brl(aporte)} por mês. Tudo em valores de hoje, porque o rendimento já é acima da inflação. Não inclui INSS nem impostos.` };
    },
    texto: [['Por que usar o rendimento acima da inflação', 'Porque o que importa é o que o dinheiro vai comprar. Se um investimento rende 10% e a inflação é de 5%, o ganho real fica perto de 4,8% ao ano.']],
  },
  {
    slug: 'poupanca-ou-selic', icon: 'coins', titulo: 'Poupança ou Selic', botao: 'Comparar', resumo: 'Veja quanto a poupança deixa na mesa em relação ao Tesouro Selic.',
    campos: [money('inicial', 'Valor inicial', 5000), money('mensal', 'Aporte mensal', 200), ...PRAZO.map((f) => (f.id === 'prazo' ? { ...f, value: 3 } : f)), perc('selic', 'Selic (% ao ano)', TAXAS.selic, { taxa: 'selic' }), perc('tr', 'TR (% ao mês)', TAXAS.tr, { taxa: 'tr' })],
    validar: prazoOk,
    calcular(v) {
      const n = meses(v), r = c.poupancaSelic({ inicial: v.inicial, mensal: v.mensal, meses: n, selic: v.selic / 100, trMes: v.tr / 100 });
      const dif = r.selicLiquido - r.poupanca.total;
      const serie = r.poupanca.serie.map((p, k) => ({ mes: p.mes, poupanca: p.total, selic: k === n ? r.selicLiquido : c.poupancaSelic({ inicial: v.inicial, mensal: v.mensal, meses: k, selic: v.selic / 100 }).selicLiquido }));
      return { titulo: `${dif >= 0 ? 'O Tesouro Selic' : 'A poupança'} rende ${brl(Math.abs(dif))} a mais`, cards: [['Tesouro Selic, já sem IR', brl(r.selicLiquido)], ['Poupança', brl(r.poupanca.total)], ['Total investido', brl(r.poupanca.investido)]], ...evolucao(serie, ['Tesouro Selic (líquido)', 'Poupança'], ['selic', 'poupanca']), nota: 'Selic e TR constantes no período. Não considera a taxa de custódia da B3 nem IOF.' };
    },
    texto: [['Como a poupança rende', 'Com a Selic acima de 8,5% ao ano, ela paga 0,5% ao mês mais a TR. Com a Selic em 8,5% ou menos, paga 70% da Selic mais a TR. É isenta de imposto de renda, mas só rende na data de aniversário do depósito.']],
  },
  {
    slug: 'juros-simples', icon: 'percent', titulo: 'Juros Simples', resumo: 'Calcule juros que incidem sempre sobre o valor original.',
    campos: [money('inicial', 'Valor inicial', 1000), perc('taxa', 'Taxa de juros (%)', 1), sel('taxaUn', 'A taxa é', [['mes', 'ao mês'], ['ano', 'ao ano']]), ...PRAZO.map((f) => (f.id === 'prazo' ? { ...f, value: 1 } : f))],
    validar: prazoOk,
    calcular(v) {
      // Em juros simples a conversão é linear.
      const r = c.jurosSimples({ inicial: v.inicial, taxaMes: v.taxaUn === 'mes' ? v.taxa / 100 : v.taxa / 1200, meses: meses(v) });
      return { titulo: `Em ${tempo(meses(v))}, o total é ${brl(r.total)}`, cards: [['Valor inicial', brl(v.inicial)], ['Total em juros', brl(r.juros)]], ...evolucao(r.serie, ['Total com juros', 'Valor inicial']) };
    },
    texto: [['A fórmula', 'J = C × i × t: valor inicial vezes taxa vezes tempo. Aparece em multas e em alguns acordos de curto prazo. Investimentos e a maioria das dívidas usam juros compostos.']],
  },
];
