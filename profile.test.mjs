import test from 'node:test';
import assert from 'node:assert/strict';
import { models } from './fit.mjs';
import { profile } from './profile.mjs';

test('the context chart stacks the reserve once and crosses the 8 GiB limit at 16K', () => {
  const { columns, capacity, ceiling } = profile(models[0], 8, 2);
  assert.equal(capacity, 8192);
  assert.equal(columns[3].headroom, 77);
  assert.equal(columns[4].headroom, -499);
  for (const c of columns) {
    const total = Object.values(c.segments).reduce((a,b) => a + b, 0);
    assert.equal(capacity - total, c.headroom);
    assert.ok(total < ceiling);
  }
});
test('a short local context and a large reserve use the same scale as the capacity line', () => {
  const { columns, capacity, ceiling } = profile({...models[0],maxContext:128}, 36, 4.5);
  assert.equal(columns.length, 1);
  assert.equal(columns[0].segments.os, 4608);
  assert.ok(capacity < ceiling);
});
