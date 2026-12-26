import { models } from './fit.mjs';

export const ramChoices = [8, 12, 16, 18, 24, 32, 36, 48, 64, 96, 128, 192, 256, 512];

export function contextsFor(model) {
  const top = Math.min(model.maxContext, 131072);
  const options = [1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072].filter(n => n < top);
  if (!options.length && top > 128) options.push(128);
  return [...options, top];
}

export function reservesFor(ram) {
  const floor = Math.max(2, ram / 8);
  return [floor, ...[3, 4, 6, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128].filter(n => n > floor && n < ram)];
}

// A link only represents choices already in the public preset menus.
// Never turn custom GGUF metadata or a file name into a URL.
export function fragment(model, ram, context, reserve) {
  if (!models.includes(model) || !ramChoices.includes(ram) ||
      !contextsFor(model).includes(context) || !reservesFor(ram).includes(reserve)) return '';
  return '#fit/' + [model.id, ram, context, reserve].join('/');
}

export function parseFragment(hash) {
  if (!hash.startsWith('#fit/') || hash.length > 60) return null;
  const [, id, size, tokens, floor] = hash.split('/');
  const model = models.find(m => m.id === id);
  const ram = Number(size), context = Number(tokens), reserve = Number(floor);
  if (hash !== fragment(model, ram, context, reserve)) return null;
  return { model, ram, context, reserve };
}
