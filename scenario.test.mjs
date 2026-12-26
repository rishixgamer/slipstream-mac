import test from 'node:test';
import assert from 'node:assert/strict';
import { models } from './fit.mjs';
import { fragment, parseFragment, contextsFor, reservesFor, ramChoices } from './scenario.mjs';

test('every available preset link restores the same settings', () => {
  for (const model of models) for (const ram of ramChoices)
    for (const context of contextsFor(model)) for (const reserve of reservesFor(ram)) {
      const hash = fragment(model, ram, context, reserve);
      assert.ok(hash);
      assert.deepEqual(parseFragment(hash), {model, ram, context, reserve});
    }
});
test('custom models and unrecognized choices never create a preset link', () => {
  assert.equal(fragment({...models[0], name:'local-private'}, 8, 8192, 2), '');
  assert.equal(fragment({...models[0], id:'custom'}, 8, 8192, 2), '');
  for (const hash of ['', '#method', '#fit/custom/8/8192/2', '#fit/q7/8/8192/2/private',
    '#fit/q7/1/8192/2', '#fit/q15/16/65536/2', '#fit/q7/8/8192/0', '#fit/q7/8/NaN/2']) {
    assert.equal(parseFragment(hash), null);
  }
});
