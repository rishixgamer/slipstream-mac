import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, models, readGGUF } from './fit.mjs';

const [seven, small] = models;

test('the 7B preset at 16K crosses the budget between 8 and 16 GiB', () => {
  assert.deepEqual(estimate(seven, 8, 16384), {
    weights: 4467, cache: 896, scratch: 1280, reserve: 2048, total: 6643, headroom: -499,
  });
  assert.equal(estimate(seven, 16, 16384).headroom, 7693);
  assert.equal(estimate(seven, 8, 8192).headroom, 77);
});

test('the 1.5B preset matches the 48 GiB rehearsal with 8,176 MiB reserved', () => {
  assert.deepEqual(estimate(small, 48, 4096, 8176 / 1024), {
    weights: 1066, cache: 112, scratch: 1088, reserve: 8176, total: 2266, headroom: 38710,
  });
});

test('the additional GGUF presets match Slipstream at 16K on a 16 GiB Mac', () => {
  // Reference budgets from compat_v14.memory with each model's own header.
  for (const [id, bytes, limit, weights, cache, headroom] of [
    ['l3', 2019377696, 131072, 1926, 1792, 9338],
    ['l8', 4920739232, 131072, 4693, 2048, 6315],
    ['q14', 8988111072, 32768, 8572, 3072, 1412],
    ['q32', 19851336672, 32768, 18932, 4096, -9972],
  ]) {
    const model = models.find(m => m.id === id);
    assert.equal(model.bytes, bytes);
    assert.equal(model.maxContext, limit);
    assert.deepEqual(estimate(model, 16, 16384), {
      weights, cache, scratch: 1280, reserve: 2048, total: weights + cache + 1280, headroom,
    });
    assert.doesNotThrow(() => estimate(model, 16, limit));
    assert.throws(() => estimate(model, 16, limit + 1));
  }
});

test('round up incomplete cache pages, scratch blocks and reserve fractions', () => {
  assert.equal(estimate(seven, 32, 4097).cache, 238);
  assert.equal(estimate(seven, 32, 4097).scratch, 1089);
  assert.equal(estimate(seven, 32, 4097, 1).reserve, 4096);
  assert.equal(estimate(seven, 32, 4097, 4.001).reserve, 4098);
  assert.equal(estimate(seven, 8, 8192, (2048 + 77) / 1024).headroom, 0);
});

test('reject invalid machine, context and model values', () => {
  for (const ram of ['16', 0, Infinity, NaN, 8.5]) assert.throws(() => estimate(seven, ram, 4096));
  for (const r of [-1, 17, NaN, '1']) assert.throws(() => estimate(seven, 16, 4096, r));
  for (const ctx of [127, 128.5, 32769]) assert.throws(() => estimate(small, 8, ctx));
  for (const key of ['bytes', 'layers', 'kvHeads', 'headDim', 'maxContext']) {
    assert.throws(() => estimate({ ...seven, [key]: 0 }, 8, 4096));
  }
});

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}
const u64 = n => Buffer.concat([u32(n), u32(0)]);
const str = s => Buffer.concat([u64(Buffer.byteLength(s)), Buffer.from(s)]);
const numberField = (key, n) => [str(key), u32(4), u32(n)];

// A small GGUF directory and dummy f16 data. No model download needed.
function fixture({ arch = 'qwen2', kv = 2, extra = [], version = 3 } = {}) {
  const fields = [
    [str('general.architecture'), u32(8), str(arch)],
    [str('general.name'), u32(8), str('private file name')],
    [str('tokenizer.ggml.tokens'), u32(9), u32(8), u64(2), str('a'), str('b')],
    numberField(arch + '.context_length', 8192),
    numberField(arch + '.block_count', 1),
    numberField(arch + '.embedding_length', 64),
    numberField(arch + '.attention.head_count', 4),
    numberField(arch + '.attention.head_count_kv', kv),
    ...extra,
  ];
  const tensors = [
    ['token_embd.weight', 2], ['blk.0.attn_q.weight', 64],
    ['blk.0.attn_k.weight', 32], ['blk.0.attn_v.weight', 32],
  ];
  let offset = 0;
  const directory = tensors.flatMap(([name, rows]) => {
    const entry = [str(name), u32(2), u64(64), u64(rows), u32(1), u64(offset)];
    offset += 2 * 64 * rows;
    return entry;
  });
  const header = Buffer.concat([
    Buffer.from('GGUF'), u32(version), u64(tensors.length), u64(fields.length),
    ...fields.flat(), ...directory,
  ]);
  return new Blob([header, Buffer.alloc((32 - header.length % 32) % 32 + offset)]);
}

test('single-file Qwen2 and Llama v2/v3 return only the required model dimensions', async () => {
  for (const [arch, version, name] of [['qwen2', 3, 'Qwen2 GGUF'], ['llama', 2, 'Llama GGUF']]) {
    const blob = fixture({ arch, version, extra: [numberField('split.count', 0)] });
    const model = await readGGUF(blob);
    assert.deepEqual(model, {
      id: 'custom', name, bytes: blob.size, maxContext: 8192, layers: 1, kvHeads: 2, headDim: 16,
    });
    assert.equal(estimate(model, 8, 8192).cache, 1);
  }
});

test('declared byte lengths above 4 GiB stay intact and reads stop at 16 MiB', async () => {
  const size = 4683073536;
  const calls = [];
  const model = await readGGUF({
    size, slice(a, b) { calls.push([a, b]); return fixture(); },
  });
  assert.deepEqual(calls, [[0, 16 * 2 ** 20]]);
  assert.equal(model.bytes, size);
});

test('reject split files, unsupported layouts, inconsistent dimensions and duplicate keys', async () => {
  for (const options of [
    { version: 1 }, { arch: 'nemochonk' }, { kv: 0 }, { kv: 3 }, { kv: 4 },
    ...['split.count', 'split.no', 'split.tensors.count', 'qwen2.expert_count',
      'qwen2.block_count', 'qwen2.attention.value_length'].map(key => ({ extra: [numberField(key, 2)] })),
  ]) await assert.rejects(readGGUF(fixture(options)));
});

test('reject incomplete data, huge counts and unknown types without exposing file names', async () => {
  const blob = fixture();
  for (const n of [0, 24, 100, blob.size - 1]) await assert.rejects(readGGUF(blob.slice(0, n)));
  await assert.rejects(readGGUF(new Blob([Buffer.alloc(24)])));
  await assert.rejects(readGGUF(new Blob([blob.slice(0, 8), Buffer.alloc(8, 255), blob.slice(16)])));
  await assert.rejects(readGGUF(fixture({ extra: [[str('other'), u32(90)]] })));
  await assert.rejects(readGGUF({ size: 100, slice() { throw Error('private file name'); } }),
    error => !error.message.includes('private'));
});
