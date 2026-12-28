import test from 'node:test';
import assert from 'node:assert/strict';
import { SIMULADORES } from '../../assets/simuladores.js';
import { CORTES } from '../../assets/dados-salario.js';

for (const s of SIMULADORES) test(`${s.slug}: valores iniciais geram resultado válido`, () => {
  const v = Object.fromEntries(s.campos.map((f) => [f.id, f.id === 'uf' ? 'São Paulo' : f.value]));
  assert.equal(s.validar?.(v) ?? null, null);
  const { chart, ...r } = s.calcular(v);
  assert.doesNotMatch(JSON.stringify(r), /NaN|Infinity|undefined|∞/);
  assert.ok(r.titulo);
});
test('IBGE: Brasil + 27 UFs, cortes crescentes', () => {
  assert.equal(Object.keys(CORTES).length, 28);
  for (const k of Object.values(CORTES)) for (let i = 1; i < k.length; i++) assert.ok(k[i][1] > k[i - 1][1]);
});
