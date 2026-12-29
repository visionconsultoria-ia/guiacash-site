import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../../assets/calc.js';
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

test('juros compostos bate com a fórmula fechada', () => {
  const r = c.jurosCompostos({ inicial: 1000, mensal: 100, taxaMes: 0.01, meses: 12 });
  perto(r.total, 1000 * 1.01 ** 12 + 100 * ((1.01 ** 12 - 1) / 0.01));
  assert.equal(r.investido, 2200);
});
test('juros simples', () => perto(c.jurosSimples({ inicial: 1000, taxaMes: 0.01, meses: 12 }).total, 1120));
test('faixas de IR', () => assert.deepEqual([5, 6, 11, 12, 23, 24].map(c.aliquotaIR), [0.225, 0.2, 0.2, 0.175, 0.175, 0.15]));
test('renda fixa: isento não paga IR, tributado paga', () => {
  const b = { valor: 1000, meses: 12, modalidade: 'cdi', taxa: 1, cdi: 0.1, ipca: 0.04 };
  perto(c.rendaFixa({ ...b, isento: true }).liquido, 1100);
  perto(c.rendaFixa({ ...b, isento: false }).liquido, 1082.5);
  perto(c.rendaFixa({ ...b, isento: true, modalidade: 'ipca', taxa: 0.05 }).liquido, 1092);
});
test('meta: aporte calculado atinge a meta no prazo', () => {
  const p = { inicial: 10000, taxaMes: 0.008, meta: 1e6 };
  const mensal = c.aporteParaMeta({ ...p, meses: 240 });
  perto(c.jurosCompostos({ ...p, mensal, meses: 240 }).total, 1e6, 0.1);
  assert.equal(c.mesesAteMeta({ ...p, mensal: mensal + 0.01 }), 240);
  assert.equal(c.mesesAteMeta({ inicial: 0, mensal: 0, taxaMes: 0.01, meta: 1 }), null);
});
test('Price', () => perto(c.parcelaPrice(100000, 0.01, 120), 1434.71));
test('alugar x financiar: quita a dívida e, sem taxas, empata no que foi gasto', () => {
  const r = c.alugarFinanciar({ imovel: 120000, aluguel: 0, valorizacao: 0, reajuste: 0, entrada: 0, custos: 0, meses: 120, taxaAnual: 0, rendimento: 0 });
  perto(r.parcela, 1000); perto(r.financiar, 120000); perto(r.alugar, 120000);
  const q = c.alugarFinanciar({ imovel: 4e5, aluguel: 5000, valorizacao: 0, reajuste: 0, entrada: 8e4, custos: 0, meses: 360, taxaAnual: 0.08, rendimento: 0 });
  perto(q.financiar, 4e5 + (5000 - q.parcela) * 360, 1);
});
test('reserva', () => {
  assert.deepEqual(c.reserva({ custoFixo: 3000, mesesCobertura: 6, poupaMes: 500 }), { meta: 18000, falta: 18000, meses: 36 });
  assert.equal(c.reserva({ custoFixo: 3000, mesesCobertura: 6, poupaMes: 0 }).meses, null);
});
test('aposentadoria: gasto abaixo do rendimento não acaba; acima, acaba', () => {
  const b = { patrimonio: 1e6, aporte: 0, idade: 60, idadeAposentar: 60, rendimento: 0, meta: 1e6 };
  assert.equal(c.aposentadoria({ ...b, gasto: 10000 }).duracao, 100);
  assert.equal(c.aposentadoria({ ...b, rendimento: 0.05, gasto: 1000 }).duracao, null);
});
test('poupança: muda de regra em 8,5%', () => {
  perto(c.taxaPoupancaMes(0.15), 0.005, 1e-9);
  perto((1 + c.taxaPoupancaMes(0.08)) ** 12 - 1, 0.056, 1e-9);
});
test('Selic líquida desconta IR por aporte', () => {
  const r = c.poupancaSelic({ inicial: 1000, mensal: 0, meses: 12, selic: 0.12 });
  perto(r.selicLiquido, 1000 + 120 * 0.825);
});
test('posição na renda', () => {
  const k = [[5, 100], [10, 200], [99, 1000]];
  assert.equal(c.posicaoRenda(50, k).limite, 'abaixo');
  assert.equal(c.posicaoRenda(1000, k).limite, 'acima');
  assert.equal(c.posicaoRenda(150, k).percentil, 7.5);
  assert.equal(c.posicaoRenda(200, k).percentil, 10);
});
test('rendimento real', () => perto(c.rendimentoReal(0.1, 0.05), 0.047619, 1e-6));
test('cidade igual ao estado devolve a mesma posição', () => {
  const e = [2, 6, 22, 60, 80, 92, 97, 98, 99];
  for (const p of [1, 5, 50, 73.4, 99]) perto(c.posicaoCidade(p, e, e), p, 1e-9);
  assert.ok(c.posicaoCidade(70, e, [5, 15, 40, 75, 90, 96, 98, 99, 99.5]) > 70); // cidade mais pobre: posição sobe
});
test('herança: soma, sobra zero e gasto maior que o rendimento', () => {
  const b = { patrimonio: 120000, aporte: 0, idade: 60, idadeAposentar: 60, rendimento: 0, meta: 200000, idadeFinal: 70 };
  assert.equal(c.aposentadoria({ ...b, gasto: 500 }).heranca, 60000);
  assert.equal(c.aposentadoria({ ...b, gasto: 5000 }).heranca, 0);
  assert.equal(c.aposentadoria({ ...b, gasto: 500 }).falta, 80000);
});
