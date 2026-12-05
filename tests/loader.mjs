import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return {
        shortCircuit: true,
        url: new URL('./stubs/react-native.mjs', import.meta.url).href,
      };
    }
    if (specifier === 'expo-sqlite') {
      return {
        shortCircuit: true,
        url: new URL('./stubs/expo-sqlite.mjs', import.meta.url).href,
      };
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (existsSync(tsCandidate)) {
        return nextResolve(`${specifier}.ts`, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
