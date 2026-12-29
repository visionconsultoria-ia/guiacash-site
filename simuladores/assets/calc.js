// Motor de cálculo dos simuladores. Funções puras, sem DOM: testadas em tests/calc.test.mjs.
// Taxas entram como fração (0.12 = 12%). Aportes são feitos no fim de cada mês.

export const mensalDeAnual = (a) => Math.pow(1 + a, 1 / 12) - 1;

export function jurosCompostos({ inicial, mensal = 0, taxaMes, meses }) {
  let total = inicial;
  let investido = inicial;
  const serie = [{ mes: 0, total, investido }];
  for (let mes = 1; mes <= meses; mes++) {
    total = total * (1 + taxaMes) + mensal;
    investido += mensal;
    serie.push({ mes, total, investido });
  }
  return { total, investido, juros: total - investido, serie };
}

export function jurosSimples({ inicial, taxaMes, meses }) {
  const serie = Array.from({ length: meses + 1 }, (_, mes) => ({
    mes, investido: inicial, total: inicial * (1 + taxaMes * mes),
  }));
  const total = serie[meses].total;
  return { total, investido: inicial, juros: total - inicial, serie };
}

// Tabela regressiva de IR da renda fixa.
export function aliquotaIR(meses) {
  const dias = Math.round((meses * 365) / 12);
  if (dias <= 180) return 0.225;
  if (dias <= 360) return 0.2;
  if (dias <= 720) return 0.175;
  return 0.15;
}

// modalidade: 'pre' (taxa a.a.), 'cdi' (taxa = fração do CDI, 1.1 = 110%), 'ipca' (IPCA + taxa a.a.)
export function rendaFixa({ valor, meses, modalidade, taxa, isento, cdi, ipca }) {
  const anual = modalidade === 'pre' ? taxa
    : modalidade === 'cdi' ? cdi * taxa
    : (1 + ipca) * (1 + taxa) - 1;
  const bruto = valor * Math.pow(1 + anual, meses / 12);
  const aliquota = isento ? 0 : aliquotaIR(meses);
  const imposto = Math.max(0, bruto - valor) * aliquota;
  const liquido = bruto - imposto;
  return { anual, bruto, aliquota, imposto, liquido, liquidoAnual: Math.pow(liquido / valor, 12 / meses) - 1 };
}

// null quando a meta não é alcançada em 100 anos.
export function mesesAteMeta({ inicial, mensal, taxaMes, meta, limite = 1200 }) {
  let total = inicial;
  for (let mes = 0; mes <= limite; mes++) {
    if (total >= meta) return mes;
    total = total * (1 + taxaMes) + mensal;
  }
  return null;
}

export function aporteParaMeta({ inicial, taxaMes, meta, meses }) {
  const falta = meta - inicial * Math.pow(1 + taxaMes, meses);
  if (falta <= 0) return 0;
  return taxaMes === 0 ? falta / meses : (falta * taxaMes) / (Math.pow(1 + taxaMes, meses) - 1);
}

export function parcelaPrice(valor, taxaMes, meses) {
  return taxaMes === 0 ? valor / meses : (valor * taxaMes) / (1 - Math.pow(1 + taxaMes, -meses));
}

// Os dois cenários gastam o mesmo por mês: quem paga menos investe a diferença.
export function alugarFinanciar({ imovel, aluguel, valorizacao, reajuste, entrada, custos, meses, taxaAnual, rendimento }) {
  const parcela = parcelaPrice(imovel - entrada, mensalDeAnual(taxaAnual), meses);
  const r = mensalDeAnual(rendimento);
  const v = mensalDeAnual(valorizacao);
  let investeAluga = entrada + custos;
  let investeCompra = 0;
  let aluguelAtual = aluguel;
  let totalAluguel = 0;
  // Saldo devedor abate o patrimônio de quem compra enquanto o financiamento não acaba.
  let saldo = imovel - entrada;
  const i = mensalDeAnual(taxaAnual);
  const serie = [{ mes: 0, alugar: investeAluga, financiar: imovel - saldo }];
  for (let mes = 1; mes <= meses; mes++) {
    if (mes > 1 && (mes - 1) % 12 === 0) aluguelAtual *= 1 + reajuste;
    totalAluguel += aluguelAtual;
    const dif = parcela - aluguelAtual;
    investeAluga = investeAluga * (1 + r) + Math.max(0, dif);
    investeCompra = investeCompra * (1 + r) + Math.max(0, -dif);
    saldo = Math.max(0, saldo * (1 + i) - parcela);
    serie.push({ mes, alugar: investeAluga, financiar: imovel * Math.pow(1 + v, mes) - saldo + investeCompra });
  }
  const fim = serie[meses];
  return { parcela, totalPago: entrada + custos + parcela * meses, totalAluguel, alugar: fim.alugar, financiar: fim.financiar, serie };
}

export function reserva({ custoFixo, mesesCobertura, poupaMes, jaTem = 0 }) {
  const meta = custoFixo * mesesCobertura;
  const falta = Math.max(0, meta - jaTem);
  return { meta, falta, meses: falta === 0 ? 0 : poupaMes > 0 ? Math.ceil(falta / poupaMes) : null };
}

// rendimento é real (acima da inflação), então tudo sai em valores de hoje.
export function aposentadoria({ patrimonio, aporte, idade, idadeAposentar, rendimento, gasto, meta, idadeFinal = idadeAposentar }) {
  const meses = Math.round((idadeAposentar - idade) * 12);
  const taxaMes = mensalDeAnual(rendimento);
  const acumulo = jurosCompostos({ inicial: patrimonio, mensal: aporte, taxaMes, meses });
  const rendaPerpetua = acumulo.total * taxaMes;
  let saldo = acumulo.total;
  let duracao = null; // null = o dinheiro não acaba
  if (gasto > rendaPerpetua) {
    duracao = 0;
    while ((saldo = saldo * (1 + taxaMes) - gasto) >= 0 && duracao < 1200) duracao++;
    if (duracao >= 1200) duracao = null;
  }
  // Herança: o que sobra ao gastar o planejado até a idade média de vida.
  let heranca = acumulo.total;
  for (let m = Math.max(0, Math.round((idadeFinal - idadeAposentar) * 12)); m > 0; m--) heranca = Math.max(0, heranca * (1 + taxaMes) - gasto);
  return { ...acumulo, meses, rendaPerpetua, duracao, heranca, falta: Math.max(0, meta - acumulo.total),
    aporteNecessario: aporteParaMeta({ inicial: patrimonio, taxaMes, meta, meses }) };
}

// Regra da poupança: Selic > 8,5% a.a. rende 0,5% a.m. + TR; senão, 70% da Selic + TR.
export function taxaPoupancaMes(selic, trMes = 0) {
  const base = selic > 0.085 ? 0.005 : mensalDeAnual(selic * 0.7);
  return (1 + base) * (1 + trMes) - 1;
}

export function poupancaSelic({ inicial, mensal, meses, selic, trMes = 0 }) {
  const poupanca = jurosCompostos({ inicial, mensal, taxaMes: taxaPoupancaMes(selic, trMes), meses });
  const s = mensalDeAnual(selic);
  const bruto = jurosCompostos({ inicial, mensal, taxaMes: s, meses });
  // O IR considera a idade de cada aporte.
  let imposto = inicial * (Math.pow(1 + s, meses) - 1) * aliquotaIR(meses);
  for (let mes = 1; mes < meses; mes++) {
    const idade = meses - mes;
    imposto += mensal * (Math.pow(1 + s, idade) - 1) * aliquotaIR(idade);
  }
  return { poupanca, selicBruto: bruto, imposto, selicLiquido: bruto.total - imposto };
}

// cortes = [[5, valor], [10, valor], ...] do IBGE. Interpola entre os cortes publicados;
// fora deles só dá para afirmar "abaixo de 5%" ou "acima de 99%".
export function posicaoRenda(renda, cortes) {
  const [p0, v0] = cortes[0];
  if (renda < v0) return { percentil: p0, limite: 'abaixo' };
  const [pn, vn] = cortes[cortes.length - 1];
  if (renda >= vn) return { percentil: pn, limite: 'acima' };
  const k = cortes.findIndex(([, v]) => renda < v);
  const [pa, va] = cortes[k - 1];
  const [pb, vb] = cortes[k];
  return { percentil: pa + ((renda - va) / (vb - va)) * (pb - pa), limite: null };
}

export const rendimentoReal = (nominal, inflacao) => (1 + nominal) / (1 + inflacao) - 1;

// O Censo 2022 dá, por cidade, a % acumulada de trabalhadores em 9 faixas de renda (em salários mínimos), mas é antigo.
// A curva do estado no mesmo Censo serve de régua: quem está em X% no estado (IBGE 2025) cai na mesma faixa na cidade.
export function posicaoCidade(percentilEstado, curvaEstado, curvaCidade) {
  const e = [0, ...curvaEstado, 100], m = [0, ...curvaCidade, 100];
  const k = Math.max(1, e.findIndex((v) => v >= percentilEstado));
  const parte = e[k] === e[k - 1] ? 0 : (percentilEstado - e[k - 1]) / (e[k] - e[k - 1]);
  return m[k - 1] + parte * (m[k] - m[k - 1]);
}
