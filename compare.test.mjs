import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from './compare.mjs';
import { estimate, models } from './fit.mjs';
import { contextsFor, ramChoices, reservesFor } from './scenario.mjs';

const q7 = (...args) => compare(...args).find(row => row.model.id === 'q7');

test('8 GiB example preserves the signed margin and suggests a smaller window', () => {
  assert.equal(q7(8, 8192, 2).headroom, 77);
  assert.equal(q7(8, 16384, 2).headroom, -499);
  assert.equal(q7(8, 16384, 2).comfortableContext, 1024);
  assert.equal(q7(8, 8192, 3).comfortableContext, null);
});

test('zero is valid headroom and exactly 512 MiB qualifies', () => {
  assert.equal(q7(8, 8192, 2 + 77 / 1024).headroom, 0);
  const reserve = 12 - (6067 + 512) / 1024;
  assert.equal(q7(12, 8192, reserve).comfortableContext, 8192);
  assert.equal(q7(12, 8192, reserve + 1 / 1024).comfortableContext, 4096);
});

test('all menu choices compare every preset by file size without reordering the menu', () => {
  const original = [...models];
  const ordered = [...models].sort((a, b) => a.bytes - b.bytes);
  const contexts = new Set(models.flatMap(contextsFor));
  for (const ram of ramChoices) for (const reserve of reservesFor(ram)) {
    for (const context of contexts) {
      const rows = compare(ram, context, reserve);
      assert.deepEqual(rows.map(row => row.model), ordered);
      for (const { model, headroom, comfortableContext } of rows) {
        const margin = n => estimate(model, ram, n, reserve).headroom;
        assert.equal(headroom, context > model.maxContext ? null : margin(context));
        const choices = contextsFor(model).filter(n => margin(n) >= 512);
        assert.equal(comfortableContext, choices.at(-1) ?? null);
      }
    }
  }
  assert.deepEqual(models, original);
});
