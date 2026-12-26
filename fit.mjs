// Single-file Instruct Q4_K_M presets from the Slipstream v0.27 report
// (first two) and bartowski's GGUF headers (remaining four). See README.
export const models = [
  { id: 'q7', name: 'Qwen2.5 Coder 7B', bytes: 4683073536, maxContext: 131072, layers: 28, kvHeads: 4, headDim: 128 },
  { id: 'q15', name: 'Qwen2.5 Coder 1.5B', bytes: 1117320768, maxContext: 32768, layers: 28, kvHeads: 2, headDim: 128 },
  { id: 'l3', name: 'Llama 3.2 3B', bytes: 2019377696, maxContext: 131072, layers: 28, kvHeads: 8, headDim: 128 },
  { id: 'l8', name: 'Llama 3.1 8B', bytes: 4920739232, maxContext: 131072, layers: 32, kvHeads: 8, headDim: 128 },
  { id: 'q14', name: 'Qwen2.5 Coder 14B', bytes: 8988111072, maxContext: 32768, layers: 48, kvHeads: 8, headDim: 128 },
  { id: 'q32', name: 'Qwen2.5 Coder 32B', bytes: 19851336672, maxContext: 32768, layers: 64, kvHeads: 8, headDim: 128 },
];

const MiB = 2 ** 20;
const invalid = 'This file has incomplete or unsupported GGUF metadata.';
const denseOnly = 'Choose a single, dense Qwen2 or Llama GGUF with standard attention.';
const align = (n, block) => Math.ceil(n / block) * block;

function check(condition, message = invalid) {
  if (!condition) throw new RangeError(message);
}

function integer(n, low, high, message) {
  check(Number.isSafeInteger(n) && n >= low && n <= high, message);
  return n;
}

function validate(model) {
  check(model && typeof model === 'object');
  integer(model.bytes, 1, 2 ** 40);
  integer(model.maxContext, 128, 2 ** 20);
  integer(model.layers, 1, 512);
  integer(model.kvHeads, 1, 512);
  integer(model.headDim, 1, 1024);
}

// Matches Slipstream's compat_v14.memory dense fp16 estimate. The browser
// can't measure memory pressure. The user's reserve includes the OS floor.
export function estimate(model, ramGiB, context, reserveGiB = 0) {
  validate(model);
  integer(ramGiB, 1, 4096, 'Enter a whole number of GiB for memory.');
  integer(context, 128, Math.min(131072, model.maxContext), 'Choose a context within the model’s limit.');
  check(Number.isFinite(reserveGiB) && reserveGiB >= 0 && reserveGiB <= ramGiB,
    'Choose a reserve between zero and the size of your Mac’s memory.');

  const ram = ramGiB * 1024;
  const reserve = Math.max(2048, ram / 8, Math.ceil(reserveGiB * 1024));
  const weights = Math.ceil(model.bytes / MiB);
  const bytesPerToken = 2 * model.layers * model.kvHeads * (2 * model.headDim);
  const cache = Math.ceil(align(context, 256) * bytesPerToken / MiB);
  const scratch = 1024 + Math.ceil(context / 64);
  const total = weights + cache + scratch;
  return { weights, cache, scratch, reserve, total, headroom: ram - reserve - total };
}

// Fixed limit on the file prefix, metadata entries and string-array work.
// Only decode field keys, tensor names and a few short categorical values.
const prefixLimit = 16 * MiB;
const widths = [1, 1, 2, 2, 4, 4, 4, 1, 0, 0, 8, 8, 8];

function parseHeader(buffer, bytes) {
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pos = 0;
  function take(length) {
    check(length <= view.byteLength - pos, 'This GGUF is truncated or its header exceeds 16 MiB.');
    pos += length;
    return pos - length;
  }
  const u32 = () => view.getUint32(take(4), true);
  const u64 = () => integer(Number(view.getBigUint64(take(8), true)), 0, Number.MAX_SAFE_INTEGER);
  function shortText() {
    const length = integer(u64(), 1, 256);
    const value = decoder.decode(new Uint8Array(buffer, take(length), length));
    check(!value.includes('\0'));
    return value;
  }

  check(u32() === 0x46554747 && [2, 3].includes(u32()), 'Choose a little-endian GGUF v2 or v3 file.');
  const tensors = integer(u64(), 1, 65536);
  const count = integer(u64(), 1, 16384);
  const fields = new Map();
  let stringBudget = 1000000;
  for (let i = 0; i < count; i++) {
    const key = shortText();
    check(!fields.has(key));
    const type = u32();
    let value = null;
    if (key === 'general.architecture' || key === 'general.type') {
      check(type === 8);
      value = shortText();
    } else if (type === 8) {
      take(u64());
    } else if (type === 9) {
      const scalar = u32();
      const n = integer(u64(), 0, prefixLimit);
      if (scalar === 8) {
        stringBudget -= n;
        check(stringBudget >= 0);
        for (let j = 0; j < n; j++) take(u64());
      } else {
        check(widths[scalar]);
        take(widths[scalar] * n);
      }
    } else if (type === 0) value = view.getUint8(take(1));
    else if (type === 2) value = view.getUint16(take(2), true);
    else if (type === 4) value = u32();
    else if (type === 5) value = view.getInt32(take(4), true);
    else if (type === 10) value = u64();
    else {
      check(widths[type]);
      take(widths[type]);
    }
    fields.set(key, value);
  }

  const get = (k, fallback) => fields.has(k) ? fields.get(k) : fallback;
  const arch = get('general.architecture');
  check(['qwen2', 'llama'].includes(arch) && get('general.type', 'model') === 'model', denseOnly);
  // Some unsharded Qwen exports include zero-valued split fields.
  check([0, 1].includes(get('split.count', 1)) && get('split.no', 0) === 0 &&
    get('split.tensors.count', tensors) === tensors, 'Split GGUF files need all their parts. Choose a single-file model.');
  const dim = (key, fallback) => get(arch + '.' + key, fallback);
  check(dim('expert_count', 0) === 0 && dim('expert_used_count', 0) === 0 &&
    dim('nextn_predict_layers', 0) === 0 && dim('attention.sliding_window', 0) === 0, denseOnly);
  const width = integer(dim('embedding_length'), 1, 65536);
  const heads = integer(dim('attention.head_count'), 1, 512);
  const kvHeads = integer(dim('attention.head_count_kv'), 1, heads);
  const headDim = width / heads;
  check(heads % kvHeads === 0 && Number.isInteger(headDim) &&
    dim('attention.key_length', headDim) === headDim && dim('attention.value_length', headDim) === headDim, denseOnly);
  const model = {
    id: 'custom', name: arch === 'qwen2' ? 'Qwen2 GGUF' : 'Llama GGUF',
    bytes, maxContext: dim('context_length'), layers: dim('block_count'), kvHeads, headDim,
  };
  validate(model);

  // Verify offsets and declared tensor lengths without loading any weights.
  const alignment = integer(get('general.alignment', 32), 1, 65536);
  check((alignment & (alignment - 1)) === 0);
  const shapes = new Map();
  let end = 0;
  for (let i = 0; i < tensors; i++) {
    const name = shortText();
    check(!shapes.has(name) && !name.includes('_exps.'), denseOnly);
    const rank = integer(u32(), 1, 4);
    const shape = Array.from({ length: rank }, () => integer(u64(), 1, 2 ** 24));
    const format = formats.get(u32());
    check(format, 'This GGUF uses a weight format the calculator can’t read yet.');
    const [block, size] = format;
    check(shape[0] % block === 0 && u64() === align(end, alignment));
    const elements = shape.reduce((n, d) => n * d, 1);
    end = align(end, alignment) + elements / block * size;
    check(end <= bytes, 'This GGUF appears to be missing weights.');
    shapes.set(name, shape);
  }
  check(align(pos, alignment) + end <= bytes, 'This GGUF appears to be missing weights.');
  check(shapes.get('token_embd.weight')?.[0] === width);
  for (let i = 0; i < model.layers; i++) {
    for (const key of ['q', 'k', 'v']) {
      const shape = shapes.get('blk.' + i + '.attn_' + key + '.weight');
      check(shape?.length === 2 && shape[0] === width &&
        shape[1] === (key === 'q' ? width : kvHeads * headDim), denseOnly);
    }
  }
  return model;
}

// GGML type number -> elements per block and bytes per block.
const formats = new Map([
  [0, [1, 4]], [1, [1, 2]], [2, [32, 18]], [3, [32, 20]], [6, [32, 22]],
  [7, [32, 24]], [8, [32, 34]], [9, [32, 36]], [10, [256, 84]], [11, [256, 110]],
  [12, [256, 144]], [13, [256, 176]], [14, [256, 210]], [15, [256, 292]], [30, [1, 2]],
]);

export async function readGGUF(file) {
  check(file && typeof file.slice === 'function', 'Choose a local GGUF file.');
  const bytes = integer(file.size, 24, 2 ** 40, 'Choose a complete GGUF file up to 1 TiB.');
  let buffer;
  try {
    buffer = await file.slice(0, Math.min(bytes, prefixLimit)).arrayBuffer();
  } catch {
    throw new Error('The browser couldn’t read this file. Try choosing it again.');
  }
  try {
    return parseHeader(buffer, bytes);
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error(invalid);
  }
}
