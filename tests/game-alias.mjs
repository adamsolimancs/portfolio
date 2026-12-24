// Lets Node resolve the "@/..." imports that Next.js resolves through tsconfig paths.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';

const source = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith('@/')) return nextResolve(specifier, context);
    const file = new URL(`${specifier.slice(2)}.ts`, source);
    return nextResolve(existsSync(file) ? file.href : specifier, context);
  },
});
