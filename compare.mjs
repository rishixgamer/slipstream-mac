import { estimate, models } from './fit.mjs';
import { contextsFor } from './scenario.mjs';

export function compare(ram, context, reserve) {
  return [...models].sort((a, b) => a.bytes - b.bytes).map(model => {
    const remaining = tokens => estimate(model, ram, tokens, reserve).headroom;
    const headroom = context > model.maxContext ? null : remaining(context);
    const comfortableContext = contextsFor(model).reverse().find(n => remaining(n) >= 512) ?? null;
    return { model, headroom, comfortableContext };
  });
}
