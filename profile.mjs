import { estimate } from './fit.mjs';
import { contextsFor } from './scenario.mjs';

export function profile(model, memory, reserve) {
  const columns = contextsFor(model).map(tokens => {
    const { weights, cache, scratch, reserve: os, headroom } = estimate(model, memory, tokens, reserve);
    return { tokens, segments: { weights, cache, scratch, os }, headroom };
  });
  const capacity = memory * 1024;
  const peak = capacity - Math.min(0, ...columns.map(c => c.headroom));
  const ceiling = 1024 * Math.ceil(peak / 1024 * 1.1);
  return { columns, capacity, ceiling };
}
