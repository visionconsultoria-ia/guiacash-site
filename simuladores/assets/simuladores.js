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
export const TAXAS = { selic: 13.75, cdi: 13.65, ipca: 4.82, tr: 0.1688, ipcaMedia: 4.72 };

// IBGE, Tábuas de Mortalidade 2025: aos 60 anos, a expectativa é viver mais 22,7 anos.
const IDADE_MEDIA = 83;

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
    slug: 'realidade-brasileira', icon: 'people', destaque: true, titulo: 'Sua renda na realidade brasileira', botao: 'Descobrir minha posição',
    resumo: 'Descubra em que posição a sua renda está no Brasil, no seu estado e na sua cidade.',
    campos: [
      money('renda', 'Qual é a sua renda mensal?', 3500, { min: 1, hint: 'Quanto você ganha trabalhando, antes dos descontos. Se tem mais de um trabalho, some todos' }),
      sel('uf', 'Em qual estado você vive?', [['', 'Selecione o estado'], ...Object.keys(CORTES).filter((u) => u !== 'Brasil').sort((a, b) => a.localeCompare(b, 'pt')).map((u) => [u, u])]),
      sel('cidade', 'Em qual cidade? (opcional)', [['', 'Selecione o estado primeiro']], '', { cidadesDe: 'uf' }),
    ],
    validar: (v) => (v.uf ? null : 'Selecione o seu estado.'),
    calcular(v) {
      // Fora dos cortes do IBGE (5% e 99%) não dá para afirmar um número exato.
      const rosca = (p, limite, quem) => {
        const n = Math.min(99, Math.max(1, Math.round(p)));
        const texto = limite === 'acima' ? `>${n}%` : limite === 'abaixo' ? `<${n}%` : `${n}%`;
        return { valor: n, texto, legenda: limite === 'abaixo' ? `Sua renda está entre as ${n}% menores ${quem}` : `Você ganha mais que ${n}% ${quem}` };
      };
      const br = c.posicaoRenda(v.renda, CORTES.Brasil), uf = c.posicaoRenda(v.renda, CORTES[v.uf]);
      const roscas = [rosca(br.percentil, br.limite, 'dos trabalhadores do Brasil'), rosca(uf.percentil, uf.limite, `dos trabalhadores do seu estado, ${v.uf}`)];
      if (v.curvas) roscas.push(rosca(c.posicaoCidade(uf.percentil, v.curvas.estado, v.curvas.cidade), uf.limite, `dos trabalhadores da sua cidade, ${v.cidade}`));
      const ranking = Object.entries(MEDIA).filter(([u]) => u !== 'Brasil').sort((a, b) => b[1] - a[1]);
      const lugar = ranking.findIndex(([u]) => u === v.uf) + 1;
      return {
        titulo: 'Veja onde a sua renda está',
        roscas,
        secoes: [
          { titulo: 'Quanto a sua renda pode virar se você investir', ajustavel: {
            controles: [
              { id: 'parte', label: 'Quanto da renda investir', min: 1, max: 100, passo: 1, valor: 25, formato: (n) => `${n}% (${brl((v.renda * n) / 100)} por mês)` },
              { id: 'rende', label: 'Rendimento ao ano', min: 1, max: 20, passo: 0.5, valor: 8, formato: (n) => pct(n / 100, 1) },
            ],
            calcular({ parte, rende }) {
              const { serie } = c.jurosCompostos({ inicial: 0, mensal: (v.renda * parte) / 100, taxaMes: c.mensalDeAnual(rende / 100), meses: 360 });
              return {
                chart: { serie, nomes: ['Você teria', 'Total investido'], chaves: ['total', 'investido'], area: true },
                quadros: [5, 10, 25, 30].map((anos) => [`${anos} anos`, [['Total investido', brl(serie[anos * 12].investido)], ['Você teria', brl(serie[anos * 12].total)]]]),
              };
            },
          } },
          { titulo: 'Sua renda comparada a outras profissões', tabela: { head: ['Profissão', 'Ganho mensal', 'Sua renda equivale a'], rows: [['Médico no seu estado (renda média declarada)', MEDICOS[v.uf]], ...REFERENCIAS].map(([n, val]) => [n, brl(val), pct(v.renda / val, v.renda / val < 0.1 ? 1 : 0)]) } },
          { titulo: `${v.uf} tem a ${lugar}ª maior renda média do país`, barras: ranking.map(([n, val]) => [n, val, n === v.uf]) },
        ],
        nota: `Posição e médias: IBGE, PNAD Contínua ${ANO}, rendimento bruto habitual de todos os trabalhos (tabelas 7536 e 7535). O IBGE publica 12 pontos de corte; entre eles, a posição é estimada. ${v.curvas ? 'Cidade: estimativa a partir do Censo 2022 (tabela 10292), ajustada pela pesquisa de 2025 do estado; em cidades pequenas a margem de erro é maior. ' : ''}Médicos: Demografia Médica 2025, renda declarada no imposto de renda de 2022, que inclui outras rendas. Pisos e subsídios: valores brutos vigentes em 2026. Investimento: não desconta imposto nem inflação.`,
      };
    },
    texto: [
      ['Como a posição é calculada', 'Comparamos a sua renda com a de todas as pessoas que trabalham no Brasil, com ou sem carteira assinada, segundo as pesquisas do IBGE. Cada estado e cada cidade têm a sua própria distribuição.'],
      ['Por que o resultado costuma surpreender', 'A gente se compara com quem está por perto: vizinhos, colegas, redes sociais. Os dados mostram o país inteiro, e por isso muita gente descobre que está mais acima na lista do que imaginava.'],
      ['Ganhar mais não é o mesmo que ter mais', 'A posição diz quanto entra, não quanto sobra. Quem investe uma parte fixa da renda todos os meses constrói patrimônio em qualquer faixa de renda.'],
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
    slug: 'aposentadoria', icon: 'sun', titulo: 'Aposentadoria', resumo: 'Descubra quanto você terá ao se aposentar, quanto poderá gastar e se vai deixar herança.', usaInflacao: true,
    campos: [
      int('idade', 'Quantos anos você tem?', 35, { min: 14, max: 79, grupo: 'Você hoje' }),
      money('renda', 'Quanto você ganha por mês?', 5000, { min: 1, grupo: 'Você hoje' }),
      perc('guarda', 'Quanto da sua renda você investe? (%)', 15, { grupo: 'Você hoje' }),
      money('tem', 'Quanto você já tem investido?', 20000, { grupo: 'Você hoje', hint: 'Se ainda não começou, deixe 0' }),
      perc('rendimento', 'Quanto seus investimentos rendem por ano? (%)', 10, { max: 40, grupo: 'Você hoje', hint: 'O número que aparece no banco ou na corretora. A inflação nós descontamos para você' }),
      int('aposentar', 'Com quantos anos quer se aposentar?', 65, { min: 15, max: 80, grupo: 'Sua aposentadoria' }),
      money('gasto', 'Quanto pretende gastar por mês?', 4000, { grupo: 'Sua aposentadoria', hint: 'Pense no custo de vida de hoje' }),
      money('meta', 'Com quanto patrimônio quer se aposentar?', 1000000, { grupo: 'Sua aposentadoria' }),
    ],
    validar: (v) => (v.aposentar <= v.idade ? 'A idade para se aposentar precisa ser maior que a sua idade.' : null),
    calcular(v) {
      const inflacao = TAXAS.ipcaMedia / 100, nominal = v.rendimento / 100, real = c.rendimentoReal(nominal, inflacao);
      const aporte = (v.renda * v.guarda) / 100;
      const r = c.aposentadoria({ patrimonio: v.tem, aporte, idade: v.idade, idadeAposentar: v.aposentar, rendimento: real, gasto: v.gasto, meta: v.meta, idadeFinal: IDADE_MEDIA });
      const acaba = r.duracao === null ? null : v.aposentar + Math.floor(r.duracao / 12);
      const semHeranca = r.heranca < 1;
      const parte = r.aporteNecessario / v.renda;
      return {
        titulo: `Aos ${v.aposentar} anos, você teria ${brl(r.total)}`,
        aviso: {
          bom: !semHeranca,
          texto: semHeranca
            ? acaba === null ? 'Com esses valores, não haverá patrimônio na aposentadoria. Tente investir uma parte da sua renda.' : `Gastando ${brl(v.gasto)} por mês, o dinheiro acaba quando você tiver cerca de ${acaba} anos.`
            : `Você pode gastar ${brl(v.gasto)} por mês e ainda deixar ${brl(r.heranca)} de herança.`,
        },
        cards: [
          ['Você se aposenta com', brl(r.total), `Investindo ${brl(aporte)} por mês durante ${tempo(r.meses)}`],
          ['Deixará de herança', semHeranca ? brl(0) : brl(r.heranca), `Considerando que você viva até os ${IDADE_MEDIA} anos`],
          ['Pode gastar por mês', brl(Math.max(0, r.rendaPerpetua)), 'Para o seu dinheiro nunca acabar'],
          r.falta > 0 ? ['Falta para a sua meta', brl(r.falta), `Para chegar lá, invista ${brl(r.aporteNecessario)} por mês (${pct(parte, 0)} da sua renda)`] : ['Sua meta', 'Alcançada', `Você passa de ${brl(v.meta)}`],
        ],
        secoes: [{ titulo: 'Quanto você ganha de verdade', tabela: { head: ['', 'Ao ano'], rows: [['Seu investimento rende', pct(nominal)], ['A inflação leva (média dos últimos 3 anos)', pct(inflacao)], ['Seu ganho acima da inflação', pct(real)]] },
          texto: real > 0
            ? `Se você investir R$ 100 hoje, daqui a um ano terá ${brl(100 * (1 + nominal))}. Só que o que custava R$ 100 passará a custar ${brl(100 * (1 + inflacao))}. O que sobra dessa diferença é o seu ganho de verdade, e é com ele que fizemos esta simulação.`
            : 'Seu investimento rende menos que a inflação. O valor na conta aumenta, mas ele compra cada vez menos. Vale procurar opções que rendam mais.' }],
        ...evolucao(r.serie),
        nota: `Todos os valores estão em dinheiro de hoje, já sem a inflação. Inflação: média anual do IPCA nos últimos 36 meses (Banco Central). Idade: quem chega aos 60 anos no Brasil vive, em média, até perto dos ${IDADE_MEDIA} (IBGE, 2025). Não inclui INSS nem impostos.`,
      };
    },
    texto: [
      ['O que é o rendimento acima da inflação', 'A inflação é o aumento dos preços. Ela faz o mesmo dinheiro comprar menos a cada ano. Por isso, um investimento que rende 10% com inflação de 5% não deixa você 10% mais rico: o ganho real fica perto de 4,8%.'],
      ['Por que isso muda tanto a aposentadoria', 'Em 30 anos, os preços podem triplicar ou quadruplicar. Uma conta que ignora a inflação mostra um valor enorme, que vai comprar bem menos do que parece. Aqui o resultado já vem em dinheiro de hoje.'],
    ],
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
