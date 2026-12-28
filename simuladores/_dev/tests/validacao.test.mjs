import test from 'node:test';
import assert from 'node:assert/strict';
import { erroEmail, erroNome, erroWhats } from '../../assets/validacao.js';

test('e-mails válidos', () => ['ana@gmail.com', 'Ana.Silva+x@empresa.com.br', 'a@b-c.io'].forEach((e) => assert.equal(erroEmail(e), null, e)));
test('e-mails inválidos', () => ['', 'ana', 'ana@', '@x.com', 'ana@gmail', 'a b@x.com', 'a@@x.com', 'a..b@x.com', '.a@x.com', 'a@-x.com', 'a@x..com', 'a@x.c', 'a@x.com@y.com'].forEach((e) => assert.ok(erroEmail(e), e)));
test('sugere o provedor certo', () => assert.match(erroEmail('ana@gmial.com'), /ana@gmail\.com/));
test('WhatsApp: vazio e números reais passam', () => ['', '  ', '(51) 99812-3456', '5551998123456', '+55 51 99812-3456', '(55) 99812-3456', '(11) 3456-7890'].forEach((n) => assert.equal(erroWhats(n), null, n)));
test('WhatsApp: inválidos', () => ['519', '(20) 99812-3456', '(51) 99999-9999', '(51) 88123-4567', '(51) 1234-5678', '(00) 99812-3456'].forEach((n) => assert.ok(erroWhats(n), n)));
test('nome', () => { assert.equal(erroNome('Zé'), null); assert.ok(erroNome('1')); assert.ok(erroNome('12')); });
